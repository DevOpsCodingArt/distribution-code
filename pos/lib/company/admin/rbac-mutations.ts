import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { tenantMemberships } from "@/db/schema/01-tenant-and-network";
import {
  makerCheckerApprovals,
  permissionGroupItems,
  permissionGroups,
  userPermissionOverrides,
} from "@/db/schema/02-rbac-and-security";
import { stockBalances, stockReservations } from "@/db/schema/04-warehouse-fefo-depot";
import { salesOrders } from "@/db/schema/06-customer-schemes-sales";
import { evictSessionCache, type HydratedSessionPayload } from "@/lib/auth/session";
import { evictTenantSessionCache } from "@/lib/auth/session-cache";
import { adjustStockBucketInTx } from "@/lib/company/sales/stock-bucket-ops";
import { toScale4 } from "@/lib/core-engine/money";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import {
  emitApprovalResolvedNotifications,
  emitUserOverridesChangedNotification,
} from "@/lib/notifications/emit-admin-security";
import { assertApprovalAccess, assertRbacAccess, writeAdminAudit } from "./admin-route-helpers";
import {
  approvalDecisionSchema,
  permissionGroupSaveSchema,
  userOverridesSaveSchema,
  validateAdminSchema,
} from "./admin-schemas";
import { type AdminAuditMeta, AdminDomainError } from "./admin-types";
import { ensurePermissionCatalogInTx, TENANT_ASSIGNABLE_SET } from "./rbac-queries";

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

    if (groupId) {
      const [existing] = await tx
        .select()
        .from(permissionGroups)
        .where(and(eq(permissionGroups.id, groupId), eq(permissionGroups.tenantId, session.activeTenantId)))
        .limit(1);
      if (!existing) throw new AdminDomainError("NOT_FOUND", "Permission group not found.", 404);
      oldValues = { groupName: existing.groupName, description: existing.description };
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
    return { groupId };
  });
}

export async function deletePermissionGroup(
  session: HydratedSessionPayload,
  groupId: string,
  meta: AdminAuditMeta
): Promise<{ groupId: string }> {
  assertRbacAccess(session);
  return withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(permissionGroups)
      .where(and(eq(permissionGroups.id, groupId), eq(permissionGroups.tenantId, session.activeTenantId)))
      .limit(1);
    if (!existing) throw new AdminDomainError("NOT_FOUND", "Permission group not found.", 404);
    if (existing.isSystemDefault) throw new AdminDomainError("PROTECTED_GROUP", "System default permission groups cannot be deleted.", 400);

    await tx
      .update(tenantMemberships)
      .set({ permissionGroupId: null })
      .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), eq(tenantMemberships.permissionGroupId, groupId)));
    await tx.delete(permissionGroups).where(eq(permissionGroups.id, groupId));

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "rbac",
      actionType: "DELETE_PERMISSION_GROUP",
      entityTable: "permission_groups",
      entityId: groupId,
      oldValues: { groupName: existing.groupName },
      newValues: { deleted: true },
      meta,
    });

    evictTenantSessionCache(session.activeTenantId);
    return { groupId };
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

    if (member.globalUserId === session.userId) {
      const selfDeniesRbac = v.overrides.some((o) => o.slug === "rbac.manage_users" && !o.isGranted);
      if (selfDeniesRbac) {
        throw new AdminDomainError("SELF_LOCKOUT_BLOCKED", "You cannot strip rbac.manage_users from your own account.", 400);
      }
    }

    const slugToId = await ensurePermissionCatalogInTx(tx);
    await tx.update(tenantMemberships).set({ permissionGroupId: v.permissionGroupId }).where(eq(tenantMemberships.id, member.id));
    await tx.delete(userPermissionOverrides).where(eq(userPermissionOverrides.membershipId, member.id));

    const rows = v.overrides
      .map((o) => ({ permissionId: slugToId.get(o.slug), isGranted: o.isGranted, reason: o.reason }))
      .filter((o): o is { permissionId: string; isGranted: boolean; reason: string | null } => Boolean(o.permissionId))
      .map((o) => ({ tenantId: session.activeTenantId, membershipId: member.id, permissionId: o.permissionId, isGranted: o.isGranted, reason: o.reason }));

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
      oldValues: { permissionGroupId: member.permissionGroupId },
      newValues: { permissionGroupId: v.permissionGroupId, overridesCount: rows.length, overrides: v.overrides },
      meta,
    });

    evictSessionCache(member.globalUserId);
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

    let syncedOrderStatus: string | null = null;
    let orderNumber: string | null = null;
    let customerId: string | null = null;
    if (reqRow.actionType === "CREDIT_GATE_HOLD_OVERRIDE" && reqRow.referenceEntityTable === "sales_orders") {
      const [ordInfo] = await tx
        .select({ orderNumber: salesOrders.orderNumber, customerId: salesOrders.customerId })
        .from(salesOrders)
        .where(and(eq(salesOrders.id, reqRow.referenceEntityId), eq(salesOrders.tenantId, session.activeTenantId)))
        .limit(1);
      orderNumber = ordInfo?.orderNumber ?? null;
      customerId = ordInfo?.customerId ?? null;
      if (v.decision === "APPROVED") {
        await tx
          .update(salesOrders)
          .set({
            creditGateStatus: "MANAGER_OVERRIDDEN",
            creditOverrideByUserId: session.userId,
            fulfillmentStatus: "APPROVED_FOR_PICKING",
          })
          .where(and(eq(salesOrders.id, reqRow.referenceEntityId), eq(salesOrders.tenantId, session.activeTenantId)));
        syncedOrderStatus = "APPROVED_FOR_PICKING";
      } else {
        const activeLocks = await tx
          .select({
            id: stockReservations.id,
            productId: stockReservations.productId,
            batchId: stockReservations.batchId,
            qty: stockReservations.reservedBaseQty,
            warehouseId: stockBalances.warehouseId,
          })
          .from(stockReservations)
          .innerJoin(stockBalances, eq(stockReservations.stockBalanceId, stockBalances.id))
          .where(and(eq(stockReservations.salesOrderId, reqRow.referenceEntityId), eq(stockReservations.status, "ACTIVE_LOCK")));

        await Promise.all(
          activeLocks.map(async (r) => {
            const q = toScale4(r.qty);
            await tx.update(stockReservations).set({ status: "CANCELLED", overriddenByUserId: session.userId, overrideNotes: v.reason ?? "Approval rejected" }).where(eq(stockReservations.id, r.id));
            await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: r.warehouseId, productId: r.productId, batchId: r.batchId, bucket: "SOFT_LOCKED_RESERVED", deltaScale4: -q });
            await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: r.warehouseId, productId: r.productId, batchId: r.batchId, bucket: "SALEABLE", deltaScale4: q });
          })
        );
        await tx
          .update(salesOrders)
          .set({ fulfillmentStatus: "CANCELLED_OR_REJECTED" })
          .where(and(eq(salesOrders.id, reqRow.referenceEntityId), eq(salesOrders.tenantId, session.activeTenantId)));
        syncedOrderStatus = "CANCELLED_OR_REJECTED";
      }
    }

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "rbac",
      actionType: v.decision === "APPROVED" ? "APPROVE_MAKER_CHECKER" : "REJECT_MAKER_CHECKER",
      entityTable: "maker_checker_approvals",
      entityId: reqRow.id,
      oldValues: { status: reqRow.status },
      newValues: { status: v.decision, actionType: reqRow.actionType, referenceEntityId: reqRow.referenceEntityId, syncedOrderStatus },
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
        orderNumber,
        customerId,
        reason: v.reason,
      },
    };
  });

  scheduleNotificationsAfter(() => emitApprovalResolvedNotifications(txOut.notif));
  return txOut.result;
}
