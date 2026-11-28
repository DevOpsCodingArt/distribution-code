export const DASHBOARD_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
p AS (
  SELECT
    ($2->>'rangeStart')::date AS r_start,
    ($2->>'prevStart')::date AS p_start,
    ($2->>'prevEnd')::date AS p_end,
    ($2->>'todayIso')::date AS t_day,
    ($2->>'incCost')::boolean AS inc_cost,
    ($2->>'incFin')::boolean AS inc_fin,
    ($2->>'incKhata')::boolean AS inc_khata,
    ($2->>'incApprovals')::boolean AS inc_appr,
    ($2->>'incFleet')::boolean AS inc_fleet,
    ($2->>'incAudit')::boolean AS inc_audit
),
inv_cur AS (
  SELECT
    COUNT(*)::int AS cnt,
    COALESCE(SUM(si.net_payable_amount), 0)::numeric(14,2)::text AS net_rs,
    COALESCE(SUM(si.total_discount_amount), 0)::numeric(14,2)::text AS disc_rs
  FROM _rls CROSS JOIN p CROSS JOIN sales_invoices si
  WHERE _rls.ok IS NOT NULL
    AND si.tenant_id = $1::uuid
    AND si.invoice_date >= p.r_start
    AND si.invoice_date <= p.t_day
    AND si.epod_status <> 'REJECTED_AT_DOORSTEP'
),
inv_prev AS (
  SELECT COALESCE(SUM(si.net_payable_amount), 0)::numeric(14,2)::text AS net_rs
  FROM _rls CROSS JOIN p CROSS JOIN sales_invoices si
  WHERE _rls.ok IS NOT NULL
    AND si.tenant_id = $1::uuid
    AND si.invoice_date >= p.p_start
    AND si.invoice_date <= p.p_end
    AND si.epod_status <> 'REJECTED_AT_DOORSTEP'
),
cogs_cte AS (
  SELECT COALESCE(SUM(jl.debit_amount - jl.credit_amount), 0)::numeric(14,2)::text AS cogs_rs
  FROM _rls CROSS JOIN p CROSS JOIN journal_lines jl
  INNER JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.tenant_id = $1::uuid
  INNER JOIN chart_of_accounts ca ON ca.id = jl.gl_account_id AND ca.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL
    AND p.inc_cost
    AND jl.tenant_id = $1::uuid
    AND ca.account_category = 'COST_OF_GOODS_SOLD'
    AND je.entry_date >= p.r_start
    AND je.entry_date <= p.t_day
),
fin_cte AS (
  SELECT
    COALESCE((SELECT SUM(ca.current_balance) FROM _rls CROSS JOIN chart_of_accounts ca WHERE _rls.ok IS NOT NULL AND ca.tenant_id = $1::uuid AND ca.account_code = '1001'), 0)::numeric(14,2)::text AS safe_rs,
    COALESCE((SELECT SUM(ca.current_balance) FROM _rls CROSS JOIN chart_of_accounts ca WHERE _rls.ok IS NOT NULL AND ca.tenant_id = $1::uuid AND ca.account_code = '1010'), 0)::numeric(14,2)::text AS bank_rs,
    COALESCE((SELECT SUM(je.roznamcha_cash_in_rs) FROM _rls CROSS JOIN p CROSS JOIN journal_entries je WHERE _rls.ok IS NOT NULL AND je.tenant_id = $1::uuid AND je.entry_date = p.t_day), 0)::numeric(14,2)::text AS cash_in,
    COALESCE((SELECT SUM(je.roznamcha_cash_out_rs) FROM _rls CROSS JOIN p CROSS JOIN journal_entries je WHERE _rls.ok IS NOT NULL AND je.tenant_id = $1::uuid AND je.entry_date = p.t_day), 0)::numeric(14,2)::text AS cash_out,
    COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN payment_collections pc WHERE _rls.ok IS NOT NULL AND pc.tenant_id = $1::uuid AND pc.verification_status = 'PROVISIONAL_COLLECTED_IN_FIELD' AND pc.eod_handover_id IS NULL), 0) AS field_cnt,
    COALESCE((SELECT SUM(pc.amount_collected) FROM _rls CROSS JOIN payment_collections pc WHERE _rls.ok IS NOT NULL AND pc.tenant_id = $1::uuid AND pc.verification_status = 'PROVISIONAL_COLLECTED_IN_FIELD' AND pc.eod_handover_id IS NULL), 0)::numeric(14,2)::text AS field_rs
  FROM p WHERE p.inc_fin
),
khata_sum AS (
  SELECT
    COALESCE((SELECT SUM(c.current_outstanding_balance) FROM _rls CROSS JOIN customers c WHERE _rls.ok IS NOT NULL AND c.tenant_id = $1::uuid AND c.current_outstanding_balance > 0), 0)::numeric(14,2)::text AS rec_rs,
    COALESCE((SELECT COUNT(*) FILTER (WHERE c.has_cheque_bounce_lock)::int FROM _rls CROSS JOIN customers c WHERE _rls.ok IS NOT NULL AND c.tenant_id = $1::uuid), 0) AS bounce_cnt,
    COALESCE((
      SELECT SUM(si.balance_due_on_khata) FROM _rls CROSS JOIN p CROSS JOIN sales_invoices si
      INNER JOIN customers c ON c.id = si.customer_id AND c.tenant_id = $1::uuid
      WHERE _rls.ok IS NOT NULL AND si.tenant_id = $1::uuid AND si.balance_due_on_khata > 0
        AND si.invoice_date + c.credit_aging_limit_days < p.t_day
    ), 0)::numeric(14,2)::text AS overdue_rs,
    COALESCE((
      SELECT COUNT(DISTINCT si.customer_id)::int FROM _rls CROSS JOIN p CROSS JOIN sales_invoices si
      INNER JOIN customers c ON c.id = si.customer_id AND c.tenant_id = $1::uuid
      WHERE _rls.ok IS NOT NULL AND si.tenant_id = $1::uuid AND si.balance_due_on_khata > 0
        AND si.invoice_date + c.credit_aging_limit_days < p.t_day
    ), 0) AS overdue_cnt,
    COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN post_dated_cheque_vault pdc WHERE _rls.ok IS NOT NULL AND pdc.tenant_id = $1::uuid AND pdc.status IN ('COLLECTED_IN_FIELD','IN_CASHIER_SAFE','DEPOSITED_IN_BANK') AND pdc.cheque_maturity_date <= p.t_day + 7), 0) AS pdc_cnt,
    COALESCE((SELECT SUM(pdc.cheque_amount) FROM _rls CROSS JOIN p CROSS JOIN post_dated_cheque_vault pdc WHERE _rls.ok IS NOT NULL AND pdc.tenant_id = $1::uuid AND pdc.status IN ('COLLECTED_IN_FIELD','IN_CASHIER_SAFE','DEPOSITED_IN_BANK') AND pdc.cheque_maturity_date <= p.t_day + 7), 0)::numeric(14,2)::text AS pdc_rs
  FROM p WHERE p.inc_khata
),
overdue_top AS (
  SELECT
    c.id,
    c.customer_code AS "customerCode",
    c.shop_or_buyer_name AS "shopOrBuyerName",
    c.buyer_tier::text AS "buyerTier",
    c.current_outstanding_balance::numeric(14,2)::text AS "outstandingRs",
    c.credit_limit_amount::numeric(14,2)::text AS "creditLimitRs",
    CASE WHEN c.credit_limit_amount > 0 THEN ROUND((c.current_outstanding_balance / c.credit_limit_amount) * 100)::int ELSE 0 END AS "utilizationPct",
    COALESCE((
      SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN sales_invoices si
      WHERE _rls.ok IS NOT NULL AND si.tenant_id = $1::uuid AND si.customer_id = c.id
        AND si.balance_due_on_khata > 0 AND si.invoice_date + c.credit_aging_limit_days < p.t_day
    ), 0) AS "overdueBillsCount",
    c.has_cheque_bounce_lock AS "hasChequeBounceLock"
  FROM _rls CROSS JOIN p CROSS JOIN customers c
  WHERE _rls.ok IS NOT NULL AND p.inc_khata AND c.tenant_id = $1::uuid
    AND (c.current_outstanding_balance > 0 OR c.has_cheque_bounce_lock)
  ORDER BY c.has_cheque_bounce_lock DESC, "overdueBillsCount" DESC, c.current_outstanding_balance DESC
  LIMIT 6
),
stock_agg AS (
  SELECT
    sb.product_id,
    sb.batch_id,
    sb.stock_bucket::text AS bucket,
    sb.quantity_in_base_uom - COALESCE((
      SELECT SUM(sr.reserved_base_qty) FROM _rls CROSS JOIN stock_reservations sr
      WHERE _rls.ok IS NOT NULL AND sr.tenant_id = $1::uuid AND sr.stock_balance_id = sb.id
        AND sr.status = 'ACTIVE_LOCK' AND sr.soft_lock_expires_at > NOW()
    ), 0) AS free_qty,
    ib.batch_lot_number,
    ib.expiry_date,
    ib.landed_unit_cost,
    ib.is_expired_blocked,
    pr.sku_code,
    pr.product_name,
    pr.base_uom::text AS base_uom
  FROM _rls CROSS JOIN stock_balances sb
  INNER JOIN inventory_batches ib ON ib.id = sb.batch_id AND ib.tenant_id = $1::uuid
  INNER JOIN products pr ON pr.id = sb.product_id AND pr.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL AND sb.tenant_id = $1::uuid AND sb.quantity_in_base_uom > 0
),
oos_skus AS (
  SELECT pr.id, pr.sku_code AS "skuCode", pr.product_name AS "productName", pr.base_uom::text AS "baseUom"
  FROM _rls CROSS JOIN products pr
  WHERE _rls.ok IS NOT NULL AND pr.tenant_id = $1::uuid AND pr.is_active = true
    AND NOT EXISTS (
      SELECT 1 FROM stock_agg sa WHERE sa.product_id = pr.id AND sa.bucket = 'SALEABLE' AND sa.free_qty > 0 AND NOT sa.is_expired_blocked
    )
  ORDER BY pr.product_name ASC
  LIMIT 8
),
expiry_watch AS (
  SELECT
    sa.batch_id AS "batchId",
    sa.product_id AS "productId",
    sa.sku_code AS "skuCode",
    sa.product_name AS "productName",
    sa.batch_lot_number AS "batchLotNumber",
    to_jsonb(sa.expiry_date)#>>'{}' AS "expiryDate",
    (sa.expiry_date - p.t_day)::int AS "daysLeft",
    SUM(GREATEST(sa.free_qty, 0))::numeric(14,4)::text AS "availableBaseQty",
    sa.base_uom AS "baseUom",
    CASE WHEN p.inc_cost THEN SUM(GREATEST(sa.free_qty, 0) * sa.landed_unit_cost)::numeric(14,2)::text ELSE NULL END AS "atRiskValueRs"
  FROM stock_agg sa CROSS JOIN p
  WHERE sa.bucket = 'SALEABLE' AND sa.expiry_date IS NOT NULL AND sa.expiry_date <= p.t_day + 90 AND sa.free_qty > 0
  GROUP BY sa.batch_id, sa.product_id, sa.sku_code, sa.product_name, sa.batch_lot_number, sa.expiry_date, p.t_day, sa.base_uom, p.inc_cost
  ORDER BY sa.expiry_date ASC
  LIMIT 6
),
trend_series AS (
  SELECT
    d::date::text AS "dayIso",
    to_char(d, 'DD Mon') AS label,
    COALESCE((
      SELECT SUM(si.net_payable_amount) FROM _rls CROSS JOIN sales_invoices si
      WHERE _rls.ok IS NOT NULL AND si.tenant_id = $1::uuid AND si.invoice_date = d::date AND si.epod_status <> 'REJECTED_AT_DOORSTEP'
    ), 0)::numeric(14,2)::text AS "salesRs",
    COALESCE((
      SELECT SUM(pc.amount_collected) FROM _rls CROSS JOIN p CROSS JOIN payment_collections pc
      WHERE _rls.ok IS NOT NULL AND p.inc_fin AND pc.tenant_id = $1::uuid AND pc.verification_status <> 'BOUNCED_REVERSED'
        AND (pc.collected_at AT TIME ZONE 'UTC')::date = d::date
    ), 0)::numeric(14,2)::text AS "collectedRs",
    COALESCE((
      SELECT COUNT(*)::int FROM _rls CROSS JOIN sales_invoices si
      WHERE _rls.ok IS NOT NULL AND si.tenant_id = $1::uuid AND si.invoice_date = d::date AND si.epod_status <> 'REJECTED_AT_DOORSTEP'
    ), 0) AS "invoicesCount"
  FROM p CROSS JOIN generate_series(p.r_start::timestamp, p.t_day::timestamp, interval '1 day') AS d
  ORDER BY d ASC
),
channels_cte AS (
  SELECT so.order_channel::text AS key, COUNT(*)::int AS "ordersCount", SUM(so.net_payable_amount)::numeric(14,2)::text AS "amountRs"
  FROM _rls CROSS JOIN p CROSS JOIN sales_orders so
  WHERE _rls.ok IS NOT NULL AND so.tenant_id = $1::uuid AND so.fulfillment_status <> 'CANCELLED_OR_REJECTED'
    AND (so.created_at AT TIME ZONE 'UTC')::date BETWEEN p.r_start AND p.t_day
  GROUP BY so.order_channel
  ORDER BY SUM(so.net_payable_amount) DESC
),
tiers_cte AS (
  SELECT so.applied_buyer_tier::text AS key, COUNT(*)::int AS "ordersCount", SUM(so.net_payable_amount)::numeric(14,2)::text AS "amountRs"
  FROM _rls CROSS JOIN p CROSS JOIN sales_orders so
  WHERE _rls.ok IS NOT NULL AND so.tenant_id = $1::uuid AND so.fulfillment_status <> 'CANCELLED_OR_REJECTED'
    AND (so.created_at AT TIME ZONE 'UTC')::date BETWEEN p.r_start AND p.t_day
  GROUP BY so.applied_buyer_tier
  ORDER BY SUM(so.net_payable_amount) DESC
),
top_skus AS (
  SELECT
    pr.id AS "productId",
    pr.sku_code AS "skuCode",
    pr.product_name AS "productName",
    SUM(sol.ordered_base_qty)::numeric(14,2)::text AS "unitsSold",
    pr.base_uom::text AS "baseUom",
    SUM(sol.ordered_base_qty * sol.effective_net_unit_price_after_scheme)::numeric(14,2)::text AS "revenueRs"
  FROM _rls CROSS JOIN p CROSS JOIN sales_order_lines sol
  INNER JOIN sales_orders so ON so.id = sol.sales_order_id AND so.tenant_id = $1::uuid
  INNER JOIN products pr ON pr.id = sol.product_id AND pr.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL AND sol.tenant_id = $1::uuid AND so.fulfillment_status <> 'CANCELLED_OR_REJECTED'
    AND (so.created_at AT TIME ZONE 'UTC')::date BETWEEN p.r_start AND p.t_day
  GROUP BY pr.id, pr.sku_code, pr.product_name, pr.base_uom
  ORDER BY SUM(sol.ordered_base_qty * sol.effective_net_unit_price_after_scheme) DESC
  LIMIT 5
),
beat_leaders AS (
  SELECT
    rb.id AS "beatId",
    rb.beat_code AS "beatCode",
    rb.beat_name AS "beatName",
    COALESCE(gu.full_name, 'Unassigned') AS "salesmanName",
    COUNT(so.id)::int AS "ordersCount",
    COALESCE(SUM(so.net_payable_amount), 0)::numeric(14,2)::text AS "revenueRs"
  FROM _rls CROSS JOIN p CROSS JOIN route_beats rb
  LEFT JOIN global_users gu ON gu.id = rb.assigned_order_taker_user_id
  LEFT JOIN customers c ON c.assigned_route_beat_id = rb.id AND c.tenant_id = $1::uuid
  LEFT JOIN sales_orders so ON so.customer_id = c.id AND so.tenant_id = $1::uuid
    AND so.fulfillment_status <> 'CANCELLED_OR_REJECTED' AND (so.created_at AT TIME ZONE 'UTC')::date BETWEEN p.r_start AND p.t_day
  WHERE _rls.ok IS NOT NULL AND rb.tenant_id = $1::uuid AND rb.is_active = true
  GROUP BY rb.id, rb.beat_code, rb.beat_name, gu.full_name
  ORDER BY COALESCE(SUM(so.net_payable_amount), 0) DESC
  LIMIT 5
),
approvals_cte AS (
  SELECT mc.id, 'MAKER_CHECKER'::text AS kind, mc.action_type::text AS title, COALESCE(mc.request_reason, COALESCE(gu.full_name, 'Staff') || ' request') AS subtitle,
    CASE WHEN mc.requested_amount_or_rate IS NULL THEN NULL ELSE mc.requested_amount_or_rate::numeric(14,2)::text END AS "amountRs",
    to_jsonb(mc.created_at)#>>'{}' AS "createdAt"
  FROM _rls CROSS JOIN p CROSS JOIN maker_checker_approvals mc
  LEFT JOIN global_users gu ON gu.id = mc.requested_by_user_id
  WHERE _rls.ok IS NOT NULL AND p.inc_appr AND mc.tenant_id = $1::uuid AND mc.status = 'PENDING'
  UNION ALL
  SELECT so.id, 'CREDIT_HOLD'::text AS kind, so.order_number::text AS title, c.shop_or_buyer_name || ' (' || replace(so.credit_gate_status::text, '_', ' ') || ')' AS subtitle,
    so.net_payable_amount::numeric(14,2)::text AS "amountRs", to_jsonb(so.created_at)#>>'{}' AS "createdAt"
  FROM _rls CROSS JOIN p CROSS JOIN sales_orders so
  INNER JOIN customers c ON c.id = so.customer_id AND c.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL AND p.inc_appr AND so.tenant_id = $1::uuid AND so.credit_gate_status::text LIKE 'HELD_%' AND so.fulfillment_status <> 'CANCELLED_OR_REJECTED'
  ORDER BY "createdAt" DESC
  LIMIT 6
),
transit_sheets AS (
  SELECT dl.id, dl.load_sheet_number AS "loadSheetNumber", COALESCE(gu.full_name, 'Driver') AS "driverName",
    dl.vehicle_plate_number AS "vehiclePlateNumber", dl.total_invoices_count AS "totalInvoicesCount", to_jsonb(dl.dispatch_date)#>>'{}' AS "dispatchDate"
  FROM _rls CROSS JOIN p CROSS JOIN dispatch_load_sheets dl
  LEFT JOIN global_users gu ON gu.id = dl.driver_user_id
  WHERE _rls.ok IS NOT NULL AND p.inc_fleet AND dl.tenant_id = $1::uuid AND dl.is_dispatched_from_gate = true AND dl.is_eod_settled = false
  ORDER BY dl.dispatch_date DESC
  LIMIT 4
),
recent_audits AS (
  SELECT al.id, COALESCE(gu.full_name, 'System') AS "actorName", al.module_name AS "moduleName",
    al.action_type AS "actionType", al.entity_table AS "entityTable", to_jsonb(al.created_at)#>>'{}' AS "createdAt"
  FROM _rls CROSS JOIN p CROSS JOIN immutable_audit_logs al
  LEFT JOIN global_users gu ON gu.id = al.actor_user_id
  WHERE _rls.ok IS NOT NULL AND p.inc_audit AND al.tenant_id = $1::uuid
  ORDER BY al.created_at DESC, al.id DESC
  LIMIT 5
)
SELECT jsonb_build_object(
  'curSalesRs', (SELECT net_rs FROM inv_cur),
  'prevSalesRs', (SELECT net_rs FROM inv_prev),
  'curInvCount', (SELECT cnt FROM inv_cur),
  'curDiscountRs', (SELECT disc_rs FROM inv_cur),
  'curCogsRs', (SELECT cogs_rs FROM cogs_cte),
  'fin', (SELECT row_to_json(f) FROM fin_cte f),
  'khata', (SELECT row_to_json(k) FROM khata_sum k),
  'stockValueRs', (SELECT CASE WHEN (SELECT inc_cost FROM p) THEN COALESCE(SUM(GREATEST(free_qty, 0) * landed_unit_cost), 0)::numeric(14,2)::text ELSE NULL END FROM stock_agg WHERE bucket = 'SALEABLE' AND NOT is_expired_blocked),
  'activeSkusCount', COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN products pr WHERE _rls.ok IS NOT NULL AND pr.tenant_id = $1::uuid AND pr.is_active = true), 0),
  'outOfStockCount', COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN products pr WHERE _rls.ok IS NOT NULL AND pr.tenant_id = $1::uuid AND pr.is_active = true AND NOT EXISTS (SELECT 1 FROM stock_agg sa WHERE sa.product_id = pr.id AND sa.bucket = 'SALEABLE' AND sa.free_qty > 0 AND NOT sa.is_expired_blocked)), 0),
  'shortExpiryLotsCount', COALESCE((SELECT COUNT(DISTINCT batch_id)::int FROM stock_agg CROSS JOIN p WHERE bucket = 'SALEABLE' AND NOT is_expired_blocked AND expiry_date IS NOT NULL AND expiry_date <= p.t_day + 90 AND free_qty > 0), 0),
  'expiredBlockedCount', COALESCE((SELECT COUNT(DISTINCT batch_id)::int FROM stock_agg CROSS JOIN p WHERE (is_expired_blocked OR (expiry_date IS NOT NULL AND expiry_date < p.t_day)) AND free_qty > 0), 0),
  'openOrdersCount', COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN sales_orders so WHERE _rls.ok IS NOT NULL AND so.tenant_id = $1::uuid AND so.fulfillment_status IN ('SOFT_LOCKED_PENDING','APPROVED_FOR_PICKING','PRICE_VARIANCE_HOLD')), 0),
  'activeLocksCount', COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN stock_reservations sr WHERE _rls.ok IS NOT NULL AND sr.tenant_id = $1::uuid AND sr.status = 'ACTIVE_LOCK' AND sr.soft_lock_expires_at > NOW()), 0),
  'inTransitCount', COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN dispatch_load_sheets dl WHERE _rls.ok IS NOT NULL AND dl.tenant_id = $1::uuid AND dl.is_dispatched_from_gate = true AND dl.is_eod_settled = false), 0),
  'pendingApprCount', COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN maker_checker_approvals mc WHERE _rls.ok IS NOT NULL AND p.inc_appr AND mc.tenant_id = $1::uuid AND mc.status = 'PENDING'), 0),
  'heldOrdersCount', COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN sales_orders so WHERE _rls.ok IS NOT NULL AND p.inc_appr AND so.tenant_id = $1::uuid AND so.credit_gate_status::text LIKE 'HELD_%' AND so.fulfillment_status <> 'CANCELLED_OR_REJECTED'), 0),
  'orderedQty', COALESCE((SELECT SUM(sol.ordered_base_qty)::text FROM _rls CROSS JOIN p CROSS JOIN sales_order_lines sol INNER JOIN sales_orders so ON so.id = sol.sales_order_id AND so.tenant_id = $1::uuid WHERE _rls.ok IS NOT NULL AND sol.tenant_id = $1::uuid AND so.fulfillment_status <> 'CANCELLED_OR_REJECTED' AND (so.created_at AT TIME ZONE 'UTC')::date BETWEEN p.r_start AND p.t_day), '0'),
  'backorderedQty', COALESCE((SELECT SUM(sol.backordered_base_qty)::text FROM _rls CROSS JOIN p CROSS JOIN sales_order_lines sol INNER JOIN sales_orders so ON so.id = sol.sales_order_id AND so.tenant_id = $1::uuid WHERE _rls.ok IS NOT NULL AND sol.tenant_id = $1::uuid AND so.fulfillment_status <> 'CANCELLED_OR_REJECTED' AND (so.created_at AT TIME ZONE 'UTC')::date BETWEEN p.r_start AND p.t_day), '0'),
  'trend', COALESCE((SELECT jsonb_agg(row_to_json(tr)) FROM trend_series tr), '[]'::jsonb),
  'channels', COALESCE((SELECT jsonb_agg(row_to_json(ch)) FROM channels_cte ch), '[]'::jsonb),
  'buyerTiers', COALESCE((SELECT jsonb_agg(row_to_json(bt)) FROM tiers_cte bt), '[]'::jsonb),
  'overdueParties', COALESCE((SELECT jsonb_agg(row_to_json(op)) FROM overdue_top op), '[]'::jsonb),
  'expiryRadar', COALESCE((SELECT jsonb_agg(row_to_json(ew)) FROM expiry_watch ew), '[]'::jsonb),
  'outOfStockSkus', COALESCE((SELECT jsonb_agg(row_to_json(oos)) FROM oos_skus oos), '[]'::jsonb),
  'pendingApprovals', COALESCE((SELECT jsonb_agg(row_to_json(ap)) FROM approvals_cte ap), '[]'::jsonb),
  'topSkus', COALESCE((SELECT jsonb_agg(row_to_json(ts)) FROM top_skus ts), '[]'::jsonb),
  'beatLeaders', COALESCE((SELECT jsonb_agg(row_to_json(bl)) FROM beat_leaders bl), '[]'::jsonb),
  'transitSheets', COALESCE((SELECT jsonb_agg(row_to_json(ts2)) FROM transit_sheets ts2), '[]'::jsonb),
  'openCustClaimsCnt', COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN customer_claims_rma cc WHERE _rls.ok IS NOT NULL AND cc.tenant_id = $1::uuid AND cc.status NOT IN ('SETTLED','REJECTED_FRAUD_OR_POLICY')), 0),
  'openCustClaimsRs', COALESCE((SELECT SUM(cc.total_claimed_gross_amount) FROM _rls CROSS JOIN customer_claims_rma cc WHERE _rls.ok IS NOT NULL AND cc.tenant_id = $1::uuid AND cc.status NOT IN ('SETTLED','REJECTED_FRAUD_OR_POLICY')), 0)::numeric(14,2)::text,
  'openSuppClaimsCnt', COALESCE((SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN supplier_claim_dossiers sc WHERE _rls.ok IS NOT NULL AND p.inc_cost AND sc.tenant_id = $1::uuid AND sc.status NOT IN ('SETTLED_IN_AP_KHATA','DISALLOWED_WRITTEN_OFF')), 0),
  'openSuppClaimsRs', (SELECT CASE WHEN (SELECT inc_cost FROM p) THEN COALESCE(SUM(sc.total_claimed_amount), 0)::numeric(14,2)::text ELSE NULL END FROM _rls CROSS JOIN supplier_claim_dossiers sc WHERE _rls.ok IS NOT NULL AND sc.tenant_id = $1::uuid AND sc.status NOT IN ('SETTLED_IN_AP_KHATA','DISALLOWED_WRITTEN_OFF')),
  'recentAudits', COALESCE((SELECT jsonb_agg(row_to_json(ra)) FROM recent_audits ra), '[]'::jsonb)
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;
