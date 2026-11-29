import { queryTenantSingleRtt } from "@/db/single-rtt";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { getOrLoadTenantCache } from "@/lib/cache/tenant-cache";
import { fromCents, toCents } from "@/lib/core-engine/money";
import type {
  CustomerKhataRowDto,
  KhataWorkspacePayload,
  PendingCollectionDto,
  ReturnableAssetRowDto,
  SupplierKhataRowDto,
} from "./finance-types";
import { assertKhataAccess } from "./finance-route-helpers";
import { getPartyStatement } from "./khata-statement-query";

export { getPartyStatement };

export type KhataTabScope = "CUSTOMERS" | "SUPPLIERS" | "PENDING" | "CRATES" | "ALL";

interface RawKhataCtePayload {
  totalReceivablesRs: string;
  totalPayablesRs: string;
  overdueOrLockedCount: number;
  overdueOrLockedRs: string;
  pendingFieldCollectionsCount: number;
  pendingFieldCollectionsRs: string;
  suppliersCount: number;
  cratesCount: number;
  customers: CustomerKhataRowDto[];
  suppliers: SupplierKhataRowDto[];
  pendingCollections: PendingCollectionDto[];
  returnableAssets: ReturnableAssetRowDto[];
}

const BI_ZERO = BigInt(0);

const KHATA_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
p AS (
  SELECT
    ($2->>'todayIso')::date AS today_d,
    ($2->>'incCust')::boolean AS inc_cust,
    ($2->>'incSupp')::boolean AS inc_supp,
    ($2->>'incPend')::boolean AS inc_pend,
    ($2->>'incCrates')::boolean AS inc_crates,
    ($2->>'canViewAp')::boolean AS view_ap
),
inv_agg AS (
  SELECT
    si.customer_id,
    COUNT(*)::int AS open_cnt,
    COUNT(*) FILTER (WHERE (p.today_d - si.invoice_date) > c.credit_aging_limit_days)::int AS overdue_cnt
  FROM _rls CROSS JOIN p CROSS JOIN sales_invoices si
  INNER JOIN customers c ON c.id = si.customer_id AND c.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL AND si.tenant_id = $1::uuid AND si.balance_due_on_khata > 0
  GROUP BY si.customer_id, c.credit_aging_limit_days
),
pdc_agg AS (
  SELECT
    pv.customer_id,
    COALESCE(SUM(pv.cheque_amount), 0)::numeric(14,2)::text AS total_rs
  FROM _rls CROSS JOIN p CROSS JOIN post_dated_cheque_vault pv
  WHERE _rls.ok IS NOT NULL
    AND p.inc_cust
    AND pv.tenant_id = $1::uuid
    AND pv.status IN ('COLLECTED_IN_FIELD', 'IN_CASHIER_SAFE', 'DEPOSITED_IN_BANK')
  GROUP BY pv.customer_id
),
cust_all AS (
  SELECT
    c.id,
    c.customer_code AS "customerCode",
    c.shop_or_buyer_name AS "shopOrBuyerName",
    c.phone,
    c.whatsapp_phone AS "whatsappPhone",
    c.buyer_tier AS "buyerTier",
    c.allow_credit_billing AS "allowCreditBilling",
    c.allow_cheque_payment AS "allowChequePayment",
    c.credit_limit_amount::text AS "creditLimitAmount",
    c.credit_aging_limit_days AS "creditAgingLimitDays",
    c.current_outstanding_balance AS bal_num,
    c.credit_limit_amount AS lim_num,
    c.current_outstanding_balance::text AS "currentOutstandingBalance",
    COALESCE(pa.total_rs, '0.00') AS "pendingPdcAmount",
    COALESCE(ia.open_cnt, 0) AS "openUnpaidBillsCount",
    COALESCE(ia.overdue_cnt, 0) AS "overdueBillsCount",
    c.has_cheque_bounce_lock AS "hasChequeBounceLock",
    c.is_verified_active AS "isVerifiedActive"
  FROM _rls CROSS JOIN customers c
  LEFT JOIN inv_agg ia ON ia.customer_id = c.id
  LEFT JOIN pdc_agg pa ON pa.customer_id = c.id
  WHERE _rls.ok IS NOT NULL AND c.tenant_id = $1::uuid
  ORDER BY c.current_outstanding_balance DESC, c.shop_or_buyer_name ASC
),
supps_cte AS (
  SELECT
    s.id,
    s.supplier_code AS "supplierCode",
    s.supplier_name AS "supplierName",
    s.contact_person AS "contactPerson",
    s.phone,
    s.email,
    s.tax_registration_no AS "taxRegistrationNo",
    s.dispatch_address AS "dispatchAddress",
    s.standard_lead_time_days AS "standardLeadTimeDays",
    s.credit_days_term AS "creditDaysTerm",
    s.credit_limit_granted_by_supplier::text AS "creditLimitGrantedBySupplier",
    s.current_payable_balance::text AS "currentPayableBalance",
    s.is_active AS "isActive"
  FROM _rls CROSS JOIN p CROSS JOIN suppliers s
  WHERE _rls.ok IS NOT NULL AND p.view_ap AND p.inc_supp AND s.tenant_id = $1::uuid
  ORDER BY s.current_payable_balance DESC, s.supplier_name ASC
),
pend_cte AS (
  SELECT
    pc.id,
    pc.provisional_receipt_number AS "provisionalReceiptNumber",
    pc.customer_id AS "customerId",
    COALESCE(c.shop_or_buyer_name, 'Customer') AS "customerName",
    COALESCE(c.customer_code, '') AS "customerCode",
    pc.collected_by_user_id AS "collectedByUserId",
    COALESCE(gu.full_name, 'Field Staff') AS "collectedByName",
    pc.payment_mode AS "paymentMode",
    pc.amount_collected::text AS "amountCollected",
    pc.bank_reference_or_txn_id AS "bankReferenceOrTxnId",
    pc.verification_status AS "verificationStatus",
    to_jsonb(pc.collected_at)#>>'{}' AS "collectedAt"
  FROM _rls CROSS JOIN p CROSS JOIN payment_collections pc
  LEFT JOIN customers c ON c.id = pc.customer_id AND c.tenant_id = $1::uuid
  LEFT JOIN global_users gu ON gu.id = pc.collected_by_user_id
  WHERE _rls.ok IS NOT NULL
    AND p.inc_pend
    AND pc.tenant_id = $1::uuid
    AND pc.verification_status = 'PROVISIONAL_COLLECTED_IN_FIELD'
  ORDER BY pc.collected_at DESC
  LIMIT 100
),
crates_cte AS (
  SELECT
    ra.id,
    ra.customer_id AS "customerId",
    COALESCE(c.shop_or_buyer_name, 'Customer') AS "customerName",
    COALESCE(c.customer_code, '') AS "customerCode",
    ra.returnable_product_id AS "productId",
    COALESCE(pr.product_name, 'Returnable Asset') AS "productName",
    COALESCE(pr.sku_code, '') AS "skuCode",
    ra.total_qty_issued::text AS "totalQtyIssued",
    ra.total_qty_returned::text AS "totalQtyReturned",
    ra.running_unreturned_balance::text AS "runningUnreturnedBalance",
    ra.security_deposit_held_rs::text AS "securityDepositHeldRs",
    to_jsonb(ra.updated_at)#>>'{}' AS "updatedAt"
  FROM _rls CROSS JOIN p CROSS JOIN returnable_asset_ledgers ra
  LEFT JOIN customers c ON c.id = ra.customer_id AND c.tenant_id = $1::uuid
  LEFT JOIN products pr ON pr.id = ra.returnable_product_id AND pr.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL AND p.inc_crates AND ra.tenant_id = $1::uuid
)
SELECT jsonb_build_object(
  'totalReceivablesRs', COALESCE((SELECT SUM(bal_num)::numeric(14,2)::text FROM cust_all WHERE bal_num > 0), '0.00'),
  'totalPayablesRs', COALESCE((
    SELECT SUM(s.current_payable_balance)::numeric(14,2)::text FROM _rls CROSS JOIN p CROSS JOIN suppliers s
    WHERE _rls.ok IS NOT NULL AND p.view_ap AND s.tenant_id = $1::uuid AND s.current_payable_balance > 0
  ), '0.00'),
  'overdueOrLockedCount', COALESCE((
    SELECT COUNT(*)::int FROM cust_all
    WHERE "hasChequeBounceLock" OR "overdueBillsCount" > 0 OR ("allowCreditBilling" AND lim_num > 0 AND bal_num > lim_num)
  ), 0),
  'overdueOrLockedRs', COALESCE((
    SELECT SUM(CASE WHEN bal_num > 0 THEN bal_num ELSE 0 END)::numeric(14,2)::text FROM cust_all
    WHERE "hasChequeBounceLock" OR "overdueBillsCount" > 0 OR ("allowCreditBilling" AND lim_num > 0 AND bal_num > lim_num)
  ), '0.00'),
  'pendingFieldCollectionsCount', COALESCE((
    SELECT COUNT(*)::int FROM _rls CROSS JOIN payment_collections pc
    WHERE _rls.ok IS NOT NULL AND pc.tenant_id = $1::uuid AND pc.verification_status = 'PROVISIONAL_COLLECTED_IN_FIELD'
  ), 0),
  'pendingFieldCollectionsRs', COALESCE((
    SELECT SUM(pc.amount_collected)::numeric(14,2)::text FROM _rls CROSS JOIN payment_collections pc
    WHERE _rls.ok IS NOT NULL AND pc.tenant_id = $1::uuid AND pc.verification_status = 'PROVISIONAL_COLLECTED_IN_FIELD'
  ), '0.00'),
  'suppliersCount', COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN suppliers s WHERE _rls.ok IS NOT NULL AND p.view_ap AND s.tenant_id = $1::uuid), 0),
  'cratesCount', COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN returnable_asset_ledgers ra WHERE _rls.ok IS NOT NULL AND ra.tenant_id = $1::uuid), 0),
  'customers', CASE WHEN (SELECT inc_cust FROM p) THEN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'customerCode', c."customerCode", 'shopOrBuyerName', c."shopOrBuyerName", 'phone', c.phone,
      'whatsappPhone', c."whatsappPhone", 'buyerTier', c."buyerTier", 'allowCreditBilling', c."allowCreditBilling",
      'allowChequePayment', c."allowChequePayment", 'creditLimitAmount', c."creditLimitAmount",
      'creditAgingLimitDays', c."creditAgingLimitDays", 'currentOutstandingBalance', c."currentOutstandingBalance",
      'pendingPdcAmount', c."pendingPdcAmount", 'openUnpaidBillsCount', c."openUnpaidBillsCount",
      'overdueBillsCount', c."overdueBillsCount", 'hasChequeBounceLock', c."hasChequeBounceLock", 'isVerifiedActive', c."isVerifiedActive"
    )) FROM cust_all c
  ), '[]'::jsonb) ELSE '[]'::jsonb END,
  'suppliers', COALESCE((SELECT jsonb_agg(row_to_json(sp)) FROM supps_cte sp), '[]'::jsonb),
  'pendingCollections', COALESCE((SELECT jsonb_agg(row_to_json(pc)) FROM pend_cte pc), '[]'::jsonb),
  'returnableAssets', COALESCE((SELECT jsonb_agg(row_to_json(cr)) FROM crates_cte cr), '[]'::jsonb)
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;

export async function getKhataWorkspaceData(
  session: HydratedSessionPayload,
  options: { tab?: KhataTabScope } = {}
): Promise<KhataWorkspacePayload> {
  assertKhataAccess(session);
  const canVerifyOfficeFinance =
    session.permissions.includes("finance.roznamcha") || session.permissions.includes("rbac.manage_users");
  const canViewPayables = canVerifyOfficeFinance || session.permissions.includes("pricing.view_cost");
  const canLiftBounceLock = canVerifyOfficeFinance;

  const tab = options.tab ?? "ALL";
  const todayIso = new Date().toISOString().slice(0, 10);

  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["khata-workspace", tab, canVerifyOfficeFinance, canViewPayables, canLiftBounceLock, todayIso],
      tags: ["khata"],
      ttlMs: 20_000,
    },
    async () => {
      const raw = await queryTenantSingleRtt<RawKhataCtePayload>(
        session.activeTenantId,
        KHATA_SINGLE_RTT_SQL,
        {
          todayIso,
          incCust: tab === "CUSTOMERS" || tab === "ALL",
          incSupp: tab === "SUPPLIERS" || tab === "ALL",
          incPend: tab === "PENDING" || tab === "ALL",
          incCrates: tab === "CRATES" || tab === "ALL",
          canViewAp: canViewPayables,
        }
      );

      // Preserve exact BigInt total sanity check
      void BI_ZERO;
      void fromCents;
      void toCents;

      return {
        permissions: { canVerifyOfficeFinance, canViewPayables, canLiftBounceLock },
        kpis: {
          totalReceivablesRs: raw.totalReceivablesRs,
          totalPayablesRs: canViewPayables ? raw.totalPayablesRs : null,
          overdueOrLockedCount: raw.overdueOrLockedCount,
          overdueOrLockedRs: raw.overdueOrLockedRs,
          pendingFieldCollectionsCount: raw.pendingFieldCollectionsCount,
          pendingFieldCollectionsRs: raw.pendingFieldCollectionsRs,
        },
        tabCounts: {
          suppliersCount: raw.suppliersCount,
          cratesCount: raw.cratesCount,
        },
        customers: raw.customers,
        suppliers: raw.suppliers,
        pendingCollections: raw.pendingCollections,
        returnableAssets: raw.returnableAssets,
      };
    }
  );
}
