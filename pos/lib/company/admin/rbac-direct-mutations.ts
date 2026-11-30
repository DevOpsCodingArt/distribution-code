import { and, eq, sql } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { tenantMemberships } from "@/db/schema/01-tenant-and-network";
import {
  authRefreshTokens,
  permissionGroupItems,
  permissions,
  userPermissionOverrides,
} from "@/db/schema/02-rbac-and-security";
import { ROLE_DEFAULT_PERMISSIONS } from "@/lib/auth/permissions-catalog";
import { resolveEffectivePermissions, validateRbacChangeSafety } from "@/lib/auth/rbac-engine";
import {
  evictSessionCache,
  markSessionIdRevoked,
  type HydratedSessionPayload,
} from "@/lib/auth/session";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import { emitUserOverridesChangedNotification } from "@/lib/notifications/emit-admin-security";
import { assertRbacAccess, writeAdminAudit } from "./admin-route-helpers";
import { directMemberAccessSchema, validateAdminSchema } from "./admin-schemas";
import { type AdminAuditMeta, AdminDomainError } from "./admin-types";
import { ensurePermissionCatalogInTx, TENANT_ASSIGNABLE_SET } from "./rbac-queries";

export async function saveDirectMemberAccess(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ membershipId: string; isActive: boolean; effectiveCount: number }> {
  assertRbacAccess(session);
  const parsed = validateAdminSchema(directMemberAccessSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const cleanRequested = [...new Set(v.permissionSlugs)];
  for (const slug of cleanRequested) {
    if (!TENANT_ASSIGNABLE_SET.has(slug)) {
      throw new AdminDomainError("FORBIDDEN_PERMISSION", `Permission '${slug}' cannot be assigned at tenant level.`, 403);
    }
  }

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const [member] = await tx
      .select()
      .from(tenantMemberships)
      .where(and(eq(tenantMemberships.id, v.membershipId), eq(tenantMemberships.tenantId, session.activeTenantId)))
      .limit(1);
    if (!member) throw new AdminDomainError("NOT_FOUND", "Account membership not found.", 404);

    if (!v.isActive && member.globalUserId === session.userId) {
      throw new AdminDomainError("SELF_LOCKOUT_BLOCKED", "You cannot disable your own active account.", 400);
    }

    if (!v.isActive && member.roleType === "OWNER_CEO") {
      const [{ cnt }] = await tx
        .select({ cnt: sql<number>`count(*)::int` })
        .from(tenantMemberships)
        .where(
          and(
            eq(tenantMemberships.tenantId, session.activeTenantId),
            eq(tenantMemberships.roleType, "OWNER_CEO"),
            eq(tenantMemberships.isActive, true)
          )
        );
      if (cnt <= 1) {
        throw new AdminDomainError("LAST_OWNER_PROTECTED", "Cannot disable the last active Owner / CEO.", 400);
      }
    }

    const [groupRows, prevOverrideRows] = await Promise.all([
      member.permissionGroupId
        ? tx
            .select({ slug: permissions.slug })
            .from(permissionGroupItems)
            .innerJoin(permissions, eq(permissionGroupItems.permissionId, permissions.id))
            .where(and(eq(permissionGroupItems.tenantId, session.activeTenantId), eq(permissionGroupItems.groupId, member.permissionGroupId)))
        : Promise.resolve([] as Array<{ slug: string }>),
      tx
        .select({ slug: permissions.slug, isGranted: userPermissionOverrides.isGranted })
        .from(userPermissionOverrides)
        .innerJoin(permissions, eq(userPermissionOverrides.permissionId, permissions.id))
        .where(and(eq(userPermissionOverrides.tenantId, session.activeTenantId), eq(userPermissionOverrides.membershipId, member.id))),
    ]);

    const groupSlugs = groupRows.map((r) => r.slug);
    const baseSlugs =
      member.permissionGroupId !== null
        ? groupSlugs
        : [...(ROLE_DEFAULT_PERMISSIONS[member.roleType] ?? [])];
    const baseSet = new Set(baseSlugs);

    const prevEffective = resolveEffectivePermissions({
      roleType: member.roleType,
      permissionGroupId: member.permissionGroupId,
      groupSlugs,
      overrides: prevOverrideRows,
    });

    // Enforce B2C pricing privacy & OWNER_CEO anchor on desired permissions before computing diff.
    const desiredSet = new Set(cleanRequested);
    if (member.roleType === "B2C_END_USER_BUYER") {
      desiredSet.delete("pricing.view_cost");
      desiredSet.delete("pricing.view_floor");
      desiredSet.delete("pricing.view_wholesale");
    }
    if (member.roleType === "OWNER_CEO") {
      desiredSet.add("rbac.manage_users");
      desiredSet.add("account.manage_self");
    }

    const computedOverrides: Array<{ slug: string; isGranted: boolean }> = [];
    for (const slug of desiredSet) {
      if (!baseSet.has(slug)) computedOverrides.push({ slug, isGranted: true });
    }
    for (const slug of baseSet) {
      if (!desiredSet.has(slug)) computedOverrides.push({ slug, isGranted: false });
    }

    const nextEffective = resolveEffectivePermissions({
      roleType: member.roleType,
      permissionGroupId: member.permissionGroupId,
      groupSlugs,
      overrides: computedOverrides,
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
    if (!safety.ok) {
      throw new AdminDomainError(safety.code, safety.message, safety.code === "SELF_LOCKOUT_BLOCKED" ? 400 : 403);
    }

    const slugToId = await ensurePermissionCatalogInTx(tx);
    await tx.delete(userPermissionOverrides).where(eq(userPermissionOverrides.membershipId, member.id));

    const insertRows = computedOverrides
      .map((o) => ({ permissionId: slugToId.get(o.slug), isGranted: o.isGranted }))
      .filter((o): o is { permissionId: string; isGranted: boolean } => Boolean(o.permissionId))
      .map((o) => ({
        tenantId: session.activeTenantId,
        membershipId: member.id,
        permissionId: o.permissionId,
        isGranted: o.isGranted,
        reason: "Updated from Access Control",
      }));

    if (insertRows.length > 0) {
      await tx.insert(userPermissionOverrides).values(insertRows).onConflictDoNothing();
    }

    if (member.isActive !== v.isActive) {
      await tx
        .update(tenantMemberships)
        .set({ isActive: v.isActive })
        .where(eq(tenantMemberships.id, member.id));

      if (!v.isActive) {
        const revoked = await tx
          .update(authRefreshTokens)
          .set({ isRevoked: true })
          .where(
            and(
              eq(authRefreshTokens.globalUserId, member.globalUserId),
              eq(authRefreshTokens.activeTenantId, session.activeTenantId)
            )
          )
          .returning({ id: authRefreshTokens.id });
        for (const r of revoked) markSessionIdRevoked(r.id);
      }
    }

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "rbac",
      actionType: "UPDATE_DIRECT_MEMBER_ACCESS",
      entityTable: "tenant_memberships",
      entityId: member.id,
      oldValues: { isActive: member.isActive, effectiveCount: prevEffective.length },
      newValues: { isActive: v.isActive, effectiveCount: nextEffective.length, overridesCount: insertRows.length },
      meta,
    });

    evictSessionCache(member.globalUserId);
    await invalidateTenantTags(session.activeTenantId, ["rbac", "staff"]);
    return {
      membershipId: member.id,
      targetUserId: member.globalUserId,
      isActive: v.isActive,
      effectiveCount: nextEffective.length,
      overridesCount: insertRows.length,
    };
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

  return {
    membershipId: txOut.membershipId,
    isActive: txOut.isActive,
    effectiveCount: txOut.effectiveCount,
  };
}
