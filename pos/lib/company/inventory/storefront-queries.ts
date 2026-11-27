import { queryTenantSingleRtt } from "@/db/single-rtt";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { getOrLoadTenantCache } from "@/lib/cache/tenant-cache";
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
import { INVENTORY_SINGLE_RTT_SQL } from "./storefront-sql";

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
  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["inventory-storefront", tab, canManage, canViewCost, canViewFloor, canViewWholesale],
      tags: ["inventory"],
      ttlMs: 30_000,
    },
    async () => {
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
  );
}
