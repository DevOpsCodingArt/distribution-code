export const SHOP_360_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
p AS (
  SELECT
    ($2->>'userId')::uuid AS uid,
    NULLIF($2->>'customerId', '')::uuid AS cust_id,
    ($2->>'isWalkIn')::boolean AS is_walkin,
    NULLIF($2->>'warehouseId', '')::uuid AS req_wh_id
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
whs AS (
  SELECT w.id, w.warehouse_type, w.warehouse_name
  FROM _rls CROSS JOIN warehouses w
  WHERE _rls.ok IS NOT NULL
    AND w.tenant_id = $1::uuid
    AND w.is_active = true
  ORDER BY w.warehouse_name ASC
),
sel_wh AS (
  SELECT COALESCE(
    (SELECT id FROM van_wh WHERE ($2->>'isVanRole')::boolean),
    (SELECT id FROM whs WHERE id = (SELECT req_wh_id FROM p) LIMIT 1),
    (SELECT id FROM whs WHERE warehouse_type = 'RETAIL_POS_STORE' LIMIT 1),
    (SELECT id FROM whs LIMIT 1)
  ) AS id
),
shop_cte AS (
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
    rb.beat_name AS "beatName",
    c.allow_credit_billing AS "allowCreditBilling",
    c.credit_limit_amount::text AS "creditLimitAmount",
    c.credit_aging_limit_days AS "creditAgingLimitDays",
    c.max_open_unpaid_bills AS "maxOpenUnpaidBills",
    c.current_outstanding_balance::text AS "currentOutstandingBalance",
    c.has_cheque_bounce_lock AS "hasChequeBounceLock"
  FROM _rls CROSS JOIN p CROSS JOIN customers c
  LEFT JOIN route_beats rb ON rb.id = c.assigned_route_beat_id AND rb.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL
    AND NOT p.is_walkin
    AND p.cust_id IS NOT NULL
    AND c.tenant_id = $1::uuid
    AND c.id = p.cust_id
  LIMIT 1
),
prods_cte AS (
  SELECT
    pr.id,
    pr.sku_code AS "skuCode",
    pr.product_name AS "productName",
    pr.category_name AS "categoryName",
    bd.division_name AS "brandName",
    pr.base_uom AS "baseUom",
    pr.image_url AS "imageUrl",
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'uomName', u.uom_name,
        'conversionToBaseQty', u.conversion_to_base_qty::text,
        'barcodeEanUpc', u.barcode_ean_upc
      ))
      FROM _rls CROSS JOIN product_uom_conversions u
      WHERE _rls.ok IS NOT NULL AND u.tenant_id = $1::uuid AND u.product_id = pr.id
    ), '[]'::jsonb) AS uoms,
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'buyerTier', tr.buyer_tier,
        'standardUnitPrice', tr.standard_tier_unit_price::text,
        'minFloorPrice', tr.min_selling_floor_price::text
      ))
      FROM _rls CROSS JOIN price_tier_rules tr
      WHERE _rls.ok IS NOT NULL AND tr.tenant_id = $1::uuid AND tr.product_id = pr.id AND tr.is_active = true
    ), '[]'::jsonb) AS tiers,
    (
      SELECT jsonb_build_object(
        'agreedNetUnitPrice', csr.agreed_net_unit_price::text,
        'minFloorPriceOverride', csr.min_floor_price_override::text
      )
      FROM _rls CROSS JOIN p CROSS JOIN customer_special_rates csr
      WHERE _rls.ok IS NOT NULL
        AND NOT p.is_walkin
        AND p.cust_id IS NOT NULL
        AND csr.tenant_id = $1::uuid
        AND csr.customer_id = p.cust_id
        AND csr.product_id = pr.id
        AND csr.is_active = true
        AND csr.effective_from <= CURRENT_DATE
        AND (csr.effective_to IS NULL OR csr.effective_to >= CURRENT_DATE)
      LIMIT 1
    ) AS "specialRate"
  FROM _rls CROSS JOIN products pr
  LEFT JOIN brand_divisions bd ON bd.id = pr.brand_division_id AND bd.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL
    AND pr.tenant_id = $1::uuid
    AND pr.is_active = true
  ORDER BY pr.product_name ASC
),
stock_cte AS (
  SELECT
    sb.product_id AS "productId",
    sb.stock_bucket AS "stockBucket",
    sb.quantity_in_base_uom::text AS qty,
    ib.expiry_date::text AS "expiryDate",
    ib.printed_mrp_price::text AS "printedMrpPrice",
    ib.batch_retailer_price_override::text AS "batchRetailerPriceOverride",
    ib.is_expired_blocked AS "isExpiredBlocked",
    ib.is_recalled_by_principal AS "isRecalledByPrincipal"
  FROM _rls CROSS JOIN sel_wh sw CROSS JOIN stock_balances sb
  INNER JOIN inventory_batches ib ON ib.id = sb.batch_id AND ib.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL
    AND sw.id IS NOT NULL
    AND sb.tenant_id = $1::uuid
    AND sb.warehouse_id = sw.id
    AND sb.ownership_type = 'DISTRIBUTOR_OWN'
    AND sb.quantity_in_base_uom > 0
  ORDER BY ib.expiry_date ASC NULLS LAST
),
shop_orders_cte AS (
  SELECT
    so.id,
    so.order_number AS "orderNumber",
    so.customer_id AS "customerId",
    so.warehouse_id AS "warehouseId",
    so.order_channel AS "orderChannel",
    so.applied_buyer_tier AS "appliedBuyerTier",
    so.credit_gate_status AS "creditGateStatus",
    so.fulfillment_status AS "fulfillmentStatus",
    so.net_payable_amount::text AS "netPayableAmount",
    to_jsonb(so.created_at)#>>'{}' AS "createdAt"
  FROM _rls CROSS JOIN shop_cte sc CROSS JOIN sales_orders so
  WHERE _rls.ok IS NOT NULL
    AND so.tenant_id = $1::uuid
    AND so.customer_id = sc.id
  ORDER BY so.created_at DESC
  LIMIT 40
),
shop_inv_cte AS (
  SELECT
    si.id,
    si.sales_order_id AS "salesOrderId",
    si.invoice_number AS "invoiceNumber",
    si.invoice_date::text AS "invoiceDate",
    si.net_payable_amount::text AS "netPayableAmount",
    si.cash_paid_amount::text AS "cashPaidAmount",
    si.card_or_qr_paid_amount::text AS "cardOrQrPaidAmount",
    si.credit_note_adjusted_amount::text AS "creditNoteAdjustedAmount",
    si.balance_due_on_khata::text AS "balanceDueOnKhata",
    si.epod_status AS "epodStatus",
    si.delivery_otp_code AS "deliveryOtpCode",
    si.dispatch_load_sheet_id AS "dispatchLoadSheetId"
  FROM _rls CROSS JOIN shop_cte sc CROSS JOIN sales_invoices si
  WHERE _rls.ok IS NOT NULL
    AND si.tenant_id = $1::uuid
    AND si.customer_id = sc.id
  ORDER BY si.created_at DESC
  LIMIT 40
)
SELECT jsonb_build_object(
  'vanWhId', (SELECT id FROM van_wh),
  'selectedWarehouseId', (SELECT id FROM sel_wh),
  'shop', (SELECT row_to_json(s) FROM shop_cte s),
  'products', COALESCE((SELECT jsonb_agg(row_to_json(pr)) FROM prods_cte pr), '[]'::jsonb),
  'stock', COALESCE((SELECT jsonb_agg(row_to_json(st)) FROM stock_cte st), '[]'::jsonb),
  'shopOrders', COALESCE((SELECT jsonb_agg(row_to_json(so)) FROM shop_orders_cte so), '[]'::jsonb),
  'shopInvoices', COALESCE((SELECT jsonb_agg(row_to_json(si)) FROM shop_inv_cte si), '[]'::jsonb)
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;
