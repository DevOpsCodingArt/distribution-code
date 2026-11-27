import { queryTenantSingleRtt } from "@/db/single-rtt";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { getOrLoadTenantCache } from "@/lib/cache/tenant-cache";
import { assertCompanyStaffSession } from "./admin-route-helpers";
import {
  type ActiveSessionRowDto,
  AdminDomainError,
  type BranchRowDto,
  type BrandDivisionRowDto,
  type SettingsWorkspacePayload,
} from "./admin-types";

export type SettingsTabScope = "PROFILE" | "COMPANY" | "BRANDING" | "ALL";

interface RawSettingsCtePayload {
  userRow: {
    id: string;
    fullName: string;
    phone: string | null;
    email: string | null;
    preferredLocale: string;
    avatarUrl: string | null;
  } | null;
  mySessions: Array<{
    id: string;
    userId: string;
    deviceName: string | null;
    ipAddress: string | null;
    isRevoked: boolean;
    expiresAt: string;
    createdAt: string;
  }>;
  company: SettingsWorkspacePayload["company"];
  brand: SettingsWorkspacePayload["brand"];
  branches: BranchRowDto[];
  divisions: BrandDivisionRowDto[];
}

const SETTINGS_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
p AS (
  SELECT
    ($2->>'userId')::uuid AS uid,
    ($2->>'canWhiteLabel')::boolean AS can_wl,
    ($2->>'incProfile')::boolean AS inc_prof,
    ($2->>'incOrg')::boolean AS inc_org
),
u_cte AS (
  SELECT
    gu.id,
    gu.full_name AS "fullName",
    gu.phone,
    gu.email,
    gu.preferred_locale AS "preferredLocale",
    gu.avatar_url AS "avatarUrl"
  FROM _rls CROSS JOIN p CROSS JOIN global_users gu
  WHERE _rls.ok IS NOT NULL AND gu.id = p.uid
  LIMIT 1
),
sess_cte AS (
  SELECT
    rt.id,
    rt.global_user_id AS "userId",
    rt.device_name AS "deviceName",
    rt.ip_address AS "ipAddress",
    rt.is_revoked AS "isRevoked",
    to_jsonb(rt.expires_at)#>>'{}' AS "expiresAt",
    to_jsonb(rt.created_at)#>>'{}' AS "createdAt"
  FROM _rls CROSS JOIN p CROSS JOIN auth_refresh_tokens rt
  WHERE _rls.ok IS NOT NULL
    AND p.inc_prof
    AND rt.global_user_id = p.uid
    AND rt.active_tenant_id = $1::uuid
    AND rt.is_revoked = false
    AND rt.expires_at > NOW()
  ORDER BY rt.created_at DESC
  LIMIT 20
),
comp_cte AS (
  SELECT
    t.id,
    t.slug,
    t.legal_name AS "legalName",
    t.trade_name AS "tradeName",
    t.business_type AS "businessType",
    t.industry_preset AS "industryPreset",
    t.subscription_plan AS "subscriptionPlan",
    t.tax_registration_number AS "taxRegistrationNumber",
    t.sales_tax_number AS "salesTaxNumber",
    t.partner_connection_invite_code AS "partnerConnectionInviteCode",
    t.workflow_rules_config AS "workflowRulesConfig"
  FROM _rls CROSS JOIN p CROSS JOIN tenants t
  WHERE _rls.ok IS NOT NULL AND p.can_wl AND p.inc_org AND t.id = $1::uuid
  LIMIT 1
),
brand_cte AS (
  SELECT
    bc.display_brand_name AS "displayBrandName",
    bc.primary_logo_url AS "primaryLogoUrl",
    bc.secondary_logo_url AS "secondaryLogoUrl",
    bc.theme_primary_hex AS "themePrimaryHex",
    bc.theme_secondary_hex AS "themeSecondaryHex",
    bc.custom_domain AS "customDomain",
    bc.qr_store_invite_code AS "qrStoreInviteCode",
    bc.default_locale AS "defaultLocale",
    bc.enable_pos_counter AS "enablePosCounter",
    bc.enable_order_taker_sfa AS "enableOrderTakerSfa",
    bc.enable_b2b_retailer_portal AS "enableB2bRetailerPortal",
    bc.enable_b2c_end_user_portal AS "enableB2cEndUserPortal",
    bc.enable_company_depot_hub AS "enableCompanyDepotHub",
    bc.receipt_header_text AS "receiptHeaderText",
    bc.receipt_footer_text AS "receiptFooterText",
    bc.invoice_terms_text AS "invoiceTermsText"
  FROM _rls CROSS JOIN p CROSS JOIN tenant_brand_configs bc
  WHERE _rls.ok IS NOT NULL AND p.can_wl AND p.inc_org AND bc.tenant_id = $1::uuid
  LIMIT 1
),
branches_cte AS (
  SELECT
    tb.id,
    tb.branch_code AS "branchCode",
    tb.branch_name AS "branchName",
    tb.city,
    tb.address,
    tb.phone,
    tb.is_head_office AS "isHeadOffice",
    tb.is_active AS "isActive"
  FROM _rls CROSS JOIN p CROSS JOIN tenant_branches tb
  WHERE _rls.ok IS NOT NULL AND p.can_wl AND p.inc_org AND tb.tenant_id = $1::uuid
  ORDER BY tb.is_head_office DESC, tb.branch_name ASC
),
divs_cte AS (
  SELECT
    bd.id,
    bd.division_code AS "divisionCode",
    bd.division_name AS "divisionName",
    bd.description,
    bd.is_active AS "isActive"
  FROM _rls CROSS JOIN p CROSS JOIN brand_divisions bd
  WHERE _rls.ok IS NOT NULL AND p.can_wl AND p.inc_org AND bd.tenant_id = $1::uuid
  ORDER BY bd.division_name ASC
)
SELECT jsonb_build_object(
  'userRow', (SELECT row_to_json(u) FROM u_cte u),
  'mySessions', COALESCE((SELECT jsonb_agg(row_to_json(s)) FROM sess_cte s), '[]'::jsonb),
  'company', (SELECT row_to_json(c) FROM comp_cte c),
  'brand', (SELECT row_to_json(b) FROM brand_cte b),
  'branches', COALESCE((SELECT jsonb_agg(row_to_json(br)) FROM branches_cte br), '[]'::jsonb),
  'divisions', COALESCE((SELECT jsonb_agg(row_to_json(dv)) FROM divs_cte dv), '[]'::jsonb)
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;

export async function getSettingsWorkspaceData(
  session: HydratedSessionPayload,
  options: { tab?: SettingsTabScope } = {}
): Promise<SettingsWorkspacePayload> {
  assertCompanyStaffSession(session);
  const canWhiteLabel =
    session.permissions.includes("settings.white_label") || session.permissions.includes("rbac.manage_users");
  const canManageAnnouncements = session.permissions.includes("notifications.manage_announcements");
  const tab = options.tab ?? "ALL";

  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: [
        "settings-workspace",
        tab,
        session.userId,
        session.roleType,
        session.employeeCode ?? "",
        canWhiteLabel,
        canManageAnnouncements,
      ],
      tags: ["settings"],
      ttlMs: 60_000,
    },
    async () => {
      const raw = await queryTenantSingleRtt<RawSettingsCtePayload>(
        session.activeTenantId,
        SETTINGS_SINGLE_RTT_SQL,
        {
          userId: session.userId,
          canWhiteLabel,
          incProfile: tab === "PROFILE" || tab === "ALL",
          incOrg: tab === "COMPANY" || tab === "BRANDING" || tab === "ALL",
        }
      );

      if (!raw.userRow) throw new AdminDomainError("NOT_FOUND", "User profile not found.", 404);
      const u = raw.userRow;

      const mySessions: ActiveSessionRowDto[] = raw.mySessions.map((t) => ({
        ...t,
        userName: u.fullName,
        userPhone: u.phone ?? "",
        roleType: session.roleType,
        isCurrentUser: true,
      }));

      return {
        permissions: { canWhiteLabel, canManageAnnouncements },
        profile: {
          userId: u.id,
          fullName: u.fullName,
          phone: u.phone ?? "",
          email: u.email,
          preferredLocale: u.preferredLocale,
          avatarUrl: u.avatarUrl,
          roleType: session.roleType,
          employeeCode: session.employeeCode,
        },
        mySessions,
        company: canWhiteLabel ? raw.company : null,
        brand: canWhiteLabel ? raw.brand : null,
        branches: canWhiteLabel ? raw.branches : [],
        divisions: canWhiteLabel ? raw.divisions : [],
      };
    }
  );
}
