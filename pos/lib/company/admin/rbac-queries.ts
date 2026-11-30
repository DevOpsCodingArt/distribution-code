import type { DatabaseTransaction } from "@/db";
import { queryTenantSingleRtt } from "@/db/single-rtt";
import { permissions } from "@/db/schema/02-rbac-and-security";
import {
  PERMISSION_CATALOG,
  ROLE_DEFAULT_PERMISSIONS,
  type PersonaRoleType,
} from "@/lib/auth/permissions-catalog";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { computeEffectivePermissions } from "@/lib/auth/session-queries";
import { getOrLoadTenantCache } from "@/lib/cache/tenant-cache";
import { assertApprovalAccess } from "./admin-route-helpers";
import {
  COMPANY_STAFF_ROLES,
  type MakerCheckerApprovalDto,
  type PermissionCatalogItemDto,
  type PermissionGroupDto,
  type RbacMemberDto,
  type RbacWorkspacePayload,
} from "./admin-types";

export type RbacTabScope = "STAFF" | "CUSTOMERS" | "GROUPS" | "OVERRIDES" | "APPROVALS" | "ALL";

export const TENANT_ASSIGNABLE_SET = new Set(
  PERMISSION_CATALOG.filter((p) => p.slug !== "admin.manage_tenants").map((p) => p.slug)
);

const STATIC_ASSIGNABLE_CATALOG: PermissionCatalogItemDto[] = PERMISSION_CATALOG.filter((p) =>
  TENANT_ASSIGNABLE_SET.has(p.slug)
).map((p) => ({
  id: p.slug,
  slug: p.slug,
  moduleName: p.moduleName,
  actionName: p.actionName,
  description: p.description,
  isSensitiveFinancialOrCost: p.isSensitiveFinancialOrCost,
}));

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

interface RawRbacMemberRow {
  membershipId: string;
  userId: string;
  fullName: string;
  phone: string;
  avatarUrl: string | null;
  branchName: string | null;
  linkedCustomerName?: string | null;
  linkedCustomerCode?: string | null;
  buyerTier?: string | null;
  roleType: PersonaRoleType;
  permissionGroupId: string | null;
  permissionGroupName: string | null;
  isActive: boolean;
  groupSlugs: string[];
  overrides: Array<{ slug: string; isGranted: boolean; reason: string | null; updatedAt: string | null }>;
}

interface RawRbacCtePayload {
  groupsCount: number;
  usersWithOverridesCount: number;
  pendingApprovalsCount: number;
  membersCount: number;
  customersCount: number;
  groups: PermissionGroupDto[];
  membersRaw: RawRbacMemberRow[];
  customerMembersRaw: RawRbacMemberRow[];
  approvals: MakerCheckerApprovalDto[];
}

const STAFF_ROLES_SQL_LIST = COMPANY_STAFF_ROLES.map((r) => `'${r}'`).join(", ");
const CUSTOMER_ROLES_SQL_LIST = "'B2B_RETAILER_BUYER', 'B2C_END_USER_BUYER'";

const RBAC_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
p AS (
  SELECT
    ($2->>'canManage')::boolean AS can_manage,
    ($2->>'incGroups')::boolean AS inc_groups,
    ($2->>'incOverrides')::boolean AS inc_overrides,
    ($2->>'incCustomers')::boolean AS inc_customers,
    ($2->>'incApprovals')::boolean AS inc_approvals
),
groups_cte AS (
  SELECT
    pg.id,
    pg.group_name AS "groupName",
    pg.description,
    pg.is_system_default AS "isSystemDefault",
    COALESCE((
      SELECT COUNT(*)::int FROM _rls r2 CROSS JOIN tenant_memberships tm
      WHERE r2.ok IS NOT NULL AND tm.tenant_id = $1::uuid AND tm.permission_group_id = pg.id AND tm.role_type IN (${STAFF_ROLES_SQL_LIST})
    ), 0) AS "memberCount",
    COALESCE((
      SELECT jsonb_agg(pr.slug ORDER BY pr.slug ASC)
      FROM _rls r3 CROSS JOIN permission_group_items pgi
      INNER JOIN permissions pr ON pr.id = pgi.permission_id
      WHERE r3.ok IS NOT NULL AND pgi.tenant_id = $1::uuid AND pgi.group_id = pg.id
    ), '[]'::jsonb) AS "permissionSlugs",
    to_jsonb(pg.created_at)#>>'{}' AS "createdAt"
  FROM _rls CROSS JOIN p CROSS JOIN permission_groups pg
  WHERE _rls.ok IS NOT NULL
    AND p.can_manage
    AND (p.inc_groups OR p.inc_overrides)
    AND pg.tenant_id = $1::uuid
  ORDER BY pg.group_name ASC
),
members_cte AS (
  SELECT
    tm.id AS "membershipId",
    gu.id AS "userId",
    gu.full_name AS "fullName",
    gu.phone,
    gu.avatar_url AS "avatarUrl",
    tb.branch_name AS "branchName",
    tm.role_type AS "roleType",
    tm.permission_group_id AS "permissionGroupId",
    pg.group_name AS "permissionGroupName",
    tm.is_active AS "isActive",
    COALESCE((
      SELECT jsonb_agg(pr.slug ORDER BY pr.slug ASC)
      FROM _rls r2 CROSS JOIN permission_group_items pgi
      INNER JOIN permissions pr ON pr.id = pgi.permission_id
      WHERE r2.ok IS NOT NULL AND pgi.tenant_id = $1::uuid AND pgi.group_id = tm.permission_group_id
    ), '[]'::jsonb) AS "groupSlugs",
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'slug', pr.slug,
        'isGranted', upo.is_granted,
        'reason', upo.reason,
        'updatedAt', to_jsonb(upo.updated_at)#>>'{}'
      ))
      FROM _rls r3 CROSS JOIN user_permission_overrides upo
      INNER JOIN permissions pr ON pr.id = upo.permission_id
      WHERE r3.ok IS NOT NULL AND upo.tenant_id = $1::uuid AND upo.membership_id = tm.id
    ), '[]'::jsonb) AS overrides
  FROM _rls CROSS JOIN p CROSS JOIN tenant_memberships tm
  INNER JOIN global_users gu ON gu.id = tm.global_user_id
  LEFT JOIN tenant_branches tb ON tb.id = tm.branch_id AND tb.tenant_id = $1::uuid
  LEFT JOIN permission_groups pg ON pg.id = tm.permission_group_id AND pg.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL
    AND p.can_manage
    AND (p.inc_groups OR p.inc_overrides)
    AND tm.tenant_id = $1::uuid
    AND tm.role_type IN (${STAFF_ROLES_SQL_LIST})
  ORDER BY gu.full_name ASC
),
customer_members_cte AS (
  SELECT
    tm.id AS "membershipId",
    gu.id AS "userId",
    gu.full_name AS "fullName",
    gu.phone,
    gu.avatar_url AS "avatarUrl",
    tb.branch_name AS "branchName",
    c.shop_or_buyer_name AS "linkedCustomerName",
    c.customer_code AS "linkedCustomerCode",
    c.buyer_tier::text AS "buyerTier",
    tm.role_type AS "roleType",
    tm.permission_group_id AS "permissionGroupId",
    pg.group_name AS "permissionGroupName",
    tm.is_active AS "isActive",
    COALESCE((
      SELECT jsonb_agg(pr.slug ORDER BY pr.slug ASC)
      FROM _rls r2 CROSS JOIN permission_group_items pgi
      INNER JOIN permissions pr ON pr.id = pgi.permission_id
      WHERE r2.ok IS NOT NULL AND pgi.tenant_id = $1::uuid AND pgi.group_id = tm.permission_group_id
    ), '[]'::jsonb) AS "groupSlugs",
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'slug', pr.slug,
        'isGranted', upo.is_granted,
        'reason', upo.reason,
        'updatedAt', to_jsonb(upo.updated_at)#>>'{}'
      ))
      FROM _rls r3 CROSS JOIN user_permission_overrides upo
      INNER JOIN permissions pr ON pr.id = upo.permission_id
      WHERE r3.ok IS NOT NULL AND upo.tenant_id = $1::uuid AND upo.membership_id = tm.id
    ), '[]'::jsonb) AS overrides
  FROM _rls CROSS JOIN p CROSS JOIN tenant_memberships tm
  INNER JOIN global_users gu ON gu.id = tm.global_user_id
  LEFT JOIN customers c ON c.id = tm.linked_customer_id AND c.tenant_id = $1::uuid
  LEFT JOIN tenant_branches tb ON tb.id = tm.branch_id AND tb.tenant_id = $1::uuid
  LEFT JOIN permission_groups pg ON pg.id = tm.permission_group_id AND pg.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL
    AND p.can_manage
    AND p.inc_customers
    AND tm.tenant_id = $1::uuid
    AND tm.role_type IN (${CUSTOMER_ROLES_SQL_LIST})
  ORDER BY COALESCE(c.shop_or_buyer_name, gu.full_name) ASC
),
approvals_cte AS (
  SELECT
    mc.id,
    mc.action_type AS "actionType",
    mc.reference_entity_table AS "referenceEntityTable",
    mc.reference_entity_id AS "referenceEntityId",
    COALESCE(so.order_number, rma.rma_number, NULL) AS "referenceLabel",
    COALESCE(so_c.shop_or_buyer_name, rma_c.shop_or_buyer_name, NULL) AS "partyName",
    mc.requested_by_user_id AS "requestedByUserId",
    COALESCE(rq.full_name, 'Staff') AS "requestedByName",
    ap.full_name AS "approvedByName",
    mc.requested_amount_or_rate::text AS "requestedAmountOrRate",
    mc.threshold_floor_or_limit::text AS "thresholdFloorOrLimit",
    mc.request_reason AS "requestReason",
    CASE WHEN mc.promise_to_pay_date IS NULL THEN NULL ELSE to_jsonb(mc.promise_to_pay_date)#>>'{}' END AS "promiseToPayDate",
    mc.approval_method AS "approvalMethod",
    mc.status,
    CASE WHEN mc.resolved_at IS NULL THEN NULL ELSE to_jsonb(mc.resolved_at)#>>'{}' END AS "resolvedAt",
    to_jsonb(mc.created_at)#>>'{}' AS "createdAt"
  FROM _rls CROSS JOIN p CROSS JOIN maker_checker_approvals mc
  LEFT JOIN global_users rq ON rq.id = mc.requested_by_user_id
  LEFT JOIN global_users ap ON ap.id = mc.approved_by_user_id
  LEFT JOIN sales_orders so ON mc.reference_entity_table = 'sales_orders' AND so.id = mc.reference_entity_id AND so.tenant_id = $1::uuid
  LEFT JOIN customers so_c ON so_c.id = so.customer_id AND so_c.tenant_id = $1::uuid
  LEFT JOIN customer_claims_rma rma ON mc.reference_entity_table = 'customer_claims_rma' AND rma.id = mc.reference_entity_id AND rma.tenant_id = $1::uuid
  LEFT JOIN customers rma_c ON rma_c.id = rma.customer_id AND rma_c.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL
    AND p.inc_approvals
    AND mc.tenant_id = $1::uuid
  ORDER BY mc.created_at DESC
  LIMIT 100
)
SELECT jsonb_build_object(
  'groupsCount', COALESCE((
    SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN permission_groups pg
    WHERE _rls.ok IS NOT NULL AND p.can_manage AND pg.tenant_id = $1::uuid
  ), 0),
  'usersWithOverridesCount', COALESCE((
    SELECT COUNT(DISTINCT upo.membership_id)::int FROM _rls CROSS JOIN p CROSS JOIN user_permission_overrides upo
    WHERE _rls.ok IS NOT NULL AND p.can_manage AND upo.tenant_id = $1::uuid
  ), 0),
  'pendingApprovalsCount', COALESCE((
    SELECT COUNT(*)::int FROM _rls CROSS JOIN maker_checker_approvals mc
    WHERE _rls.ok IS NOT NULL AND mc.tenant_id = $1::uuid AND mc.status = 'PENDING'
  ), 0),
  'membersCount', COALESCE((
    SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN tenant_memberships tm
    WHERE _rls.ok IS NOT NULL AND p.can_manage AND tm.tenant_id = $1::uuid AND tm.role_type IN (${STAFF_ROLES_SQL_LIST})
  ), 0),
  'customersCount', COALESCE((
    SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN tenant_memberships tm
    WHERE _rls.ok IS NOT NULL AND p.can_manage AND tm.tenant_id = $1::uuid AND tm.role_type IN (${CUSTOMER_ROLES_SQL_LIST})
  ), 0),
  'groups', COALESCE((SELECT jsonb_agg(row_to_json(g)) FROM groups_cte g), '[]'::jsonb),
  'membersRaw', COALESCE((SELECT jsonb_agg(row_to_json(m)) FROM members_cte m), '[]'::jsonb),
  'customerMembersRaw', COALESCE((SELECT jsonb_agg(row_to_json(cm)) FROM customer_members_cte cm), '[]'::jsonb),
  'approvals', COALESCE((SELECT jsonb_agg(row_to_json(a)) FROM approvals_cte a), '[]'::jsonb)
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;

export async function getRbacWorkspaceData(
  session: HydratedSessionPayload,
  options: { tab?: RbacTabScope } = {}
): Promise<RbacWorkspacePayload> {
  assertApprovalAccess(session);
  const canManageRbac = session.permissions.includes("rbac.manage_users");
  const tab = options.tab ?? "ALL";

  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["rbac-workspace", tab, canManageRbac, session.userId, session.roleType],
      tags: ["rbac"],
      ttlMs: 45_000,
    },
    async () => {
      const raw = await queryTenantSingleRtt<RawRbacCtePayload>(
        session.activeTenantId,
        RBAC_SINGLE_RTT_SQL,
        {
          canManage: canManageRbac,
          incGroups: tab === "GROUPS" || tab === "STAFF" || tab === "ALL",
          incOverrides: tab === "OVERRIDES" || tab === "STAFF" || tab === "ALL",
          incCustomers: tab === "CUSTOMERS" || tab === "ALL",
          incApprovals: tab === "APPROVALS" || tab === "ALL",
        }
      );

      const mapMember = (m: RawRbacMemberRow): RbacMemberDto => {
        const baseSlugs =
          m.permissionGroupId !== null
            ? [...m.groupSlugs].sort()
            : [...(ROLE_DEFAULT_PERMISSIONS[m.roleType] ?? [])].sort();
        const effectiveSlugs = computeEffectivePermissions({
          roleType: m.roleType,
          permissionGroupId: m.permissionGroupId,
          groupSlugs: m.groupSlugs,
          overrides: m.overrides,
        });
        return {
          membershipId: m.membershipId,
          userId: m.userId,
          fullName: m.fullName,
          phone: m.phone,
          avatarUrl: m.avatarUrl ?? null,
          branchName: m.branchName ?? null,
          linkedCustomerName: m.linkedCustomerName ?? null,
          linkedCustomerCode: m.linkedCustomerCode ?? null,
          buyerTier: m.buyerTier ?? null,
          roleType: m.roleType,
          permissionGroupId: m.permissionGroupId,
          permissionGroupName: m.permissionGroupName,
          isActive: m.isActive,
          baseSlugs,
          overrides: m.overrides,
          effectiveSlugs,
        };
      };

      const members = raw.membersRaw.map(mapMember);
      const customerMembers = (raw.customerMembersRaw ?? []).map(mapMember);

      return {
        currentUserId: session.userId,
        currentUserRole: session.roleType,
        currentUserPermissions: session.permissions,
        permissions: { canManageRbac, canApproveRequests: true },
        kpis: {
          groupsCount: raw.groupsCount,
          usersWithOverridesCount: raw.usersWithOverridesCount,
          pendingApprovalsCount: raw.pendingApprovalsCount,
          membersCount: raw.membersCount,
          customersCount: raw.customersCount,
        },
        catalog: canManageRbac ? STATIC_ASSIGNABLE_CATALOG : [],
        groups: raw.groups,
        members,
        customerMembers,
        approvals: raw.approvals,
      };
    }
  );
}
