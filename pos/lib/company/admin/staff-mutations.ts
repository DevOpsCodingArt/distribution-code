import { and, eq, ne, sql } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { globalUsers, tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { authRefreshTokens } from "@/db/schema/02-rbac-and-security";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { routeBeats } from "@/db/schema/06-customer-schemes-sales";
import { hashSecretAsync } from "@/lib/auth/password";
import {
  evictSessionCache,
  markSessionIdRevoked,
  type HydratedSessionPayload,
} from "@/lib/auth/session";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import { emitStaffGovernanceNotification } from "@/lib/notifications/emit-admin-security";
import { assertStaffAccess, writeAdminAudit } from "./admin-route-helpers";
import { assertTenantPlanQuotaInTx } from "../plan-quota-guard";
import { isEligibleDriverRole, isEligibleOrderTakerRole } from "./staff-role-filters";
import {
  fieldAssignmentSchema,
  onboardStaffSchema,
  toggleStaffStatusSchema,
  updateStaffSchema,
  validateAdminSchema,
} from "./admin-schemas";
import { type AdminAuditMeta, AdminDomainError } from "./admin-types";

export async function onboardStaffMember(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ membershipId: string; userId: string }> {
  assertStaffAccess(session);
  const parsed = validateAdminSchema(onboardStaffSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  if (v.roleType === "OWNER_CEO" && !session.permissions.includes("rbac.manage_users")) {
    throw new AdminDomainError("FORBIDDEN", "Only RBAC administrators can assign OWNER_CEO.", 403);
  }

  const [passwordHash, pinHash] = await Promise.all([
    v.password ? hashSecretAsync(v.password) : Promise.resolve(null),
    v.managerOverridePin ? hashSecretAsync(v.managerOverridePin) : Promise.resolve(null),
  ]);

  const out = await withTenantContext(session.activeTenantId, async (tx) => {
    await assertTenantPlanQuotaInTx(tx, session.activeTenantId, "USERS");

    const [existingUser] = await tx
      .select({ id: globalUsers.id })
      .from(globalUsers)
      .where(eq(globalUsers.phone, v.phone))
      .limit(1);

    let userId: string;
    if (existingUser) {
      userId = existingUser.id;
    } else {
      if (!passwordHash) {
        throw new AdminDomainError("VALIDATION_ERROR", "Initial password (min 6 chars) is required for a new user.", 400);
      }
      const [createdUser] = await tx
        .insert(globalUsers)
        .values({ phone: v.phone, email: v.email, fullName: v.fullName, passwordHash })
        .returning({ id: globalUsers.id });
      userId = createdUser.id;
    }

    const [dup] = await tx
      .select({ id: tenantMemberships.id })
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.tenantId, session.activeTenantId),
          eq(tenantMemberships.globalUserId, userId),
          eq(tenantMemberships.roleType, v.roleType)
        )
      )
      .limit(1);
    if (dup) throw new AdminDomainError("DUPLICATE_MEMBERSHIP", "This user already holds this role in your organization.", 409);

    const [membership] = await tx
      .insert(tenantMemberships)
      .values({
        tenantId: session.activeTenantId,
        globalUserId: userId,
        branchId: v.branchId ?? session.activeBranchId,
        brandDivisionId: v.brandDivisionId,
        roleType: v.roleType,
        permissionGroupId: v.permissionGroupId,
        employeeCode: v.employeeCode,
        managerOverridePinHash: pinHash,
        isActive: true,
      })
      .returning({ id: tenantMemberships.id });

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "staff",
      actionType: "ONBOARD_STAFF_MEMBER",
      entityTable: "tenant_memberships",
      entityId: membership.id,
      newValues: { fullName: v.fullName, phone: v.phone, roleType: v.roleType, employeeCode: v.employeeCode, branchId: v.branchId },
      meta,
    });

    evictSessionCache(userId);
    return { membershipId: membership.id, userId };
  });

  scheduleNotificationsAfter(() =>
    emitStaffGovernanceNotification({
      kind: "ONBOARDED", tenantId: session.activeTenantId, actorUserId: session.userId,
      targetUserId: out.userId, membershipId: out.membershipId,
      brandName: session.brandConfig.displayBrandName, roleType: v.roleType,
    })
  );
  return out;
}

export async function updateStaffMember(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ membershipId: string }> {
  assertStaffAccess(session);
  const parsed = validateAdminSchema(updateStaffSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const [newPassHash, newPinHash] = await Promise.all([
    v.newPassword ? hashSecretAsync(v.newPassword) : Promise.resolve(null),
    v.managerOverridePin ? hashSecretAsync(v.managerOverridePin) : Promise.resolve(null),
  ]);

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(tenantMemberships)
      .where(and(eq(tenantMemberships.id, v.membershipId), eq(tenantMemberships.tenantId, session.activeTenantId)))
      .limit(1);
    if (!existing) throw new AdminDomainError("NOT_FOUND", "Staff membership not found.", 404);

    if (existing.roleType === "OWNER_CEO" && v.roleType !== "OWNER_CEO") {
      const [{ cnt }] = await tx
        .select({ cnt: sql<number>`count(*)::int` })
        .from(tenantMemberships)
        .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), eq(tenantMemberships.roleType, "OWNER_CEO"), eq(tenantMemberships.isActive, true)));
      if (cnt <= 1) throw new AdminDomainError("LAST_OWNER_PROTECTED", "Cannot demote the last active Owner / CEO.", 400);
    }

    await tx.execute(sql`SELECT set_config('app.current_user_id', ${existing.globalUserId}, true)`);
    const [[targetUser], externalMems] = await Promise.all([
      tx
        .select({ isSuper: globalUsers.isPlatformSuperAdmin })
        .from(globalUsers)
        .where(eq(globalUsers.id, existing.globalUserId))
        .limit(1),
      tx
        .select({ id: tenantMemberships.id })
        .from(tenantMemberships)
        .where(and(eq(tenantMemberships.globalUserId, existing.globalUserId), ne(tenantMemberships.tenantId, session.activeTenantId)))
        .limit(1),
    ]);

    const isSharedOrSuper = Boolean(targetUser?.isSuper || externalMems.length > 0);
    if (isSharedOrSuper && existing.globalUserId !== session.userId) {
      if (newPassHash) {
        throw new AdminDomainError(
          "SHARED_GLOBAL_ACCOUNT",
          "This user belongs to multiple organizations; they must change their own password in Settings.",
          403
        );
      }
    } else {
      await tx
        .update(globalUsers)
        .set({
          fullName: v.fullName,
          email: v.email,
          ...(newPassHash ? { passwordHash: newPassHash } : {}),
        })
        .where(eq(globalUsers.id, existing.globalUserId));
    }

    await tx
      .update(tenantMemberships)
      .set({
        roleType: v.roleType,
        employeeCode: v.employeeCode,
        branchId: v.branchId,
        brandDivisionId: v.brandDivisionId,
        permissionGroupId: v.permissionGroupId,
        ...(newPinHash ? { managerOverridePinHash: newPinHash } : {}),
      })
      .where(eq(tenantMemberships.id, existing.id));

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "staff",
      actionType: "UPDATE_STAFF_MEMBER",
      entityTable: "tenant_memberships",
      entityId: existing.id,
      oldValues: { roleType: existing.roleType, branchId: existing.branchId, employeeCode: existing.employeeCode, permissionGroupId: existing.permissionGroupId },
      newValues: { roleType: v.roleType, branchId: v.branchId, employeeCode: v.employeeCode, permissionGroupId: v.permissionGroupId, pinUpdated: Boolean(newPinHash), passwordReset: Boolean(newPassHash) },
      meta,
    });

    evictSessionCache(existing.globalUserId);
    return { membershipId: existing.id };
  });
}

export async function setStaffActiveStatus(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ membershipId: string; isActive: boolean }> {
  assertStaffAccess(session);
  const parsed = validateAdminSchema(toggleStaffStatusSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx.select().from(tenantMemberships)
      .where(and(eq(tenantMemberships.id, v.membershipId), eq(tenantMemberships.tenantId, session.activeTenantId))).limit(1);
    if (!existing) throw new AdminDomainError("NOT_FOUND", "Staff membership not found.", 404);

    if (!v.isActive) {
      if (existing.globalUserId === session.userId) {
        throw new AdminDomainError("SELF_LOCKOUT_BLOCKED", "You cannot suspend your own account.", 400);
      }
      if (existing.roleType === "OWNER_CEO") {
        const [{ cnt }] = await tx.select({ cnt: sql<number>`count(*)::int` }).from(tenantMemberships)
          .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), eq(tenantMemberships.roleType, "OWNER_CEO"), eq(tenantMemberships.isActive, true)));
        if (cnt <= 1) throw new AdminDomainError("LAST_OWNER_PROTECTED", "Cannot suspend the last active Owner / CEO.", 400);
      }
    }

    await tx.update(tenantMemberships).set({ isActive: v.isActive }).where(eq(tenantMemberships.id, existing.id));
    if (!v.isActive) {
      const revoked = await tx.update(authRefreshTokens).set({ isRevoked: true })
        .where(and(eq(authRefreshTokens.globalUserId, existing.globalUserId), eq(authRefreshTokens.activeTenantId, session.activeTenantId)))
        .returning({ id: authRefreshTokens.id });
      for (const r of revoked) markSessionIdRevoked(r.id);
    }

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId, moduleName: "staff",
      actionType: v.isActive ? "ACTIVATE_STAFF_MEMBER" : "SUSPEND_STAFF_MEMBER",
      entityTable: "tenant_memberships", entityId: existing.id,
      oldValues: { isActive: existing.isActive }, newValues: { isActive: v.isActive }, reason: v.reason, meta,
    });

    evictSessionCache(existing.globalUserId);
    return { membershipId: existing.id, isActive: v.isActive, roleType: existing.roleType };
  });

  if (!txOut.isActive) {
    scheduleNotificationsAfter(() =>
      emitStaffGovernanceNotification({
        kind: "SUSPENDED", tenantId: session.activeTenantId, actorUserId: session.userId,
        actorName: session.fullName, membershipId: txOut.membershipId, roleType: txOut.roleType, reason: v.reason,
      })
    );
  }
  return { membershipId: txOut.membershipId, isActive: txOut.isActive };
}

export async function updateFieldAssignment(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ targetId: string }> {
  assertStaffAccess(session);
  const parsed = validateAdminSchema(fieldAssignmentSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    if (v.userId) {
      const [member] = await tx
        .select({ roleType: tenantMemberships.roleType })
        .from(tenantMemberships)
        .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), eq(tenantMemberships.globalUserId, v.userId), eq(tenantMemberships.isActive, true)))
        .limit(1);
      if (!member) throw new AdminDomainError("NOT_FOUND", "Assigned user is not active in this tenant.", 404);
      const valid = v.targetType === "BEAT_ORDER_TAKER" ? isEligibleOrderTakerRole(member.roleType) : isEligibleDriverRole(member.roleType);
      if (!valid) throw new AdminDomainError("VALIDATION_ERROR", `Role ${member.roleType} is not eligible for ${v.targetType === "BEAT_ORDER_TAKER" ? "Order Taker" : "Driver"} assignment.`, 400);
    }
    if (v.targetType === "VEHICLE_DRIVER") {
      const [wh] = await tx.select({ id: warehouses.id, name: warehouses.warehouseName, prev: warehouses.assignedVehicleUserId })
        .from(warehouses).where(and(eq(warehouses.id, v.targetId), eq(warehouses.tenantId, session.activeTenantId))).limit(1);
      if (!wh) throw new AdminDomainError("NOT_FOUND", "Vehicle warehouse not found.", 404);
      await tx.update(warehouses).set({ assignedVehicleUserId: v.userId }).where(eq(warehouses.id, wh.id));
      await writeAdminAudit(tx, {
        tenantId: session.activeTenantId, actorUserId: session.userId, moduleName: "staff",
        actionType: "ASSIGN_VEHICLE_DRIVER", entityTable: "warehouses", entityId: wh.id,
        oldValues: { assignedVehicleUserId: wh.prev }, newValues: { assignedVehicleUserId: v.userId }, meta,
      });
      return { targetId: wh.id, targetLabel: `Vehicle ${wh.name}` };
    }

    const [beat] = await tx.select().from(routeBeats)
      .where(and(eq(routeBeats.id, v.targetId), eq(routeBeats.tenantId, session.activeTenantId))).limit(1);
    if (!beat) throw new AdminDomainError("NOT_FOUND", "Route beat not found.", 404);

    const patch = v.targetType === "BEAT_ORDER_TAKER" ? { assignedOrderTakerUserId: v.userId } : { assignedDriverUserId: v.userId };
    await tx.update(routeBeats).set(patch).where(eq(routeBeats.id, beat.id));
    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId, moduleName: "staff",
      actionType: v.targetType === "BEAT_ORDER_TAKER" ? "ASSIGN_BEAT_ORDER_TAKER" : "ASSIGN_BEAT_DRIVER",
      entityTable: "route_beats", entityId: beat.id,
      oldValues: { assignedOrderTakerUserId: beat.assignedOrderTakerUserId, assignedDriverUserId: beat.assignedDriverUserId },
      newValues: patch, meta,
    });
    return { targetId: beat.id, targetLabel: `Route Beat ${beat.beatName}` };
  });

  if (v.userId) {
    const targetUserId = v.userId;
    scheduleNotificationsAfter(() =>
      emitStaffGovernanceNotification({
        kind: "ASSIGNMENT", tenantId: session.activeTenantId, actorUserId: session.userId,
        actorName: session.fullName, targetUserId, targetId: txOut.targetId, targetLabel: txOut.targetLabel,
      })
    );
  }
  return { targetId: txOut.targetId };
}
