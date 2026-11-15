import { eq } from "drizzle-orm";
import { db, type DatabaseTransaction } from "@/db";
import {
  permissionGroupItems,
  permissionGroups,
  permissions,
  userPermissionOverrides,
} from "@/db/schema/02-rbac-and-security";
import {
  DEFAULT_PERMISSION_GROUPS,
  PERMISSION_CATALOG,
  ROLE_DEFAULT_PERMISSIONS,
  type PersonaRoleType,
} from "./permissions-catalog";

type DbOrTx = typeof db | DatabaseTransaction;

/**
 * Ensures all 2-part `module.action` permissions from `PERMISSION_CATALOG` exist
 * in the global `permissions` table and returns a `slug -> id` lookup map.
 */
export async function ensurePermissionCatalog(
  executor: DbOrTx = db
): Promise<Map<string, string>> {
  await executor
    .insert(permissions)
    .values(
      PERMISSION_CATALOG.map((entry) => ({
        slug: entry.slug,
        moduleName: entry.moduleName,
        actionName: entry.actionName,
        description: entry.description,
        isSensitiveFinancialOrCost: entry.isSensitiveFinancialOrCost,
      }))
    )
    .onConflictDoNothing({ target: permissions.slug });

  const rows = await executor
    .select({ id: permissions.id, slug: permissions.slug })
    .from(permissions);

  return new Map(rows.map((row) => [row.slug, row.id]));
}

/**
 * Seeds system-default permission groups for a tenant inside an active `withTenantContext`
 * transaction. Returns a map of `groupName -> groupId`.
 */
export async function seedDefaultPermissionGroupsForTenant(
  tx: DatabaseTransaction,
  tenantId: string,
  slugToId: Map<string, string>
): Promise<Map<string, string>> {
  const existingGroups = await tx
    .select({ id: permissionGroups.id, groupName: permissionGroups.groupName })
    .from(permissionGroups)
    .where(eq(permissionGroups.tenantId, tenantId));

  const groupMap = new Map(existingGroups.map((g) => [g.groupName, g.id]));

  for (const def of DEFAULT_PERMISSION_GROUPS) {
    let groupId = groupMap.get(def.groupName);
    if (!groupId) {
      const [inserted] = await tx
        .insert(permissionGroups)
        .values({
          tenantId,
          groupName: def.groupName,
          description: def.description,
          isSystemDefault: true,
        })
        .returning({ id: permissionGroups.id });
      groupId = inserted.id;
      groupMap.set(def.groupName, groupId);
    }

    const existingItems = await tx
      .select({ permissionId: permissionGroupItems.permissionId })
      .from(permissionGroupItems)
      .where(eq(permissionGroupItems.groupId, groupId));

    const existingPermIds = new Set(existingItems.map((i) => i.permissionId));
    const missingPermIds = def.permissions
      .map((slug) => slugToId.get(slug))
      .filter(
        (id): id is string => typeof id === "string" && !existingPermIds.has(id)
      );

    if (missingPermIds.length > 0) {
      const targetGroupId = groupId;
      await tx.insert(permissionGroupItems).values(
        missingPermIds.map((permissionId) => ({
          tenantId,
          groupId: targetGroupId,
          permissionId,
        }))
      );
    }
  }

  return groupMap;
}

/**
 * Resolves effective permission slugs for a membership inside a `withTenantContext`
 * transaction by batching group items and per-user overrides in one parallel round-trip.
 */
export async function resolveMembershipPermissions(
  tx: DatabaseTransaction,
  params: {
    membershipId: string;
    roleType: PersonaRoleType;
    permissionGroupId: string | null;
  }
): Promise<string[]> {
  const groupQuery = params.permissionGroupId
    ? tx
        .select({ slug: permissions.slug })
        .from(permissionGroupItems)
        .innerJoin(permissions, eq(permissionGroupItems.permissionId, permissions.id))
        .where(eq(permissionGroupItems.groupId, params.permissionGroupId))
    : Promise.resolve([] as { slug: string }[]);

  const overrideQuery = tx
    .select({
      slug: permissions.slug,
      isGranted: userPermissionOverrides.isGranted,
    })
    .from(userPermissionOverrides)
    .innerJoin(permissions, eq(userPermissionOverrides.permissionId, permissions.id))
    .where(eq(userPermissionOverrides.membershipId, params.membershipId));

  const [groupRows, overrideRows] = await Promise.all([groupQuery, overrideQuery]);

  const baseSlugs =
    params.permissionGroupId && groupRows.length > 0
      ? groupRows.map((row) => row.slug)
      : (ROLE_DEFAULT_PERMISSIONS[params.roleType] ?? []);

  const effective = new Set<string>(baseSlugs);
  for (const override of overrideRows) {
    if (override.isGranted) {
      effective.add(override.slug);
    } else {
      effective.delete(override.slug);
    }
  }

  if (params.roleType === "B2C_END_USER_BUYER") {
    effective.delete("pricing.view_cost");
    effective.delete("pricing.view_floor");
    effective.delete("pricing.view_wholesale");
  }

  return Array.from(effective).sort();
}
