import { pgClient } from "@/db/client";
import { pgText, pgUuid } from "@/db/single-rtt";
import {
  ROLE_DEFAULT_PERMISSIONS,
  type PersonaRoleType,
} from "./permissions-catalog";

export {
  evictSessionCache,
  getCachedSession,
  isSessionIdRevoked,
  markSessionIdRevoked,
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
  primaryLogoUrl?: string | null;
  secondaryLogoUrl?: string | null;
  themePrimaryHex: string;
  themeSecondaryHex: string;
  enablePosCounter: boolean;
  enableOrderTakerSfa: boolean;
  enableB2bRetailerPortal: boolean;
  enableB2cEndUserPortal: boolean;
  enableCompanyDepotHub?: boolean;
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
  brand: Partial<BrandThemeSummary> | null | undefined,
  fallbackBrandName: string
): BrandThemeSummary {
  return {
    displayBrandName: brand?.displayBrandName ?? fallbackBrandName,
    primaryLogoUrl: brand?.primaryLogoUrl ?? null,
    secondaryLogoUrl: brand?.secondaryLogoUrl ?? null,
    themePrimaryHex: brand?.themePrimaryHex ?? "#0284c7",
    themeSecondaryHex: brand?.themeSecondaryHex ?? "#0f172a",
    enablePosCounter: brand?.enablePosCounter ?? true,
    enableOrderTakerSfa: brand?.enableOrderTakerSfa ?? true,
    enableB2bRetailerPortal: brand?.enableB2bRetailerPortal ?? true,
    enableB2cEndUserPortal: brand?.enableB2cEndUserPortal ?? true,
    enableCompanyDepotHub: brand?.enableCompanyDepotHub ?? true,
  };
}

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
            primary_logo_url AS "primaryLogoUrl",
            secondary_logo_url AS "secondaryLogoUrl",
            theme_primary_hex AS "themePrimaryHex",
            theme_secondary_hex AS "themeSecondaryHex",
            enable_pos_counter AS "enablePosCounter",
            enable_order_taker_sfa AS "enableOrderTakerSfa",
            enable_b2b_retailer_portal AS "enableB2bRetailerPortal",
            enable_b2c_end_user_portal AS "enableB2cEndUserPortal",
            enable_company_depot_hub AS "enableCompanyDepotHub"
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

export interface SingleRttSessionRow {
  userRow: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    avatarUrl: string | null;
    isPlatformSuperAdmin: boolean;
    isActive: boolean;
  } | null;
  sidValid: boolean;
  memberships: MembershipSummary[] | null;
  activeMembership: MembershipSummary | null;
  brand: BrandThemeSummary | null;
  branchName: string | null;
  groupSlugs: string[] | null;
  overrides: Array<{ slug: string; isGranted: boolean }> | null;
}

/**
 * Hydrates user + active refresh-session check + all tenant memberships + brand + branch + RBAC
 * in ONE single SQL statement (1 WAN round-trip instead of 3).
 */
export async function fetchFullSessionInSingleQuery(params: {
  globalUserId: string;
  preferredTenantIdOrSlug?: string | null;
  sessionTokenId?: string | null;
}): Promise<SingleRttSessionRow | null> {
  const pref = params.preferredTenantIdOrSlug ?? null;
  const sid = params.sessionTokenId ?? null;

  const [row] = await pgClient<SingleRttSessionRow[]>`
    /*typed_1rtt*/
    WITH _u_rls AS MATERIALIZED (
      SELECT set_config('app.current_user_id', ${pgText(params.globalUserId)}, true) AS ok
    ),
    u AS (
      SELECT
        id,
        full_name AS "fullName",
        email,
        phone,
        avatar_url AS "avatarUrl",
        is_platform_super_admin AS "isPlatformSuperAdmin",
        is_active AS "isActive"
      FROM global_users
      WHERE id = ${pgUuid(params.globalUserId)}
      LIMIT 1
    ),
    sid_chk AS (
      SELECT
        CASE
          WHEN ${pgText(sid)} IS NULL THEN true
          ELSE EXISTS (
            SELECT 1
            FROM auth_refresh_tokens rt
            WHERE rt.id = ${pgUuid(sid)}
              AND rt.global_user_id = ${pgUuid(params.globalUserId)}
              AND rt.is_revoked = false
              AND rt.expires_at > NOW()
          )
        END AS ok
    ),
    m AS (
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
      FROM _u_rls
      CROSS JOIN u
      INNER JOIN tenant_memberships tm ON tm.global_user_id = u.id
      INNER JOIN tenants t ON tm.tenant_id = t.id
      WHERE _u_rls.ok IS NOT NULL
        AND u."isActive" = true
        AND tm.is_active = true
        AND t.status = 'ACTIVE'
    ),
    active_m AS (
      SELECT m.*
      FROM m
      ORDER BY
        (${pgText(pref)} IS NOT NULL AND (m."tenantId"::text = ${pgText(pref)} OR m."tenantSlug" = ${pgText(pref)})) DESC
      LIMIT 1
    ),
    _t_rls AS MATERIALIZED (
      SELECT set_config('app.current_tenant_id', am."tenantId"::text, true) AS ok
      FROM active_m am
    )
    SELECT
      row_to_json(u.*) AS "userRow",
      (SELECT ok FROM sid_chk) AS "sidValid",
      coalesce((SELECT json_agg(m.*) FROM m), '[]'::json) AS memberships,
      row_to_json(am.*) AS "activeMembership",
      (
        SELECT row_to_json(b)
        FROM (
          SELECT
            display_brand_name AS "displayBrandName",
            primary_logo_url AS "primaryLogoUrl",
            secondary_logo_url AS "secondaryLogoUrl",
            theme_primary_hex AS "themePrimaryHex",
            theme_secondary_hex AS "themeSecondaryHex",
            enable_pos_counter AS "enablePosCounter",
            enable_order_taker_sfa AS "enableOrderTakerSfa",
            enable_b2b_retailer_portal AS "enableB2bRetailerPortal",
            enable_b2c_end_user_portal AS "enableB2cEndUserPortal",
            enable_company_depot_hub AS "enableCompanyDepotHub"
          FROM tenant_brand_configs, _t_rls, active_m
          WHERE tenant_id = active_m."tenantId"
            AND _t_rls.ok IS NOT NULL
          LIMIT 1
        ) b
      ) AS brand,
      (
        SELECT tb.branch_name
        FROM tenant_branches tb, _t_rls, active_m
        WHERE tb.id = active_m."branchId"
          AND _t_rls.ok IS NOT NULL
        LIMIT 1
      ) AS "branchName",
      (
        SELECT coalesce(array_agg(p.slug), ARRAY[]::text[])
        FROM permission_group_items pgi
        CROSS JOIN _t_rls
        CROSS JOIN active_m
        INNER JOIN permissions p ON pgi.permission_id = p.id
        WHERE pgi.group_id = active_m."permissionGroupId"
          AND _t_rls.ok IS NOT NULL
      ) AS "groupSlugs",
      (
        SELECT coalesce(
          json_agg(json_build_object('slug', p.slug, 'isGranted', upo.is_granted)),
          '[]'::json
        )
        FROM user_permission_overrides upo
        CROSS JOIN _t_rls
        CROSS JOIN active_m
        INNER JOIN permissions p ON upo.permission_id = p.id
        WHERE upo.membership_id = active_m."membershipId"
          AND _t_rls.ok IS NOT NULL
      ) AS overrides
    FROM u
    LEFT JOIN active_m am ON true
  `;

  return row ?? null;
}
