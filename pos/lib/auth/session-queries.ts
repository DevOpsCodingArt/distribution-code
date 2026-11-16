import { pgClient } from "@/db/client";
import {
  ROLE_DEFAULT_PERMISSIONS,
  type PersonaRoleType,
} from "./permissions-catalog";

export {
  evictSessionCache,
  getCachedSession,
  primeSessionCache,
} from "./session-cache";

export interface MembershipSummary {
  membershipId: string;
  tenantId: string;
  tenantSlug: string;
  tradeName: string;
  roleType: PersonaRoleType;
  permissionGroupId: string | null;
  branchId: string | null;
  employeeCode: string | null;
  linkedCustomerId: string | null;
  linkedSupplierId: string | null;
}

export interface BrandThemeSummary {
  displayBrandName: string;
  themePrimaryHex: string;
  themeSecondaryHex: string;
  defaultLocale: string;
  enablePosCounter: boolean;
  enableOrderTakerSfa: boolean;
  enableB2bRetailerPortal: boolean;
  enableB2cEndUserPortal: boolean;
}

export function computeEffectivePermissions(params: {
  roleType: PersonaRoleType;
  permissionGroupId: string | null;
  groupSlugs: string[] | null | undefined;
  overrides: Array<{ slug: string; isGranted: boolean }> | null | undefined;
}): string[] {
  const groupSlugs = params.groupSlugs ?? [];
  const baseSlugs =
    params.permissionGroupId && groupSlugs.length > 0
      ? groupSlugs
      : (ROLE_DEFAULT_PERMISSIONS[params.roleType] ?? []);

  const effective = new Set<string>(baseSlugs);
  for (const override of params.overrides ?? []) {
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

export function buildBrandThemeSummary(
  brand: BrandThemeSummary | null | undefined,
  fallbackBrandName: string
): BrandThemeSummary {
  return {
    displayBrandName: brand?.displayBrandName ?? fallbackBrandName,
    themePrimaryHex: brand?.themePrimaryHex ?? "#0284c7",
    themeSecondaryHex: brand?.themeSecondaryHex ?? "#0f172a",
    defaultLocale: brand?.defaultLocale ?? "en",
    enablePosCounter: brand?.enablePosCounter ?? true,
    enableOrderTakerSfa: brand?.enableOrderTakerSfa ?? true,
    enableB2bRetailerPortal: brand?.enableB2bRetailerPortal ?? true,
    enableB2cEndUserPortal: brand?.enableB2cEndUserPortal ?? true,
  };
}

/**
 * Loads all active tenant memberships for a global user in a single SQL statement
 * while enforcing PostgreSQL RLS (`app.current_user_id`) via a MATERIALIZED CTE.
 */
export async function loadUserMembershipsAcrossTenants(
  globalUserId: string
): Promise<MembershipSummary[]> {
  return pgClient<MembershipSummary[]>`
    WITH _rls AS MATERIALIZED (
      SELECT set_config('app.current_user_id', ${globalUserId}, true) AS ok
    )
    SELECT
      tm.id AS "membershipId",
      tm.tenant_id AS "tenantId",
      t.slug AS "tenantSlug",
      t.trade_name AS "tradeName",
      tm.role_type AS "roleType",
      tm.permission_group_id AS "permissionGroupId",
      tm.branch_id AS "branchId",
      tm.employee_code AS "employeeCode",
      tm.linked_customer_id AS "linkedCustomerId",
      tm.linked_supplier_id AS "linkedSupplierId"
    FROM _rls
    CROSS JOIN tenant_memberships tm
    INNER JOIN tenants t ON tm.tenant_id = t.id
    WHERE tm.global_user_id = ${globalUserId}
      AND tm.is_active = true
      AND t.status = 'ACTIVE'
      AND _rls.ok IS NOT NULL
  `;
}

interface TenantAuthContextRow {
  brand: BrandThemeSummary | null;
  branchName: string | null;
  groupSlugs: string[] | null;
  overrides: Array<{ slug: string; isGranted: boolean }> | null;
}

/**
 * Loads brand config, branch name, group permissions, and per-user overrides in
 * ONE single PostgreSQL statement inside `app.current_tenant_id` RLS context.
 */
export async function loadTenantAuthContextAndPermissions(params: {
  tenantId: string;
  membershipId: string;
  roleType: PersonaRoleType;
  permissionGroupId: string | null;
  branchId: string | null;
  fallbackBrandName: string;
}): Promise<{
  brandConfig: BrandThemeSummary;
  branchName: string | null;
  permissions: string[];
}> {
  const [row] = await pgClient<TenantAuthContextRow[]>`
    WITH _rls AS MATERIALIZED (
      SELECT set_config('app.current_tenant_id', ${params.tenantId}, true) AS ok
    )
    SELECT
      (
        SELECT row_to_json(b)
        FROM (
          SELECT
            display_brand_name AS "displayBrandName",
            theme_primary_hex AS "themePrimaryHex",
            theme_secondary_hex AS "themeSecondaryHex",
            default_locale AS "defaultLocale",
            enable_pos_counter AS "enablePosCounter",
            enable_order_taker_sfa AS "enableOrderTakerSfa",
            enable_b2b_retailer_portal AS "enableB2bRetailerPortal",
            enable_b2c_end_user_portal AS "enableB2cEndUserPortal"
          FROM tenant_brand_configs, _rls
          WHERE tenant_id = ${params.tenantId}
            AND _rls.ok IS NOT NULL
          LIMIT 1
        ) b
      ) AS brand,
      (
        SELECT branch_name
        FROM tenant_branches, _rls
        WHERE id = ${params.branchId}::uuid
          AND _rls.ok IS NOT NULL
        LIMIT 1
      ) AS "branchName",
      (
        SELECT coalesce(array_agg(p.slug), ARRAY[]::text[])
        FROM permission_group_items pgi
        CROSS JOIN _rls
        INNER JOIN permissions p ON pgi.permission_id = p.id
        WHERE pgi.group_id = ${params.permissionGroupId}::uuid
          AND _rls.ok IS NOT NULL
      ) AS "groupSlugs",
      (
        SELECT coalesce(
          json_agg(json_build_object('slug', p.slug, 'isGranted', upo.is_granted)),
          '[]'::json
        )
        FROM user_permission_overrides upo
        CROSS JOIN _rls
        INNER JOIN permissions p ON upo.permission_id = p.id
        WHERE upo.membership_id = ${params.membershipId}
          AND _rls.ok IS NOT NULL
      ) AS overrides
  `;

  return {
    brandConfig: buildBrandThemeSummary(row?.brand, params.fallbackBrandName),
    branchName: row?.branchName ?? null,
    permissions: computeEffectivePermissions({
      roleType: params.roleType,
      permissionGroupId: params.permissionGroupId,
      groupSlugs: row?.groupSlugs,
      overrides: row?.overrides,
    }),
  };
}
