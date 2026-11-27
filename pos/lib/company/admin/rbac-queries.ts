import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { type DatabaseTransaction, withTenantContext, withTenantRead } from "@/db";
import { globalUsers, tenantMemberships } from "@/db/schema/01-tenant-and-network";
import {
  makerCheckerApprovals,
  permissionGroupItems,
  permissionGroups,
  permissions,
  userPermissionOverrides,
} from "@/db/schema/02-rbac-and-security";
import { PERMISSION_CATALOG, ROLE_DEFAULT_PERMISSIONS } from "@/lib/auth/permissions-catalog";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { computeEffectivePermissions } from "@/lib/auth/session-queries";
import { assertApprovalAccess } from "./admin-route-helpers";
import { COMPANY_STAFF_ROLES, type RbacWorkspacePayload } from "./admin-types";

export const TENANT_ASSIGNABLE_SET = new Set(
  PERMISSION_CATALOG.filter((p) => p.slug !== "admin.manage_tenants").map((p) => p.slug)
);

export async function ensurePermissionCatalogInTx(tx: DatabaseTransaction): Promise<Map<string, string>> {
  const existing = await tx.select({ id: permissions.id, slug: permissions.slug }).from(permissions);
  const bySlug = new Map(existing.map((r) => [r.slug, r.id]));
  const missing = PERMISSION_CATALOG.filter((p) => !bySlug.has(p.slug));
  if (missing.length > 0) {
    const inserted = await tx
      .insert(permissions)
      .values(
        missing.map((m) => ({
          slug: m.slug,
          moduleName: m.moduleName,
          actionName: m.actionName,
          description: m.description,
          isSensitiveFinancialOrCost: m.isSensitiveFinancialOrCost,
        }))
      )
      .onConflictDoNothing()
      .returning({ id: permissions.id, slug: permissions.slug });
    for (const row of inserted) bySlug.set(row.slug, row.id);
    if (inserted.length < missing.length) {
      const reloaded = await tx.select({ id: permissions.id, slug: permissions.slug }).from(permissions);
      for (const row of reloaded) bySlug.set(row.slug, row.id);
    }
  }
  return bySlug;
}

let permissionCatalogSeeded = false;

export async function getRbacWorkspaceData(session: HydratedSessionPayload): Promise<RbacWorkspacePayload> {
  assertApprovalAccess(session);
  const canManageRbac = session.permissions.includes("rbac.manage_users");
  if (canManageRbac && !permissionCatalogSeeded) {
    await withTenantContext(session.activeTenantId, async (tx) => {
      await ensurePermissionCatalogInTx(tx);
    });
    permissionCatalogSeeded = true;
  }
  return withTenantRead(session.activeTenantId, async (tx) => {

    const [catalogRows, groupRows, groupItems, memberRows, overrideRows, approvalRows] = await Promise.all([
      canManageRbac
        ? tx.select().from(permissions).orderBy(asc(permissions.moduleName), asc(permissions.slug))
        : Promise.resolve([]),
      canManageRbac
        ? tx.select().from(permissionGroups).where(eq(permissionGroups.tenantId, session.activeTenantId)).orderBy(asc(permissionGroups.groupName))
        : Promise.resolve([]),
      canManageRbac
        ? tx
            .select({ groupId: permissionGroupItems.groupId, slug: permissions.slug })
            .from(permissionGroupItems)
            .innerJoin(permissions, eq(permissionGroupItems.permissionId, permissions.id))
            .where(eq(permissionGroupItems.tenantId, session.activeTenantId))
        : Promise.resolve([]),
      canManageRbac
        ? tx
            .select({
              membershipId: tenantMemberships.id,
              userId: globalUsers.id,
              fullName: globalUsers.fullName,
              phone: globalUsers.phone,
              roleType: tenantMemberships.roleType,
              permissionGroupId: tenantMemberships.permissionGroupId,
              isActive: tenantMemberships.isActive,
            })
            .from(tenantMemberships)
            .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
            .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), inArray(tenantMemberships.roleType, [...COMPANY_STAFF_ROLES])))
            .orderBy(asc(globalUsers.fullName))
        : Promise.resolve([]),
      canManageRbac
        ? tx
            .select({
              membershipId: userPermissionOverrides.membershipId,
              slug: permissions.slug,
              isGranted: userPermissionOverrides.isGranted,
              reason: userPermissionOverrides.reason,
            })
            .from(userPermissionOverrides)
            .innerJoin(permissions, eq(userPermissionOverrides.permissionId, permissions.id))
            .where(eq(userPermissionOverrides.tenantId, session.activeTenantId))
        : Promise.resolve([]),
      tx
        .select()
        .from(makerCheckerApprovals)
        .where(eq(makerCheckerApprovals.tenantId, session.activeTenantId))
        .orderBy(desc(makerCheckerApprovals.createdAt))
        .limit(100),
    ]);

    const userIds = new Set<string>();
    for (const a of approvalRows) {
      userIds.add(a.requestedByUserId);
      if (a.approvedByUserId) userIds.add(a.approvedByUserId);
    }
    const actorRows = userIds.size
      ? await tx.select({ id: globalUsers.id, fullName: globalUsers.fullName }).from(globalUsers).where(inArray(globalUsers.id, [...userIds]))
      : [];
    const actorMap = new Map(actorRows.map((u) => [u.id, u.fullName]));

    const slugsByGroup = new Map<string, string[]>();
    for (const gi of groupItems) {
      const list = slugsByGroup.get(gi.groupId) ?? [];
      list.push(gi.slug);
      slugsByGroup.set(gi.groupId, list);
    }

    const memberCountByGroup = new Map<string, number>();
    for (const m of memberRows) {
      if (m.permissionGroupId) {
        memberCountByGroup.set(m.permissionGroupId, (memberCountByGroup.get(m.permissionGroupId) ?? 0) + 1);
      }
    }

    const groupNameMap = new Map(groupRows.map((g) => [g.id, g.groupName]));
    const overridesByMember = new Map<string, Array<{ slug: string; isGranted: boolean; reason: string | null }>>();
    for (const o of overrideRows) {
      const list = overridesByMember.get(o.membershipId) ?? [];
      list.push({ slug: o.slug, isGranted: o.isGranted, reason: o.reason });
      overridesByMember.set(o.membershipId, list);
    }

    const members = memberRows.map((m) => {
      const grpSlugs = m.permissionGroupId ? (slugsByGroup.get(m.permissionGroupId) ?? []) : [];
      const baseSlugs = m.permissionGroupId && grpSlugs.length > 0 ? [...grpSlugs].sort() : [...(ROLE_DEFAULT_PERMISSIONS[m.roleType] ?? [])].sort();
      const memOverrides = overridesByMember.get(m.membershipId) ?? [];
      const effectiveSlugs = computeEffectivePermissions({
        roleType: m.roleType,
        permissionGroupId: m.permissionGroupId,
        groupSlugs: grpSlugs,
        overrides: memOverrides,
      });
      return {
        membershipId: m.membershipId,
        userId: m.userId,
        fullName: m.fullName,
        phone: m.phone,
        roleType: m.roleType,
        permissionGroupId: m.permissionGroupId,
        permissionGroupName: m.permissionGroupId ? (groupNameMap.get(m.permissionGroupId) ?? null) : null,
        isActive: m.isActive,
        baseSlugs,
        overrides: memOverrides,
        effectiveSlugs,
      };
    });

    const groups = groupRows.map((g) => ({
      id: g.id,
      groupName: g.groupName,
      description: g.description,
      isSystemDefault: g.isSystemDefault,
      memberCount: memberCountByGroup.get(g.id) ?? 0,
      permissionSlugs: (slugsByGroup.get(g.id) ?? []).sort(),
      createdAt: g.createdAt.toISOString(),
    }));

    const approvals = approvalRows.map((a) => ({
      id: a.id,
      actionType: a.actionType,
      referenceEntityTable: a.referenceEntityTable,
      referenceEntityId: a.referenceEntityId,
      requestedByUserId: a.requestedByUserId,
      requestedByName: actorMap.get(a.requestedByUserId) ?? "Staff",
      approvedByName: a.approvedByUserId ? (actorMap.get(a.approvedByUserId) ?? "Manager") : null,
      requestedAmountOrRate: a.requestedAmountOrRate,
      thresholdFloorOrLimit: a.thresholdFloorOrLimit,
      requestReason: a.requestReason,
      promiseToPayDate: a.promiseToPayDate ? a.promiseToPayDate.toISOString() : null,
      approvalMethod: a.approvalMethod,
      status: a.status,
      resolvedAt: a.resolvedAt ? a.resolvedAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
    }));

    return {
      currentUserId: session.userId,
      currentUserRole: session.roleType,
      permissions: {
        canManageRbac,
        canApproveRequests: true,
      },
      kpis: {
        groupsCount: groups.length,
        usersWithOverridesCount: members.filter((m) => m.overrides.length > 0).length,
        pendingApprovalsCount: approvals.filter((a) => a.status === "PENDING").length,
      },
      catalog: catalogRows.filter((c) => TENANT_ASSIGNABLE_SET.has(c.slug)),
      groups,
      members,
      approvals,
    };
  });
}
