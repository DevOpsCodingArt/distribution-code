export const INVENTORY_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
p AS (
  SELECT
    ($2->>'incCatalog')::boolean AS inc_cat,
    ($2->>'incPickers')::boolean AS inc_pick,
    ($2->>'canViewCost')::boolean AS view_cost
),
divs_cte AS (
  SELECT bd.id, bd.division_code AS "divisionCode", bd.division_name AS "divisionName"
  FROM _rls CROSS JOIN p CROSS JOIN brand_divisions bd
  WHERE _rls.ok IS NOT NULL AND p.inc_cat AND bd.tenant_id = $1::uuid AND bd.is_active = true
  ORDER BY bd.division_name ASC
),
whs_cte AS (
  SELECT
    w.id,
    w.warehouse_code AS "warehouseCode",
    w.warehouse_name AS "warehouseName",
    w.warehouse_type AS "warehouseType",
    CASE WHEN p.inc_pick THEN COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', wb.id, 'binCode', wb.bin_code, 'zoneCode', wb.zone_code) ORDER BY wb.picking_sequence_order ASC)
      FROM _rls CROSS JOIN warehouse_bins wb
      WHERE _rls.ok IS NOT NULL AND wb.tenant_id = $1::uuid AND wb.warehouse_id = w.id
    ), '[]'::jsonb) ELSE '[]'::jsonb END AS bins
  FROM _rls CROSS JOIN p CROSS JOIN warehouses w
  WHERE _rls.ok IS NOT NULL AND w.tenant_id = $1::uuid AND w.is_active = true
  ORDER BY w.warehouse_code ASC
),
supps_cte AS (
  SELECT s.id, s.supplier_code AS "supplierCode", s.supplier_name AS "supplierName"
  FROM _rls CROSS JOIN p CROSS JOIN suppliers s
  WHERE _rls.ok IS NOT NULL AND p.inc_pick AND s.tenant_id = $1::uuid
  ORDER BY s.supplier_name ASC
),
prods_cte AS (
  SELECT
    pr.id,
    pr.sku_code AS "skuCode",
    pr.product_name AS "productName",
    pr.category_name AS "categoryName",
    pr.brand_division_id AS "brandDivisionId",
    pr.base_uom AS "baseUom",
    pr.image_url AS "imageUrl",
    pr.track_batch_and_expiry AS "trackBatchAndExpiry",
    pr.min_remaining_shelf_life_days_at_grn AS "minRemainingShelfLifeDaysAtGrn",
    pr.track_serial_imei AS "trackSerialImei",
    pr.is_active AS "isActive",
    CASE WHEN p.view_cost THEN (
      SELECT ib.landed_unit_cost::text
      FROM _rls CROSS JOIN inventory_batches ib
      WHERE _rls.ok IS NOT NULL AND ib.tenant_id = $1::uuid AND ib.product_id = pr.id
      ORDER BY ib.created_at DESC
      LIMIT 1
    ) ELSE NULL END AS "latestLandedCost",
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', u.id,
        'uomName', u.uom_name,
        'conversionToBaseQty', u.conversion_to_base_qty::text,
        'barcodeEanUpc', u.barcode_ean_upc
      ))
      FROM _rls CROSS JOIN product_uom_conversions u
      WHERE _rls.ok IS NOT NULL AND u.tenant_id = $1::uuid AND u.product_id = pr.id
    ), '[]'::jsonb) AS uoms,
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', tr.id,
        'buyerTier', tr.buyer_tier,
        'uomName', tr.uom_name,
        'minSlabBaseQty', tr.min_slab_base_qty::text,
        'standardTierUnitPrice', tr.standard_tier_unit_price::text,
        'minSellingFloorPrice', tr.min_selling_floor_price::text,
        'isActive', tr.is_active
      ) ORDER BY tr.buyer_tier ASC, tr.min_slab_base_qty ASC)
      FROM _rls CROSS JOIN price_tier_rules tr
      WHERE _rls.ok IS NOT NULL AND tr.tenant_id = $1::uuid AND tr.product_id = pr.id
    ), '[]'::jsonb) AS rules
  FROM _rls CROSS JOIN p CROSS JOIN products pr
  WHERE _rls.ok IS NOT NULL AND p.inc_cat AND pr.tenant_id = $1::uuid
  ORDER BY pr.product_name ASC
),
bals_cte AS (
  SELECT
    sb.id AS "stockBalanceId",
    sb.product_id AS "productId",
    sb.warehouse_id AS "warehouseId",
    wb.bin_code AS "binCode",
    sb.ownership_type AS "ownershipType",
    sp.supplier_name AS "ownerSupplierName",
    sb.stock_bucket AS "stockBucket",
    sb.quantity_in_base_uom::text AS "quantityInBaseUom",
    COALESCE((
      SELECT SUM(sr.reserved_base_qty)
      FROM _rls CROSS JOIN stock_reservations sr
      WHERE _rls.ok IS NOT NULL
        AND sr.tenant_id = $1::uuid
        AND sr.stock_balance_id = sb.id
        AND sr.status = 'ACTIVE_LOCK'
        AND sr.soft_lock_expires_at > NOW()
    ), 0)::numeric(14,4)::text AS "reservedBaseQty",
    ib.id AS "batchId",
    ib.batch_lot_number AS "batchLotNumber",
    ib.expiry_date::text AS "expiryDate",
    ib.printed_mrp_price::text AS "printedMrpPrice",
    ib.batch_retailer_price_override::text AS "batchRetailerPriceOverride",
    ib.landed_unit_cost::text AS "landedUnitCost",
    ib.is_expired_blocked AS "isExpiredBlocked"
  FROM _rls CROSS JOIN p CROSS JOIN stock_balances sb
  INNER JOIN inventory_batches ib ON ib.id = sb.batch_id AND ib.tenant_id = $1::uuid
  LEFT JOIN warehouse_bins wb ON wb.id = sb.bin_id AND wb.tenant_id = $1::uuid
  LEFT JOIN suppliers sp ON sp.id = sb.owner_supplier_id AND sp.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL
    AND p.inc_cat
    AND sb.tenant_id = $1::uuid
    AND sb.quantity_in_base_uom > 0
)
SELECT jsonb_build_object(
  'divisions', COALESCE((SELECT jsonb_agg(row_to_json(d)) FROM divs_cte d), '[]'::jsonb),
  'warehouses', COALESCE((SELECT jsonb_agg(row_to_json(w)) FROM whs_cte w), '[]'::jsonb),
  'suppliers', COALESCE((SELECT jsonb_agg(row_to_json(s)) FROM supps_cte s), '[]'::jsonb),
  'products', COALESCE((SELECT jsonb_agg(row_to_json(pr)) FROM prods_cte pr), '[]'::jsonb),
  'balances', COALESCE((SELECT jsonb_agg(row_to_json(b)) FROM bals_cte b), '[]'::jsonb)
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;
