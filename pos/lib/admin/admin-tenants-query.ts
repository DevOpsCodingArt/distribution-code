import { pgClient } from "@/db/client";
import {
  PLAN_QUOTA_PRESETS,
  type AdminTenantRowDto,
  type AdminTenantsPayload,
} from "./admin-types";

export async function listAdminTenants(filters?: {
  search?: string | null;
  status?: string | null;
  plan?: string | null;
}): Promise<AdminTenantsPayload> {
  const rows = await pgClient<
    Array<Omit<AdminTenantRowDto, "createdAt"> & { createdAt: Date }>
  >`
    SELECT
      t.id,
      t.slug,
      t.legal_name AS "legalName",
      t.trade_name AS "tradeName",
      t.business_type AS "businessType",
      t.industry_preset AS "industryPreset",
      t.subscription_plan AS "subscriptionPlan",
      t.status,
      t.plan_quotas AS "planQuotas",
      COALESCE(bc.qr_store_invite_code, '') AS "qrStoreInviteCode",
      COALESCE(bc.enable_pos_counter, true) AS "enablePosCounter",
      COALESCE(bc.enable_order_taker_sfa, true) AS "enableOrderTakerSfa",
      COALESCE(bc.enable_b2b_retailer_portal, true) AS "enableB2bRetailerPortal",
      COALESCE(bc.enable_b2c_end_user_portal, true) AS "enableB2cEndUserPortal",
      COALESCE(bc.enable_company_depot_hub, true) AS "enableCompanyDepotHub",
      (SELECT COUNT(*)::int FROM tenant_memberships tm WHERE tm.tenant_id = t.id AND tm.is_active = true) AS "usersCount",
      (SELECT COUNT(*)::int FROM tenant_branches tb WHERE tb.tenant_id = t.id AND tb.is_active = true) AS "branchesCount",
      (SELECT COUNT(*)::int FROM warehouses w WHERE w.tenant_id = t.id AND w.is_active = true) AS "warehousesCount",
      (
        SELECT gu.email FROM tenant_memberships tm
        JOIN global_users gu ON gu.id = tm.global_user_id
        WHERE tm.tenant_id = t.id AND tm.role_type = 'OWNER_CEO'
        ORDER BY tm.joined_at ASC LIMIT 1
      ) AS "ownerEmail",
      (
        SELECT gu.full_name FROM tenant_memberships tm
        JOIN global_users gu ON gu.id = tm.global_user_id
        WHERE tm.tenant_id = t.id AND tm.role_type = 'OWNER_CEO'
        ORDER BY tm.joined_at ASC LIMIT 1
      ) AS "ownerName",
      t.created_at AS "createdAt"
    FROM tenants t
    LEFT JOIN tenant_brand_configs bc ON bc.tenant_id = t.id
    ORDER BY t.created_at DESC
  `;

  const q = filters?.search?.trim().toLowerCase() ?? "";
  const st = filters?.status?.trim().toUpperCase() ?? "";
  const pl = filters?.plan?.trim().toUpperCase() ?? "";

  const mapped = rows
    .map((r) => ({
      ...r,
      planQuotas: r.planQuotas ?? PLAN_QUOTA_PRESETS.FREE_STARTER.quotas,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    }))
    .filter((r) => {
      if (st && st !== "ALL" && r.status !== st) return false;
      if (pl && pl !== "ALL" && r.subscriptionPlan !== pl) return false;
      if (!q) return true;
      return (
        r.tradeName.toLowerCase().includes(q) ||
        r.legalName.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        (r.ownerEmail?.toLowerCase().includes(q) ?? false)
      );
    });

  return { tenants: mapped };
}
