import { queryTenantSingleRtt } from "@/db/single-rtt";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, fromScale4, roundDivHalfUp, toScale4 } from "@/lib/core-engine/money";
import { formatBaseQtyBreakdown } from "@/lib/core-engine/uom-engine";
import { classifyBatchExpiry } from "./expiry-helpers";
import type {
  BuyerTier,
  StockBucket,
  StockOwnershipType,
  StorefrontBatchDto,
  StorefrontPayloadDto,
  StorefrontPriceRuleDto,
  StorefrontProductDto,
  StorefrontUomDto,
  StorefrontWarehouseDto,
  UomLevel,
  WarehouseType,
} from "./inventory-types";
import { assertInventoryView } from "./route-helpers";

export type InventoryTabScope = "CATALOG" | "PICKERS" | "ALL";

interface RawInventoryCtePayload {
  divisions: Array<{ id: string; divisionCode: string; divisionName: string }>;
  warehouses: Array<{
    id: string;
    warehouseCode: string;
    warehouseName: string;
    warehouseType: WarehouseType;
    bins: Array<{ id: string; binCode: string; zoneCode: string }>;
  }>;
  suppliers: Array<{ id: string; supplierCode: string; supplierName: string }>;
  products: Array<{
    id: string;
    skuCode: string;
    productName: string;
    categoryName: string | null;
    brandDivisionId: string | null;
    baseUom: UomLevel;
    imageUrl: string | null;
    trackBatchAndExpiry: boolean;
    minRemainingShelfLifeDaysAtGrn: number;
    trackSerialImei: boolean;
    isActive: boolean;
    latestLandedCost: string | null;
    uoms: Array<{ id: string; uomName: UomLevel; conversionToBaseQty: string; barcodeEanUpc: string | null }>;
    rules: Array<{
      id: string;
      buyerTier: BuyerTier;
      uomName: UomLevel;
      minSlabBaseQty: string;
      standardTierUnitPrice: string;
      minSellingFloorPrice: string;
      isActive: boolean;
    }>;
  }>;
  balances: Array<{
    stockBalanceId: string;
    productId: string;
    warehouseId: string;
    binCode: string | null;
    ownershipType: StockOwnershipType;
    ownerSupplierName: string | null;
    stockBucket: StockBucket;
    quantityInBaseUom: string;
    reservedBaseQty: string;
    batchId: string;
    batchLotNumber: string;
    expiryDate: string | null;
    printedMrpPrice: string;
    batchRetailerPriceOverride: string | null;
    landedUnitCost: string;
    isExpiredBlocked: boolean;
  }>;
}

const BI_ZERO = BigInt(0);

const INVENTORY_SINGLE_RTT_SQL = `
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

export async function getStorefrontInventoryData(
  session: HydratedSessionPayload,
  options: { tab?: InventoryTabScope } = {}
): Promise<StorefrontPayloadDto> {
  assertInventoryView(session);
  const canManage =
    session.permissions.includes("inventory.blind_grn") || session.permissions.includes("rbac.manage_users");
  const canViewCost = session.permissions.includes("pricing.view_cost");
  const canViewFloor = session.permissions.includes("pricing.view_floor");
  const canViewWholesale = session.permissions.includes("pricing.view_wholesale");

  const tab = options.tab ?? "ALL";
  const raw = await queryTenantSingleRtt<RawInventoryCtePayload>(
    session.activeTenantId,
    INVENTORY_SINGLE_RTT_SQL,
    {
      incCatalog: tab === "CATALOG" || tab === "ALL",
      incPickers: tab === "PICKERS" || tab === "ALL",
      canViewCost,
    }
  );

  const divMap = new Map(raw.divisions.map((d) => [d.id, d.divisionName]));
  const whMap = new Map<string, StorefrontWarehouseDto>(raw.warehouses.map((w) => [w.id, w]));
  const prodMetaMap = new Map(raw.products.map((p) => [p.id, p]));

  const uomsByProd = new Map<string, StorefrontUomDto[]>();
  const rulesByProd = new Map<string, StorefrontPriceRuleDto[]>();
  for (const p of raw.products) {
    uomsByProd.set(
      p.id,
      p.uoms.map((u) => ({
        ...u,
        isBaseLocked: toScale4(u.conversionToBaseQty) === toScale4("1"),
      }))
    );
    const visRules = canViewWholesale
      ? p.rules
      : p.rules.filter((r) => r.buyerTier === "END_USER_MRP" || r.buyerTier === "VIP_MEMBER");
    rulesByProd.set(
      p.id,
      visRules.map((r) => ({
        ...r,
        minSellingFloorPrice: canViewFloor ? r.minSellingFloorPrice : null,
      }))
    );
  }

  const batchesByProd = new Map<string, StorefrontBatchDto[]>();
  let totalUnitsScale4 = BI_ZERO;
  let totalValueCents = BI_ZERO;
  let totalShortExpiryLots = 0;

  for (const bal of raw.balances) {
    const qtyScale4 = toScale4(bal.quantityInBaseUom);
    if (qtyScale4 <= BI_ZERO) continue;
    const wh = whMap.get(bal.warehouseId);
    const prod = prodMetaMap.get(bal.productId);
    if (!wh || !prod) continue;

    const reservedScale4 = toScale4(bal.reservedBaseQty);
    const freeScale4 = qtyScale4 > reservedScale4 ? qtyScale4 - reservedScale4 : BI_ZERO;
    const valueCents = roundDivHalfUp(qtyScale4 * toScale4(bal.landedUnitCost), BigInt(1000000));
    const uoms = uomsByProd.get(prod.id) ?? [];
    const exp = classifyBatchExpiry(bal.expiryDate, prod.minRemainingShelfLifeDaysAtGrn, bal.isExpiredBlocked);

    if (bal.stockBucket === "SALEABLE") totalUnitsScale4 += freeScale4;
    totalValueCents += valueCents;
    if (exp.expiryTier === "SHORT") totalShortExpiryLots += 1;

    const list = batchesByProd.get(prod.id) ?? [];
    list.push({
      batchId: bal.batchId,
      stockBalanceId: bal.stockBalanceId,
      productId: prod.id,
      batchLotNumber: bal.batchLotNumber,
      warehouseId: wh.id,
      warehouseName: wh.warehouseName,
      warehouseCode: wh.warehouseCode,
      binCode: bal.binCode,
      expiryDate: bal.expiryDate,
      daysUntilExpiry: exp.daysUntilExpiry,
      expiryTier: exp.expiryTier,
      ownershipType: bal.ownershipType,
      ownerSupplierName: bal.ownerSupplierName,
      stockBucket: bal.stockBucket,
      quantityInBaseUom: bal.quantityInBaseUom,
      freeAvailableBaseQty: fromScale4(freeScale4),
      reservedBaseQty: fromScale4(reservedScale4),
      formattedQty: formatBaseQtyBreakdown(bal.quantityInBaseUom, uoms, prod.baseUom),
      printedMrpPrice: bal.printedMrpPrice,
      clearanceRate: canViewWholesale ? bal.batchRetailerPriceOverride : null,
      landedUnitCost: canViewCost ? bal.landedUnitCost : null,
      stockValueRs: canViewCost ? fromCents(valueCents) : null,
      isExpiredBlocked: bal.isExpiredBlocked,
    });
    batchesByProd.set(prod.id, list);
  }

  let outOfStockSkus = 0;
  const storefrontProducts: StorefrontProductDto[] = raw.products.map((p) => {
    const uoms = uomsByProd.get(p.id) ?? [];
    const rules = (rulesByProd.get(p.id) ?? []).filter((r) => r.isActive);
    const mrpRule = rules.find((r) => r.buyerTier === "END_USER_MRP");
    const wsRule = canViewWholesale ? rules.find((r) => r.buyerTier === "WHOLESALER") : undefined;
    const baseUom = uoms.find((u) => u.isBaseLocked || u.uomName === p.baseUom);
    const batches = (batchesByProd.get(p.id) ?? []).sort((a, b) =>
      a.expiryDate && b.expiryDate && a.expiryDate !== b.expiryDate
        ? a.expiryDate.localeCompare(b.expiryDate)
        : a.expiryDate && !b.expiryDate ? -1 : !a.expiryDate && b.expiryDate ? 1 : a.batchLotNumber.localeCompare(b.batchLotNumber)
    );
    const saleableBatches = batches.filter((b) => b.stockBucket === "SALEABLE");
    const saleableScale4 = saleableBatches.reduce((acc, b) => acc + toScale4(b.freeAvailableBaseQty), BI_ZERO);
    if (p.isActive && saleableScale4 <= BI_ZERO) outOfStockSkus += 1;
    const daysList = saleableBatches.map((b) => b.daysUntilExpiry).filter((d): d is number => d !== null);

    return {
      id: p.id, skuCode: p.skuCode, productName: p.productName, categoryName: p.categoryName,
      brandDivisionId: p.brandDivisionId, brandDivisionName: p.brandDivisionId ? (divMap.get(p.brandDivisionId) ?? null) : null,
      baseUom: p.baseUom, primaryBarcode: baseUom?.barcodeEanUpc ?? null, imageUrl: p.imageUrl,
      trackBatchAndExpiry: p.trackBatchAndExpiry, minShelfLifePolicyDays: p.minRemainingShelfLifeDaysAtGrn,
      trackSerialImei: p.trackSerialImei, isActive: p.isActive,
      retailMrpPrice: mrpRule?.standardTierUnitPrice ?? null,
      wholesalePrice: wsRule?.standardTierUnitPrice ?? null,
      landedCost: canViewCost ? p.latestLandedCost : null,
      clearancePrice: saleableBatches.find((b) => b.expiryTier === "SHORT" && b.clearanceRate)?.clearanceRate ?? null,
      totalSaleableQty: fromScale4(saleableScale4),
      formattedStock: formatBaseQtyBreakdown(fromScale4(saleableScale4), uoms, p.baseUom),
      shortExpiryCount: batches.filter((b) => b.expiryTier === "SHORT").length,
      expiredCount: batches.filter((b) => b.expiryTier === "EXPIRED").length,
      activeBatchCount: batches.length,
      earliestDaysUntilExpiry: daysList.length > 0 ? Math.min(...daysList) : null,
      uoms, priceRules: rules, batches,
    };
  });

  const categories = Array.from(new Set(raw.products.map((p) => p.categoryName).filter((c): c is string => Boolean(c)))).sort();

  return {
    permissions: { canManage, canViewCost, canViewFloor, canViewWholesale },
    kpis: {
      activeSkus: storefrontProducts.filter((p) => p.isActive).length,
      totalUnitsInStock: fromScale4(totalUnitsScale4),
      shortExpiryLots: totalShortExpiryLots,
      outOfStockSkus,
      inventoryValueRs: canViewCost ? fromCents(totalValueCents) : null,
      categoriesCount: categories.length,
    },
    products: storefrontProducts,
    warehouses: raw.warehouses,
    divisions: raw.divisions,
    categories,
    suppliers: raw.suppliers,
  };
}
