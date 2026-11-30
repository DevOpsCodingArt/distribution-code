import { and, eq, inArray } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { tenantMemberships } from "@/db/schema/01-tenant-and-network";
import {
  makerCheckerApprovals,
  permissionGroupItems,
  permissionGroups,
  permissions,
  userPermissionOverrides,
} from "@/db/schema/02-rbac-and-security";
import { resolveEffectivePermissions, validateRbacChangeSafety } from "@/lib/auth/rbac-engine";
import { evictSessionCache, type HydratedSessionPayload } from "@/lib/auth/session";
import { evictTenantSessionCache } from "@/lib/auth/session-cache";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import {
  emitApprovalResolvedNotifications,
  emitUserOverridesChangedNotification,
} from "@/lib/notifications/emit-admin-security";
import { assertApprovalAccess, assertRbacAccess, writeAdminAudit } from "./admin-route-helpers";
import {
  approvalDecisionSchema,
  assignGroupMembersSchema,
  permissionGroupSaveSchema,
  userOverridesSaveSchema,
  validateAdminSchema,
} from "./admin-schemas";
import { type AdminAuditMeta, AdminDomainError } from "./admin-types";
import { applyMakerCheckerDecisionInTx } from "./maker-checker-helpers";
import { ensurePermissionCatalogInTx, TENANT_ASSIGNABLE_SET } from "./rbac-queries";
export { saveDirectMemberAccess } from "./rbac-direct-mutations";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROTECTED_OWNER_GROUP_NAME = "Owner Full Access";

async function loadGroupSlugsInTx(
  tx: Parameters<Parameters<typeof withTenantContext>[1]>[0],
  tenantId: string,
  groupId: string | null
): Promise<string[]> {
  if (!groupId) return [];
  const rows = await tx
    .select({ slug: permissions.slug })
    .from(permissionGroupItems)
    .innerJoin(permissions, eq(permissionGroupItems.permissionId, permissions.id))
    .where(and(eq(permissionGroupItems.tenantId, tenantId), eq(permissionGroupItems.groupId, groupId)));
  return rows.map((r) => r.slug);
}

async function loadMemberOverridesInTx(
  tx: Parameters<Parameters<typeof withTenantContext>[1]>[0],
  tenantId: string,
  membershipId: string
): Promise<Array<{ slug: string; isGranted: boolean; reason: string | null }>> {
  return tx
    .select({
      slug: permissions.slug,
      isGranted: userPermissionOverrides.isGranted,
      reason: userPermissionOverrides.reason,
    })
    .from(userPermissionOverrides)
    .innerJoin(permissions, eq(userPermissionOverrides.permissionId, permissions.id))
    .where(and(eq(userPermissionOverrides.tenantId, tenantId), eq(userPermissionOverrides.membershipId, membershipId)));
}

export async function savePermissionGroup(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ groupId: string }> {
  assertRbacAccess(session);
  const parsed = validateAdminSchema(permissionGroupSaveSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const cleanSlugs = [...new Set(v.permissionSlugs)];
  for (const slug of cleanSlugs) {
    if (!TENANT_ASSIGNABLE_SET.has(slug)) {
      throw new AdminDomainError("FORBIDDEN_PERMISSION", `Permission '${slug}' cannot be assigned at tenant level.`, 403);
    }
  }

  return withTenantContext(session.activeTenantId, async (tx) => {
    const slugToId = await ensurePermissionCatalogInTx(tx);
    let groupId = v.groupId ?? null;
    let oldValues: Record<string, unknown> = {};
    let previousGroupSlugs: string[] = [];

    if (groupId) {
      const [existing] = await tx
        .select()
        .from(permissionGroups)
        .where(and(eq(permissionGroups.id, groupId), eq(permissionGroups.tenantId, session.activeTenantId)))
        .limit(1);
      if (!existing) throw new AdminDomainError("NOT_FOUND", "Role not found.", 404);
      if (existing.isSystemDefault && existing.groupName === PROTECTED_OWNER_GROUP_NAME) {
        throw new AdminDomainError(
          "PROTECTED_GROUP",
          "Owner Full Access is a locked system anchor role. Clone it to build a custom role.",
          400
        );
      }
      previousGroupSlugs = await loadGroupSlugsInTx(tx, session.activeTenantId, groupId);
      oldValues = { groupName: existing.groupName, description: existing.description, permissionSlugs: previousGroupSlugs };
    }

    const escalationCheck = validateRbacChangeSafety({
      actorUserId: session.userId,
      actorRoleType: session.roleType,
      actorIsSuperAdmin: session.isPlatformSuperAdmin,
      actorPermissions: session.permissions,
      previousTargetSlugs: previousGroupSlugs,
      nextSlugs: cleanSlugs,
    });
    if (!escalationCheck.ok) throw new AdminDomainError(escalationCheck.code, escalationCheck.message, 403);

    if (groupId) {
      const [actorMembership] = await tx
        .select()
        .from(tenantMemberships)
        .where(and(eq(tenantMemberships.id, session.membershipId), eq(tenantMemberships.tenantId, session.activeTenantId)))
        .limit(1);
      if (actorMembership?.permissionGroupId === groupId) {
        const actorOverrides = await loadMemberOverridesInTx(tx, session.activeTenantId, actorMembership.id);
        const actorNextEffective = resolveEffectivePermissions({
          roleType: actorMembership.roleType,
          permissionGroupId: groupId,
          groupSlugs: cleanSlugs,
          overrides: actorOverrides,
        });
        const selfCheck = validateRbacChangeSafety({
          actorUserId: session.userId,
          actorRoleType: session.roleType,
          actorIsSuperAdmin: session.isPlatformSuperAdmin,
          actorPermissions: session.permissions,
          targetUserId: session.userId,
          nextSlugs: actorNextEffective,
        });
        if (!selfCheck.ok) throw new AdminDomainError(selfCheck.code, selfCheck.message, 400);
      }

      await tx.update(permissionGroups).set({ groupName: v.groupName, description: v.description }).where(eq(permissionGroups.id, groupId));
      await tx.delete(permissionGroupItems).where(eq(permissionGroupItems.groupId, groupId));
    } else {
      const [created] = await tx
        .insert(permissionGroups)
        .values({ tenantId: session.activeTenantId, groupName: v.groupName, description: v.description, isSystemDefault: false })
        .returning({ id: permissionGroups.id });
      groupId = created.id;
    }

    const itemValues = cleanSlugs
      .map((slug) => slugToId.get(slug))
      .filter((id): id is string => Boolean(id))
      .map((permissionId) => ({ tenantId: session.activeTenantId, groupId: groupId!, permissionId }));

    if (itemValues.length > 0) {
      await tx.insert(permissionGroupItems).values(itemValues).onConflictDoNothing();
    }

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "rbac",
      actionType: v.groupId ? "UPDATE_PERMISSION_GROUP" : "CREATE_PERMISSION_GROUP",
      entityTable: "permission_groups",
      entityId: groupId,
      oldValues,
      newValues: { groupName: v.groupName, permissionSlugs: cleanSlugs },
      meta,
    });

    evictTenantSessionCache(session.activeTenantId);
    await invalidateTenantTags(session.activeTenantId, ["rbac", "staff"]);
    return { groupId };
  });
}

export async function deletePermissionGroup(
  session: HydratedSessionPayload,
  groupId: string,
  meta: AdminAuditMeta,
  reassignToGroupId: string | null = null
): Promise<{ groupId: string }> {
  assertRbacAccess(session);
  const cleanId = groupId.trim();
  if (!UUID_RE.test(cleanId)) throw new AdminDomainError("VALIDATION_ERROR", "Valid groupId UUID is required.", 400);
  const nextGroupId = reassignToGroupId?.trim() || null;
  if (nextGroupId && (!UUID_RE.test(nextGroupId) || nextGroupId === cleanId)) {
    throw new AdminDomainError("VALIDATION_ERROR", "Replacement role must be a different valid role.", 400);
  }

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(permissionGroups)
      .where(and(eq(permissionGroups.id, cleanId), eq(permissionGroups.tenantId, session.activeTenantId)))
      .limit(1);
    if (!existing) throw new AdminDomainError("NOT_FOUND", "Role not found.", 404);
    if (existing.isSystemDefault) throw new AdminDomainError("PROTECTED_GROUP", "System default roles cannot be deleted.", 400);

    if (nextGroupId) {
      const [replacement] = await tx
        .select({ id: permissionGroups.id })
        .from(permissionGroups)
        .where(and(eq(permissionGroups.id, nextGroupId), eq(permissionGroups.tenantId, session.activeTenantId)))
        .limit(1);
      if (!replacement) throw new AdminDomainError("NOT_FOUND", "Replacement role not found.", 404);
    }

    const [actorMem] = await tx
      .select()
      .from(tenantMemberships)
      .where(and(eq(tenantMemberships.id, session.membershipId), eq(tenantMemberships.tenantId, session.activeTenantId)))
      .limit(1);
    if (actorMem?.permissionGroupId === cleanId) {
      const nextSlugs = await loadGroupSlugsInTx(tx, session.activeTenantId, nextGroupId);
      const actorOverrides = await loadMemberOverridesInTx(tx, session.activeTenantId, actorMem.id);
      const actorNext = resolveEffectivePermissions({
        roleType: actorMem.roleType,
        permissionGroupId: nextGroupId,
        groupSlugs: nextSlugs,
        overrides: actorOverrides,
      });
      const selfCheck = validateRbacChangeSafety({
        actorUserId: session.userId,
        actorRoleType: session.roleType,
        actorIsSuperAdmin: session.isPlatformSuperAdmin,
        actorPermissions: session.permissions,
        targetUserId: session.userId,
        nextSlugs: actorNext,
      });
      if (!selfCheck.ok) throw new AdminDomainError(selfCheck.code, selfCheck.message, 400);
    }

    await tx
      .update(tenantMemberships)
      .set({ permissionGroupId: nextGroupId })
      .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), eq(tenantMemberships.permissionGroupId, cleanId)));
    await tx.delete(permissionGroups).where(eq(permissionGroups.id, cleanId));

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "rbac",
      actionType: "DELETE_PERMISSION_GROUP",
      entityTable: "permission_groups",
      entityId: cleanId,
      oldValues: { groupName: existing.groupName },
      newValues: { deleted: true, reassignedToGroupId: nextGroupId },
      meta,
    });

    evictTenantSessionCache(session.activeTenantId);
    await invalidateTenantTags(session.activeTenantId, ["rbac", "staff"]);
    return { groupId: cleanId };
  });
}

export async function assignMembersToGroup(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ groupId: string; assignedCount: number }> {
  assertRbacAccess(session);
  const parsed = validateAdminSchema(assignGroupMembersSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;
  const uniqueIds = [...new Set(v.membershipIds)];
  if (uniqueIds.length === 0) return { groupId: v.groupId, assignedCount: 0 };

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [group] = await tx
      .select()
      .from(permissionGroups)
      .where(and(eq(permissionGroups.id, v.groupId), eq(permissionGroups.tenantId, session.activeTenantId)))
      .limit(1);
    if (!group) throw new AdminDomainError("NOT_FOUND", "Role not found.", 404);

    const groupSlugs = await loadGroupSlugsInTx(tx, session.activeTenantId, group.id);
    const members = await tx
      .select()
      .from(tenantMemberships)
      .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), inArray(tenantMemberships.id, uniqueIds)));

    for (const m of members) {
      const overrides = await loadMemberOverridesInTx(tx, session.activeTenantId, m.id);
      const prevGroupSlugs = await loadGroupSlugsInTx(tx, session.activeTenantId, m.permissionGroupId);
      const prevEffective = resolveEffectivePermissions({
        roleType: m.roleType,
        permissionGroupId: m.permissionGroupId,
        groupSlugs: prevGroupSlugs,
        overrides,
      });
      const nextEffective = resolveEffectivePermissions({
        roleType: m.roleType,
        permissionGroupId: group.id,
        groupSlugs,
        overrides,
      });
      const safety = validateRbacChangeSafety({
        actorUserId: session.userId,
        actorRoleType: session.roleType,
        actorIsSuperAdmin: session.isPlatformSuperAdmin,
        actorPermissions: session.permissions,
        targetUserId: m.globalUserId,
        previousTargetSlugs: prevEffective,
        nextSlugs: nextEffective,
      });
      if (!safety.ok) throw new AdminDomainError(safety.code, safety.message, safety.code === "SELF_LOCKOUT_BLOCKED" ? 400 : 403);
    }

    await tx
      .update(tenantMemberships)
      .set({ permissionGroupId: group.id })
      .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), inArray(tenantMemberships.id, members.map((m) => m.id))));

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "rbac",
      actionType: "ASSIGN_ROLE_MEMBERS",
      entityTable: "permission_groups",
      entityId: group.id,
      newValues: { groupName: group.groupName, membershipIds: members.map((m) => m.id) },
      meta,
    });

    for (const m of members) evictSessionCache(m.globalUserId);
    await invalidateTenantTags(session.activeTenantId, ["rbac", "staff"]);
    return { groupId: group.id, assignedCount: members.length };
  });
}

export async function saveUserPermissionOverrides(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ membershipId: string }> {
  assertRbacAccess(session);
  const parsed = validateAdminSchema(userOverridesSaveSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  for (const ov of v.overrides) {
    if (!TENANT_ASSIGNABLE_SET.has(ov.slug)) {
      throw new AdminDomainError("FORBIDDEN_PERMISSION", `Permission '${ov.slug}' cannot be overridden at tenant level.`, 403);
    }
  }

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const [member] = await tx
      .select()
      .from(tenantMemberships)
      .where(and(eq(tenantMemberships.id, v.membershipId), eq(tenantMemberships.tenantId, session.activeTenantId)))
      .limit(1);
    if (!member) throw new AdminDomainError("NOT_FOUND", "Staff membership not found.", 404);

    if (v.permissionGroupId) {
      const [grp] = await tx
        .select({ id: permissionGroups.id })
        .from(permissionGroups)
        .where(and(eq(permissionGroups.id, v.permissionGroupId), eq(permissionGroups.tenantId, session.activeTenantId)))
        .limit(1);
      if (!grp) throw new AdminDomainError("NOT_FOUND", "Selected role not found.", 404);
    }

    const [prevOverrides, prevGroupSlugs, nextGroupSlugs] = await Promise.all([
      loadMemberOverridesInTx(tx, session.activeTenantId, member.id),
      loadGroupSlugsInTx(tx, session.activeTenantId, member.permissionGroupId),
      loadGroupSlugsInTx(tx, session.activeTenantId, v.permissionGroupId),
    ]);

    const prevEffective = resolveEffectivePermissions({
      roleType: member.roleType,
      permissionGroupId: member.permissionGroupId,
      groupSlugs: prevGroupSlugs,
      overrides: prevOverrides,
    });
    const nextEffective = resolveEffectivePermissions({
      roleType: member.roleType,
      permissionGroupId: v.permissionGroupId,
      groupSlugs: nextGroupSlugs,
      overrides: v.overrides,
    });

    const safety = validateRbacChangeSafety({
      actorUserId: session.userId,
      actorRoleType: session.roleType,
      actorIsSuperAdmin: session.isPlatformSuperAdmin,
      actorPermissions: session.permissions,
      targetUserId: member.globalUserId,
      previousTargetSlugs: prevEffective,
      nextSlugs: nextEffective,
    });
    if (!safety.ok) throw new AdminDomainError(safety.code, safety.message, safety.code === "SELF_LOCKOUT_BLOCKED" ? 400 : 403);

    const prevReasonBySlug = new Map(prevOverrides.map((o) => [`${o.slug}:${o.isGranted}`, o.reason]));
    const slugToId = await ensurePermissionCatalogInTx(tx);
    await tx.update(tenantMemberships).set({ permissionGroupId: v.permissionGroupId }).where(eq(tenantMemberships.id, member.id));
    await tx.delete(userPermissionOverrides).where(eq(userPermissionOverrides.membershipId, member.id));

    const rows = v.overrides
      .map((o) => ({
        permissionId: slugToId.get(o.slug),
        isGranted: o.isGranted,
        reason: o.reason ?? prevReasonBySlug.get(`${o.slug}:${o.isGranted}`) ?? null,
      }))
      .filter((o): o is { permissionId: string; isGranted: boolean; reason: string | null } => Boolean(o.permissionId))
      .map((o) => ({
        tenantId: session.activeTenantId,
        membershipId: member.id,
        permissionId: o.permissionId,
        isGranted: o.isGranted,
        reason: o.reason,
      }));

    if (rows.length > 0) {
      await tx.insert(userPermissionOverrides).values(rows).onConflictDoNothing();
    }

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "rbac",
      actionType: "UPDATE_USER_OVERRIDES",
      entityTable: "tenant_memberships",
      entityId: member.id,
      oldValues: { permissionGroupId: member.permissionGroupId, overridesCount: prevOverrides.length },
      newValues: { permissionGroupId: v.permissionGroupId, overridesCount: rows.length, overrides: v.overrides },
      meta,
    });

    evictSessionCache(member.globalUserId);
    await invalidateTenantTags(session.activeTenantId, ["rbac", "staff"]);
    return { membershipId: member.id, targetUserId: member.globalUserId, overridesCount: rows.length };
  });

  scheduleNotificationsAfter(() =>
    emitUserOverridesChangedNotification({
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actorName: session.fullName,
      targetUserId: txOut.targetUserId,
      membershipId: txOut.membershipId,
      overridesCount: txOut.overridesCount,
    })
  );
  return { membershipId: txOut.membershipId };
}

export async function resolveMakerCheckerApproval(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ approvalId: string; status: "APPROVED" | "REJECTED" }> {
  assertApprovalAccess(session);
  const parsed = validateAdminSchema(approvalDecisionSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const [reqRow] = await tx
      .select()
      .from(makerCheckerApprovals)
      .where(and(eq(makerCheckerApprovals.id, v.approvalId), eq(makerCheckerApprovals.tenantId, session.activeTenantId)))
      .limit(1);
    if (!reqRow) throw new AdminDomainError("NOT_FOUND", "Approval request not found.", 404);
    if (reqRow.status !== "PENDING") {
      throw new AdminDomainError("ALREADY_RESOLVED", `Approval request is already ${reqRow.status}.`, 400);
    }
    if (reqRow.requestedByUserId === session.userId && session.roleType !== "OWNER_CEO") {
      throw new AdminDomainError("SELF_APPROVAL_BLOCKED", "Requesters cannot approve or reject their own request.", 403);
    }

    await tx
      .update(makerCheckerApprovals)
      .set({ status: v.decision, approvedByUserId: session.userId, resolvedAt: new Date() })
      .where(eq(makerCheckerApprovals.id, reqRow.id));

    const outcome = await applyMakerCheckerDecisionInTx(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      reqRow,
      decision: v.decision,
      reason: v.reason,
    });

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "rbac",
      actionType: v.decision === "APPROVED" ? "APPROVE_MAKER_CHECKER" : "REJECT_MAKER_CHECKER",
      entityTable: "maker_checker_approvals",
      entityId: reqRow.id,
      oldValues: { status: reqRow.status },
      newValues: {
        status: v.decision,
        actionType: reqRow.actionType,
        referenceEntityId: reqRow.referenceEntityId,
        syncedOrderStatus: outcome.syncedStatus,
      },
      reason: v.reason,
      meta,
    });

    return {
      result: { approvalId: reqRow.id, status: v.decision },
      notif: {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actorName: session.fullName,
        approvalId: reqRow.id,
        actionType: reqRow.actionType,
        decision: v.decision,
        requestedByUserId: reqRow.requestedByUserId,
        referenceEntityTable: reqRow.referenceEntityTable,
        referenceEntityId: reqRow.referenceEntityId,
        orderNumber: outcome.orderNumber,
        customerId: outcome.customerId,
        reason: v.reason,
      },
    };
  });

  scheduleNotificationsAfter(() => emitApprovalResolvedNotifications(txOut.notif));
  return txOut.result;
}
