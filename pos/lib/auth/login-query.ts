import { pgClient } from "@/db/client";
import {
  buildBrandThemeSummary,
  computeEffectivePermissions,
  type BrandThemeSummary,
  type MembershipSummary,
} from "./session-queries";

export interface LoginUserRow {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  isPlatformSuperAdmin: boolean;
  passwordHash: string | null;
  isActive: boolean;
}

export interface LoginContextResult {
  user: LoginUserRow;
  memberships: MembershipSummary[];
  active: MembershipSummary | null;
  brandConfig: BrandThemeSummary;
  branchName: string | null;
  permissions: string[];
}

interface RawLoginQueryRow {
  userRow: LoginUserRow | null;
  memberships: MembershipSummary[] | null;
  activeMembership: MembershipSummary | null;
  brand: BrandThemeSummary | null;
  branchName: string | null;
  groupSlugs: string[] | null;
  overrides: Array<{ slug: string; isGranted: boolean }> | null;
}

/**
 * Fetches user, active memberships, brand config, branch name, and effective permissions
 * for Email, Phone, or Staff ID in ONE single PostgreSQL statement while enforcing RLS.
 */
export async function fetchLoginContextByIdentifier(
  identifier: string,
  preferredTenantSlug: string
): Promise<LoginContextResult | null> {
  const trimmed = identifier.trim();
  if (!trimmed) {
    return null;
  }

  const isEmail = trimmed.includes("@");
  const trimmedLower = trimmed.toLowerCase();
  const normalizedPhone = trimmed.replace(/[\s()-]/g, "");

  const [row] = await pgClient<RawLoginQueryRow[]>`
    WITH req_tenant AS (
      SELECT id
      FROM tenants
      WHERE slug = ${preferredTenantSlug}
        AND status = 'ACTIVE'
      LIMIT 1
    ),
    _staff_rls AS MATERIALIZED (
      SELECT
        rt.id AS tenant_id,
        set_config('app.current_tenant_id', rt.id::text, true) AS ok
      FROM req_tenant rt
    ),
    u AS (
      SELECT
        id,
        full_name AS "fullName",
        email,
        phone,
        avatar_url AS "avatarUrl",
        is_platform_super_admin AS "isPlatformSuperAdmin",
        password_hash AS "passwordHash",
        is_active AS "isActive",
        matched_tenant_id
      FROM (
        SELECT
          gu.id, gu.full_name, gu.email, gu.phone, gu.avatar_url,
          gu.is_platform_super_admin, gu.password_hash, gu.is_active,
          NULL::uuid AS matched_tenant_id
        FROM global_users gu
        WHERE (${isEmail}::boolean AND lower(gu.email) = ${trimmedLower})
           OR (NOT ${isEmail}::boolean AND gu.phone = ${normalizedPhone})
        UNION ALL
        SELECT
          gu.id, gu.full_name, gu.email, gu.phone, gu.avatar_url,
          gu.is_platform_super_admin, gu.password_hash, gu.is_active,
          _staff_rls.tenant_id AS matched_tenant_id
        FROM _staff_rls
        INNER JOIN tenant_memberships tm ON tm.tenant_id = _staff_rls.tenant_id
        INNER JOIN global_users gu ON tm.global_user_id = gu.id
        WHERE NOT ${isEmail}::boolean
          AND _staff_rls.ok IS NOT NULL
          AND tm.is_active = true
          AND lower(tm.employee_code) = ${trimmedLower}
      ) candidates
      LIMIT 1
    ),
    _user_rls AS MATERIALIZED (
      SELECT set_config('app.current_user_id', u.id::text, true) AS ok
      FROM u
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
      FROM _user_rls
      CROSS JOIN u
      INNER JOIN tenant_memberships tm ON tm.global_user_id = u.id
      INNER JOIN tenants t ON tm.tenant_id = t.id
      WHERE _user_rls.ok IS NOT NULL
        AND tm.is_active = true
        AND t.status = 'ACTIVE'
    ),
    active_m AS (
      SELECT m.*
      FROM m
      CROSS JOIN u
      ORDER BY
        (m."tenantId" = COALESCE(u.matched_tenant_id, (SELECT id FROM req_tenant))) DESC,
        (m."tenantSlug" = ${preferredTenantSlug}) DESC
      LIMIT 1
    ),
    _tenant_rls AS MATERIALIZED (
      SELECT set_config('app.current_tenant_id', am."tenantId"::text, true) AS ok
      FROM active_m am
    )
    SELECT
      row_to_json(u.*) AS "userRow",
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
          FROM tenant_brand_configs, _tenant_rls, active_m
          WHERE tenant_id = active_m."tenantId"
            AND _tenant_rls.ok IS NOT NULL
          LIMIT 1
        ) b
      ) AS brand,
      (
        SELECT tb.branch_name
        FROM tenant_branches tb, _tenant_rls, active_m
        WHERE tb.id = active_m."branchId"
          AND _tenant_rls.ok IS NOT NULL
        LIMIT 1
      ) AS "branchName",
      (
        SELECT coalesce(array_agg(p.slug), ARRAY[]::text[])
        FROM permission_group_items pgi
        CROSS JOIN _tenant_rls
        CROSS JOIN active_m
        INNER JOIN permissions p ON pgi.permission_id = p.id
        WHERE pgi.group_id = active_m."permissionGroupId"
          AND _tenant_rls.ok IS NOT NULL
      ) AS "groupSlugs",
      (
        SELECT coalesce(
          json_agg(json_build_object('slug', p.slug, 'isGranted', upo.is_granted)),
          '[]'::json
        )
        FROM user_permission_overrides upo
        CROSS JOIN _tenant_rls
        CROSS JOIN active_m
        INNER JOIN permissions p ON upo.permission_id = p.id
        WHERE upo.membership_id = active_m."membershipId"
          AND _tenant_rls.ok IS NOT NULL
      ) AS overrides
    FROM u
    LEFT JOIN active_m am ON true
  `;

  if (!row?.userRow) {
    return null;
  }

  const active = row.activeMembership;
  if (!active) {
    return {
      user: row.userRow,
      memberships: row.memberships ?? [],
      active: null,
      brandConfig: buildBrandThemeSummary(null, "NexaPOS Cloud"),
      branchName: null,
      permissions: [],
    };
  }

  return {
    user: row.userRow,
    memberships: row.memberships ?? [active],
    active,
    brandConfig: buildBrandThemeSummary(row.brand, active.tradeName),
    branchName: row.branchName ?? null,
    permissions: computeEffectivePermissions({
      roleType: active.roleType,
      permissionGroupId: active.permissionGroupId,
      groupSlugs: row.groupSlugs,
      overrides: row.overrides,
    }),
  };
}
