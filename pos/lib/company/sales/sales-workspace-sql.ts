export const SALES_WORKSPACE_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
p AS (
  SELECT
    ($2->>'userId')::uuid AS uid,
    ($2->>'todayIso')::date AS today_d,
    ($2->>'incDesk')::boolean AS inc_desk,
    ($2->>'incOrders')::boolean AS inc_orders,
    ($2->>'canDeskBill')::boolean AS can_desk,
    ($2->>'canDispatch')::boolean AS can_dispatch,
    ($2->>'allFleet')::boolean AS all_fleet
),
van_wh AS (
  SELECT w.id
  FROM _rls CROSS JOIN p CROSS JOIN warehouses w
  WHERE _rls.ok IS NOT NULL
    AND w.tenant_id = $1::uuid
    AND w.warehouse_type = 'VAN_VEHICLE'
    AND w.assigned_vehicle_user_id = p.uid
    AND w.is_active = true
  LIMIT 1
),
ten AS (
  SELECT t.workflow_rules_config AS rules
  FROM _rls CROSS JOIN tenants t
  WHERE _rls.ok IS NOT NULL AND t.id = $1::uuid
  LIMIT 1
),
whs AS (
  SELECT
    w.id,
    w.warehouse_code AS "warehouseCode",
    w.warehouse_name AS "warehouseName",
    w.warehouse_type AS "warehouseType",
    w.vehicle_plate_number AS "vehiclePlateNumber",
    w.assigned_vehicle_user_id AS "assignedVehicleUserId",
    gu.full_name AS "assignedDriverName"
  FROM _rls CROSS JOIN warehouses w
  LEFT JOIN global_users gu ON gu.id = w.assigned_vehicle_user_id
  WHERE _rls.ok IS NOT NULL
    AND w.tenant_id = $1::uuid
    AND w.is_active = true
  ORDER BY w.warehouse_name ASC
),
beats_cte AS (
  SELECT
    rb.id,
    rb.beat_code AS "beatCode",
    rb.beat_name AS "beatName",
    rb.assigned_order_taker_user_id AS ot_id,
    rb.assigned_driver_user_id AS drv_id
  FROM _rls CROSS JOIN route_beats rb
  WHERE _rls.ok IS NOT NULL
    AND rb.tenant_id = $1::uuid
    AND rb.is_active = true
  ORDER BY rb.beat_name ASC
),
shift_cte AS (
  SELECT
    ps.id,
    ps.shift_number AS "shiftNumber",
    ps.warehouse_store_id AS "warehouseStoreId",
    COALESCE(w."warehouseName", 'Counter') AS "warehouseName",
    ps.opening_float_cash::text AS "openingFloatCash",
    ps.system_expected_cash::text AS "systemExpectedCash",
    to_jsonb(ps.opened_at)#>>'{}' AS "openedAt"
  FROM _rls CROSS JOIN p CROSS JOIN pos_shift_sessions ps
  LEFT JOIN whs w ON w.id = ps.warehouse_store_id
  WHERE _rls.ok IS NOT NULL
    AND p.can_desk
    AND ps.tenant_id = $1::uuid
    AND ps.cashier_user_id = p.uid
    AND ps.is_closed = false
  ORDER BY ps.opened_at DESC
  LIMIT 1
),
inv_unpaid AS (
  SELECT
    si.customer_id,
    COUNT(*)::int AS open_cnt,
    COUNT(*) FILTER (WHERE (p.today_d - si.invoice_date) > c.credit_aging_limit_days)::int AS overdue_cnt
  FROM _rls CROSS JOIN p CROSS JOIN sales_invoices si
  INNER JOIN customers c ON c.id = si.customer_id AND c.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL
    AND p.inc_desk
    AND si.tenant_id = $1::uuid
    AND si.balance_due_on_khata > 0
  GROUP BY si.customer_id, c.credit_aging_limit_days
),
shops_cte AS (
  SELECT
    c.id,
    c.customer_code AS "customerCode",
    c.shop_or_buyer_name AS "shopOrBuyerName",
    c.owner_contact_name AS "ownerContactName",
    c.phone,
    c.whatsapp_phone AS "whatsappPhone",
    c.address,
    c.channel_type AS "channelType",
    c.shop_photo_url AS "shopPhotoUrl",
    c.last_order_date::text AS "lastOrderDate",
    c.buyer_tier AS "buyerTier",
    c.assigned_route_beat_id AS "beatId",
    b."beatName",
    b.ot_id AS "beatOrderTakerId",
    b.drv_id AS "beatDriverId",
    c.allow_credit_billing AS "allowCreditBilling",
    c.credit_limit_amount::text AS "creditLimitAmount",
    c.credit_aging_limit_days AS "creditAgingLimitDays",
    c.max_open_unpaid_bills AS "maxOpenUnpaidBills",
    c.current_outstanding_balance::text AS "currentOutstandingBalance",
    COALESCE(iu.open_cnt, 0) AS "openUnpaidBillsCount",
    COALESCE(iu.overdue_cnt, 0) AS "overdueBillsCount",
    c.has_cheque_bounce_lock AS "hasChequeBounceLock"
  FROM _rls CROSS JOIN p CROSS JOIN customers c
  LEFT JOIN beats_cte b ON b.id = c.assigned_route_beat_id
  LEFT JOIN inv_unpaid iu ON iu.customer_id = c.id
  WHERE _rls.ok IS NOT NULL
    AND p.inc_desk
    AND c.tenant_id = $1::uuid
    AND c.is_verified_active = true
    AND c.customer_code <> 'WALKIN-COUNTER'
),
drivers_cte AS (
  SELECT gu.id, gu.full_name AS "fullName"
  FROM _rls CROSS JOIN p CROSS JOIN tenant_memberships tm
  INNER JOIN global_users gu ON gu.id = tm.global_user_id
  WHERE _rls.ok IS NOT NULL
    AND p.inc_orders
    AND tm.tenant_id = $1::uuid
    AND tm.is_active = true
    AND tm.role_type IN ('DELIVERY_DRIVER', 'VAN_SALESMAN', 'OWNER_CEO', 'OPERATIONS_MANAGER')
  ORDER BY gu.full_name ASC
),
orders_raw AS (
  SELECT
    so.id,
    so.order_number,
    so.customer_id,
    so.warehouse_id,
    so.order_channel,
    so.applied_buyer_tier,
    so.credit_gate_status,
    so.fulfillment_status,
    so.net_payable_amount,
    so.booked_by_user_id,
    so.created_at
  FROM _rls CROSS JOIN p CROSS JOIN sales_orders so
  WHERE _rls.ok IS NOT NULL
    AND p.inc_orders
    AND so.tenant_id = $1::uuid
  ORDER BY so.created_at DESC
  LIMIT 120
),
orders_cte AS (
  SELECT
    o.id,
    o.order_number AS "orderNumber",
    o.customer_id AS "customerId",
    COALESCE(c.shop_or_buyer_name, 'Walk-In Customer') AS "customerName",
    COALESCE(c.customer_code, 'WALKIN') AS "customerCode",
    o.warehouse_id AS "warehouseId",
    COALESCE(w."warehouseName", 'Warehouse') AS "warehouseName",
    o.order_channel AS "orderChannel",
    o.applied_buyer_tier AS "appliedBuyerTier",
    o.credit_gate_status AS "creditGateStatus",
    o.fulfillment_status AS "fulfillmentStatus",
    o.net_payable_amount::text AS "netPayableAmount",
    CASE WHEN o.booked_by_user_id IS NULL THEN 'Self-Service' ELSE COALESCE(gu.full_name, 'Staff') END AS "bookedByName",
    COALESCE(ln.line_cnt, 0) AS "lineCount",
    COALESCE(rs.res_qty, 0)::numeric(14,4)::text AS "totalReservedBaseQty",
    CASE WHEN rs.earliest IS NULL THEN NULL ELSE to_jsonb(rs.earliest)#>>'{}' END AS "earliestLockExpiresAt",
    CASE WHEN rs.earliest IS NULL THEN false ELSE rs.earliest <= NOW() END AS "isLockExpired",
    to_jsonb(o.created_at)#>>'{}' AS "createdAt",
    COALESCE(ln.summary, '') AS "linesSummary"
  FROM orders_raw o
  LEFT JOIN customers c ON c.id = o.customer_id AND c.tenant_id = $1::uuid
  LEFT JOIN whs w ON w.id = o.warehouse_id
  LEFT JOIN global_users gu ON gu.id = o.booked_by_user_id
  LEFT JOIN LATERAL (
    SELECT
      (SELECT COUNT(*)::int FROM _rls r1 CROSS JOIN sales_order_lines s1 WHERE r1.ok IS NOT NULL AND s1.tenant_id = $1::uuid AND s1.sales_order_id = o.id) AS line_cnt,
      COALESCE(string_agg(sub.lbl, ', '), '') AS summary
    FROM (
      SELECT pr.product_name || ' (' || trim_scale(sol.ordered_qty) || ')' AS lbl
      FROM _rls CROSS JOIN sales_order_lines sol
      INNER JOIN products pr ON pr.id = sol.product_id AND pr.tenant_id = $1::uuid
      WHERE _rls.ok IS NOT NULL AND sol.tenant_id = $1::uuid AND sol.sales_order_id = o.id
      LIMIT 3
    ) sub
  ) ln ON true
  LEFT JOIN LATERAL (
    SELECT
      SUM(sr.reserved_base_qty) AS res_qty,
      MIN(sr.soft_lock_expires_at) AS earliest
    FROM _rls CROSS JOIN stock_reservations sr
    WHERE _rls.ok IS NOT NULL
      AND sr.tenant_id = $1::uuid
      AND sr.sales_order_id = o.id
      AND sr.status = 'ACTIVE_LOCK'
  ) rs ON true
  ORDER BY o.created_at DESC
),
sheets_raw AS (
  SELECT dls.*
  FROM _rls CROSS JOIN p CROSS JOIN dispatch_load_sheets dls
  WHERE _rls.ok IS NOT NULL
    AND p.inc_orders
    AND p.can_dispatch
    AND dls.tenant_id = $1::uuid
    AND (p.all_fleet OR dls.driver_user_id = p.uid)
  ORDER BY dls.created_at DESC
  LIMIT 40
),
sheets_cte AS (
  SELECT
    s.id,
    s.load_sheet_number AS "loadSheetNumber",
    s.warehouse_id AS "warehouseId",
    COALESCE(w."warehouseName", 'Godown') AS "warehouseName",
    s.route_beat_id AS "routeBeatId",
    b."beatName",
    s.driver_user_id AS "driverUserId",
    COALESCE(gu.full_name, 'Driver') AS "driverName",
    s.vehicle_plate_number AS "vehiclePlateNumber",
    s.dispatch_date::text AS "dispatchDate",
    CASE WHEN COALESCE(jsonb_array_length(st.stops_json), 0) > 0 THEN jsonb_array_length(st.stops_json) ELSE s.total_invoices_count END AS "totalInvoicesCount",
    COALESCE(st.cod_sum, 0)::numeric(14,2)::text AS "totalCodDueRs",
    s.is_dispatched_from_gate AS "isDispatchedFromGate",
    s.is_eod_settled AS "isEodSettled",
    COALESCE(st.stops_json, '[]'::jsonb) AS stops
  FROM sheets_raw s
  LEFT JOIN whs w ON w.id = s.warehouse_id
  LEFT JOIN beats_cte b ON b.id = s.route_beat_id
  LEFT JOIN global_users gu ON gu.id = s.driver_user_id
  LEFT JOIN LATERAL (
    SELECT
      COALESCE(SUM(si.balance_due_on_khata), 0) AS cod_sum,
      COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'invoiceId', si.id,
            'salesOrderId', si.sales_order_id,
            'invoiceNumber', si.invoice_number,
            'customerId', si.customer_id,
            'customerName', c.shop_or_buyer_name,
            'customerPhone', c.phone,
            'netPayableAmount', si.net_payable_amount::text,
            'balanceDueOnKhata', si.balance_due_on_khata::text,
            'epodStatus', si.epod_status,
            'deliveredAt', CASE WHEN si.delivered_at IS NULL THEN NULL ELSE to_jsonb(si.delivered_at)#>>'{}' END,
            'items', COALESCE((
              SELECT jsonb_agg(jsonb_build_object(
                'productId', sol.product_id,
                'productName', pr.product_name,
                'baseUom', pr.base_uom,
                'orderedBaseQty', sol.ordered_base_qty::text
              ))
              FROM _rls r2 CROSS JOIN sales_order_lines sol
              INNER JOIN products pr ON pr.id = sol.product_id AND pr.tenant_id = $1::uuid
              WHERE r2.ok IS NOT NULL AND sol.tenant_id = $1::uuid AND sol.sales_order_id = si.sales_order_id
            ), '[]'::jsonb)
          )
        ),
        '[]'::jsonb
      ) AS stops_json
    FROM _rls CROSS JOIN sales_invoices si
    INNER JOIN customers c ON c.id = si.customer_id AND c.tenant_id = $1::uuid
    WHERE _rls.ok IS NOT NULL
      AND si.tenant_id = $1::uuid
      AND si.dispatch_load_sheet_id = s.id
  ) st ON true
  ORDER BY s.created_at DESC
),
kpis_cte AS (
  SELECT jsonb_build_object(
    'todayCounterBillsCount', COALESCE((
      SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN sales_invoices si
      WHERE _rls.ok IS NOT NULL AND si.tenant_id = $1::uuid AND si.invoice_date = p.today_d AND si.epod_status = 'COUNTER_HANDOVER'
    ), 0),
    'todayCounterSalesRs', COALESCE((
      SELECT SUM(si.net_payable_amount)::numeric(14,2)::text FROM _rls CROSS JOIN p CROSS JOIN sales_invoices si
      WHERE _rls.ok IS NOT NULL AND si.tenant_id = $1::uuid AND si.invoice_date = p.today_d AND si.epod_status = 'COUNTER_HANDOVER'
    ), '0.00'),
    'readyToDispatchOrdersCount', COALESCE((
      SELECT COUNT(*)::int FROM _rls CROSS JOIN sales_orders so
      WHERE _rls.ok IS NOT NULL AND so.tenant_id = $1::uuid AND so.fulfillment_status IN ('SOFT_LOCKED_PENDING', 'APPROVED_FOR_PICKING')
    ), 0),
    'activeSoftLockUnits', COALESCE((
      SELECT SUM(sr.reserved_base_qty)::numeric(14,4)::text FROM _rls CROSS JOIN stock_reservations sr
      WHERE _rls.ok IS NOT NULL AND sr.tenant_id = $1::uuid AND sr.status = 'ACTIVE_LOCK' AND sr.soft_lock_expires_at > NOW()
    ), '0.0000'),
    'inTransitLoadSheetsCount', COALESCE((
      SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN dispatch_load_sheets dls
      WHERE _rls.ok IS NOT NULL AND p.can_dispatch AND dls.tenant_id = $1::uuid AND dls.is_dispatched_from_gate = true AND dls.is_eod_settled = false AND (p.all_fleet OR dls.driver_user_id = p.uid)
    ), 0),
    'pendingEpodStopsCount', COALESCE((
      SELECT COUNT(*)::int FROM _rls CROSS JOIN p CROSS JOIN sales_invoices si
      INNER JOIN dispatch_load_sheets dls ON dls.id = si.dispatch_load_sheet_id AND dls.tenant_id = $1::uuid
      WHERE _rls.ok IS NOT NULL AND p.can_dispatch AND si.tenant_id = $1::uuid AND si.epod_status = 'IN_TRANSIT' AND (p.all_fleet OR dls.driver_user_id = p.uid)
    ), 0),
    'pendingEpodCodRs', COALESCE((
      SELECT SUM(si.balance_due_on_khata)::numeric(14,2)::text FROM _rls CROSS JOIN p CROSS JOIN sales_invoices si
      INNER JOIN dispatch_load_sheets dls ON dls.id = si.dispatch_load_sheet_id AND dls.tenant_id = $1::uuid
      WHERE _rls.ok IS NOT NULL AND p.can_dispatch AND si.tenant_id = $1::uuid AND si.epod_status = 'IN_TRANSIT' AND (p.all_fleet OR dls.driver_user_id = p.uid)
    ), '0.00')
  ) AS obj
)
SELECT jsonb_build_object(
  'vanWhId', (SELECT id FROM van_wh),
  'rules', (SELECT rules FROM ten),
  'warehouses', COALESCE((SELECT jsonb_agg(row_to_json(w)) FROM whs w), '[]'::jsonb),
  'beats', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', b.id, 'beatCode', b."beatCode", 'beatName', b."beatName")) FROM beats_cte b), '[]'::jsonb),
  'activeShift', (SELECT row_to_json(s) FROM shift_cte s),
  'kpis', (SELECT obj FROM kpis_cte),
  'shops', COALESCE((SELECT jsonb_agg(row_to_json(sh)) FROM shops_cte sh), '[]'::jsonb),
  'drivers', COALESCE((SELECT jsonb_agg(row_to_json(d)) FROM drivers_cte d), '[]'::jsonb),
  'orders', COALESCE((SELECT jsonb_agg(row_to_json(o)) FROM orders_cte o), '[]'::jsonb),
  'loadSheets', COALESCE((SELECT jsonb_agg(row_to_json(ls)) FROM sheets_cte ls), '[]'::jsonb)
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;
