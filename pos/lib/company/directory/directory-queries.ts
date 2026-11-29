import { queryTenantSingleRtt } from "@/db/single-rtt";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { getOrLoadTenantCache } from "@/lib/cache/tenant-cache";
import { getSingleConsumerById, getSingleTradeAccountById } from "./directory-single-queries";
import type {
  ConsumersDirectoryPayload,
  DirectConsumerDto,
  TradeDirectoryPayload,
} from "./types";
import { assertManageB2bPermission, assertManageB2cPermission } from "./validators";

export { getSingleConsumerById, getSingleTradeAccountById };

const TRADE_DIRECTORY_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
branches_cte AS (
  SELECT tb.id, tb.branch_code AS "branchCode", tb.branch_name AS "branchName"
  FROM _rls CROSS JOIN tenant_branches tb
  WHERE _rls.ok IS NOT NULL AND tb.tenant_id = $1::uuid AND tb.is_active = true
  ORDER BY tb.branch_code ASC
),
members_cte AS (
  SELECT
    gu.id,
    gu.full_name AS "fullName",
    gu.email,
    gu.avatar_url AS "avatarUrl",
    tm.employee_code AS "employeeCode",
    tm.role_type AS "roleType",
    tm.linked_customer_id AS "linkedCustomerId"
  FROM _rls CROSS JOIN tenant_memberships tm
  INNER JOIN global_users gu ON gu.id = tm.global_user_id
  WHERE _rls.ok IS NOT NULL AND tm.tenant_id = $1::uuid AND tm.is_active = true
),
beats_raw AS (
  SELECT rb.*
  FROM _rls CROSS JOIN route_beats rb
  WHERE _rls.ok IS NOT NULL AND rb.tenant_id = $1::uuid
  ORDER BY rb.beat_code ASC
),
accounts_raw AS (
  SELECT c.*
  FROM _rls CROSS JOIN customers c
  WHERE _rls.ok IS NOT NULL
    AND c.tenant_id = $1::uuid
    AND c.buyer_tier IN ('BUSINESS_RETAILER', 'WHOLESALER', 'SUB_DISTRIBUTOR', 'INSTITUTIONAL')
  ORDER BY c.created_at DESC
  LIMIT 300
),
beat_counts AS (
  SELECT assigned_route_beat_id AS beat_id, COUNT(*)::int AS cnt
  FROM accounts_raw
  WHERE assigned_route_beat_id IS NOT NULL
  GROUP BY assigned_route_beat_id
),
accounts_cte AS (
  SELECT
    c.id,
    c.customer_code AS "customerCode",
    c.shop_or_buyer_name AS "shopOrBuyerName",
    c.owner_contact_name AS "ownerContactName",
    c.phone,
    c.whatsapp_phone AS "whatsappPhone",
    c.buyer_tier AS "buyerTier",
    c.channel_type AS "channelType",
    c.tax_registration_no AS "taxRegistrationNo",
    c.is_tax_filer AS "isTaxFiler",
    c.address,
    c.assigned_route_beat_id AS "assignedRouteBeatId",
    CASE WHEN rb.id IS NULL THEN NULL ELSE rb.beat_code || ' — ' || rb.beat_name END AS "routeBeatLabel",
    c.visit_sequence_order AS "visitSequenceOrder",
    c.allow_credit_billing AS "allowCreditBilling",
    c.allow_cheque_payment AS "allowChequePayment",
    c.credit_limit_amount::text AS "creditLimitAmount",
    c.credit_aging_limit_days AS "creditAgingLimitDays",
    c.max_open_unpaid_bills AS "maxOpenUnpaidBills",
    c.current_outstanding_balance::text AS "currentOutstandingBalance",
    c.has_cheque_bounce_lock AS "hasChequeBounceLock",
    c.max_annual_damage_return_pct::text AS "maxAnnualDamageReturnPct",
    c.shop_photo_url AS "shopPhotoUrl",
    c.document_photo_url AS "documentPhotoUrl",
    c.is_verified_active AS "isVerifiedActive",
    (pl.id IS NOT NULL) AS "hasPortalLogin",
    pl.id AS "portalUserId",
    pl.email AS "portalEmail",
    pl."avatarUrl" AS "portalAvatarUrl",
    to_jsonb(c.created_at)#>>'{}' AS "createdAt"
  FROM accounts_raw c
  LEFT JOIN beats_raw rb ON rb.id = c.assigned_route_beat_id
  LEFT JOIN LATERAL (
    SELECT m.id, m.email, m."avatarUrl"
    FROM members_cte m
    WHERE m."linkedCustomerId" = c.id
    LIMIT 1
  ) pl ON true
  ORDER BY c.created_at DESC
),
beats_cte AS (
  SELECT
    b.id,
    b.branch_id AS "branchId",
    COALESCE(br."branchName", 'Branch') AS "branchName",
    b.beat_code AS "beatCode",
    b.beat_name AS "beatName",
    b.city_or_zone AS "cityOrZone",
    b.territory_name AS "territoryName",
    b.scheduled_day_of_week AS "scheduledDayOfWeek",
    b.assigned_order_taker_user_id AS "assignedOrderTakerUserId",
    ot."fullName" AS "assignedOrderTakerName",
    b.assigned_driver_user_id AS "assignedDriverUserId",
    drv."fullName" AS "assignedDriverName",
    COALESCE(bc.cnt, 0) AS "linkedAccountsCount",
    b.is_active AS "isActive"
  FROM beats_raw b
  LEFT JOIN branches_cte br ON br.id = b.branch_id
  LEFT JOIN LATERAL (SELECT m."fullName" FROM members_cte m WHERE m.id = b.assigned_order_taker_user_id LIMIT 1) ot ON true
  LEFT JOIN LATERAL (SELECT m."fullName" FROM members_cte m WHERE m.id = b.assigned_driver_user_id LIMIT 1) drv ON true
  LEFT JOIN beat_counts bc ON bc.beat_id = b.id
  ORDER BY b.beat_code ASC
)
SELECT jsonb_build_object(
  'accounts', COALESCE((SELECT jsonb_agg(row_to_json(a)) FROM accounts_cte a), '[]'::jsonb),
  'beats', COALESCE((SELECT jsonb_agg(row_to_json(b)) FROM beats_cte b), '[]'::jsonb),
  'pickers', jsonb_build_object(
    'branches', COALESCE((SELECT jsonb_agg(row_to_json(br)) FROM branches_cte br), '[]'::jsonb),
    'orderTakers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', m.id, 'fullName', m."fullName", 'employeeCode', m."employeeCode"))
      FROM members_cte m
      WHERE m."roleType" IN ('ORDER_TAKER_SFA', 'VAN_SALESMAN', 'OPERATIONS_MANAGER', 'OWNER_CEO')
    ), '[]'::jsonb),
    'drivers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', m.id, 'fullName', m."fullName", 'employeeCode', m."employeeCode"))
      FROM members_cte m
      WHERE m."roleType" IN ('DELIVERY_DRIVER', 'VAN_SALESMAN', 'OPERATIONS_MANAGER', 'OWNER_CEO')
    ), '[]'::jsonb)
  )
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;

const CONSUMERS_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
consumers_cte AS (
  SELECT
    c.id,
    c.customer_code AS "customerCode",
    c.shop_or_buyer_name AS "fullName",
    c.phone,
    c.whatsapp_phone AS "whatsappPhone",
    c.buyer_tier AS "buyerTier",
    c.address,
    c.tax_registration_no AS "taxRegistrationNo",
    c.is_tax_filer AS "isTaxFiler",
    c.allow_credit_billing AS "allowCreditBilling",
    c.allow_cheque_payment AS "allowChequePayment",
    c.credit_limit_amount::text AS "creditLimitAmount",
    c.credit_aging_limit_days AS "creditAgingLimitDays",
    c.max_open_unpaid_bills AS "maxOpenUnpaidBills",
    c.current_outstanding_balance::text AS "currentOutstandingBalance",
    c.has_cheque_bounce_lock AS "hasChequeBounceLock",
    c.max_annual_damage_return_pct::text AS "maxAnnualDamageReturnPct",
    c.loyalty_points_balance AS "loyaltyPointsBalance",
    c.shop_photo_url AS "photoUrl",
    c.document_photo_url AS "documentPhotoUrl",
    c.is_verified_active AS "isVerifiedActive",
    (pl.id IS NOT NULL) AS "hasPortalLogin",
    pl.id AS "portalUserId",
    pl.email AS "portalEmail",
    pl.avatar_url AS "portalAvatarUrl",
    to_jsonb(c.created_at)#>>'{}' AS "createdAt"
  FROM _rls CROSS JOIN customers c
  LEFT JOIN LATERAL (
    SELECT gu.id, gu.email, gu.avatar_url
    FROM _rls r2 CROSS JOIN tenant_memberships tm
    INNER JOIN global_users gu ON gu.id = tm.global_user_id
    WHERE r2.ok IS NOT NULL
      AND tm.tenant_id = $1::uuid
      AND tm.is_active = true
      AND tm.linked_customer_id = c.id
    LIMIT 1
  ) pl ON true
  WHERE _rls.ok IS NOT NULL
    AND c.tenant_id = $1::uuid
    AND c.buyer_tier IN ('END_USER_MRP', 'VIP_MEMBER')
  ORDER BY c.created_at DESC
  LIMIT 300
)
SELECT jsonb_build_object(
  'consumers', COALESCE((SELECT jsonb_agg(row_to_json(cs)) FROM consumers_cte cs), '[]'::jsonb)
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;

export async function listTradeDirectoryData(
  session: HydratedSessionPayload
): Promise<TradeDirectoryPayload> {
  assertManageB2bPermission(session);
  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["directory-trade"],
      tags: ["directory"],
      ttlMs: 30_000,
    },
    () => queryTenantSingleRtt<TradeDirectoryPayload>(session.activeTenantId, TRADE_DIRECTORY_SINGLE_RTT_SQL)
  );
}

export async function listConsumersDirectoryData(
  session: HydratedSessionPayload
): Promise<ConsumersDirectoryPayload> {
  assertManageB2cPermission(session);
  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["directory-consumers", session.activeBranchId ?? ""],
      tags: ["directory"],
      ttlMs: 30_000,
    },
    async () => {
      const res = await queryTenantSingleRtt<{ consumers: DirectConsumerDto[] }>(
        session.activeTenantId,
        CONSUMERS_SINGLE_RTT_SQL
      );
      return {
        consumers: res.consumers ?? [],
        defaultBranchId: session.activeBranchId,
      };
    }
  );
}
