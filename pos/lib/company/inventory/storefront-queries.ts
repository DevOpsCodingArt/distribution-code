import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { withTenantRead } from "@/db";
import { brandDivisions } from "@/db/schema/01-tenant-and-network";
import { priceTierRules, products, productUomConversions } from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches, stockBalances, stockReservations, warehouseBins, warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { suppliers } from "@/db/schema/05-supplier-procurement-grn";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, fromScale4, roundDivHalfUp, toScale4 } from "@/lib/core-engine/money";
import { formatBaseQtyBreakdown } from "@/lib/core-engine/uom-engine";
import { classifyBatchExpiry } from "./expiry-helpers";
import type {
  StorefrontBatchDto,
  StorefrontPayloadDto,
  StorefrontPriceRuleDto,
  StorefrontProductDto,
  StorefrontUomDto,
} from "./inventory-types";
import { assertInventoryView } from "./route-helpers";

const BI_ZERO = BigInt(0);

export async function getStorefrontInventoryData(session: HydratedSessionPayload): Promise<StorefrontPayloadDto> {
  assertInventoryView(session);
  const canManage =
    session.permissions.includes("inventory.blind_grn") || session.permissions.includes("rbac.manage_users");
  const canViewCost = session.permissions.includes("pricing.view_cost");
  const canViewFloor = session.permissions.includes("pricing.view_floor");
  const canViewWholesale = session.permissions.includes("pricing.view_wholesale");

  return withTenantRead(session.activeTenantId, async (rx) => {
    const [prodRows, divRows, uomRows, tierRows, whRows, binRows, suppRows, balRows, lockRows, latestCosts] =
      await Promise.all([
        rx.select().from(products).where(eq(products.tenantId, session.activeTenantId)).orderBy(asc(products.productName)),
        rx.select().from(brandDivisions).where(and(eq(brandDivisions.tenantId, session.activeTenantId), eq(brandDivisions.isActive, true))).orderBy(asc(brandDivisions.divisionName)),
        rx.select().from(productUomConversions).where(eq(productUomConversions.tenantId, session.activeTenantId)),
        rx.select().from(priceTierRules).where(eq(priceTierRules.tenantId, session.activeTenantId)).orderBy(asc(priceTierRules.buyerTier), asc(priceTierRules.minSlabBaseQty)),
        rx.select().from(warehouses).where(and(eq(warehouses.tenantId, session.activeTenantId), eq(warehouses.isActive, true))).orderBy(asc(warehouses.warehouseCode)),
        rx.select().from(warehouseBins).where(eq(warehouseBins.tenantId, session.activeTenantId)).orderBy(asc(warehouseBins.pickingSequenceOrder)),
        rx.select({ id: suppliers.id, supplierCode: suppliers.supplierCode, supplierName: suppliers.supplierName }).from(suppliers).where(eq(suppliers.tenantId, session.activeTenantId)).orderBy(asc(suppliers.supplierName)),
        rx
          .select()
          .from(stockBalances)
          .where(and(eq(stockBalances.tenantId, session.activeTenantId), gt(stockBalances.quantityInBaseUom, "0.0000"))),
        rx
          .select({ stockBalanceId: stockReservations.stockBalanceId, reservedBaseQty: stockReservations.reservedBaseQty })
          .from(stockReservations)
          .where(
            and(
              eq(stockReservations.tenantId, session.activeTenantId),
              eq(stockReservations.status, "ACTIVE_LOCK"),
              gt(stockReservations.softLockExpiresAt, sql`NOW()`)
            )
          ),
        canViewCost
          ? rx
              .selectDistinctOn([inventoryBatches.productId], {
                productId: inventoryBatches.productId,
                landedUnitCost: inventoryBatches.landedUnitCost,
              })
              .from(inventoryBatches)
              .where(eq(inventoryBatches.tenantId, session.activeTenantId))
              .orderBy(inventoryBatches.productId, desc(inventoryBatches.createdAt))
          : Promise.resolve([]),
      ]);

    const activeBatchIds = [...new Set(balRows.map((b) => b.batchId))];
    const batchRows = activeBatchIds.length
      ? await rx
          .select()
          .from(inventoryBatches)
          .where(and(eq(inventoryBatches.tenantId, session.activeTenantId), inArray(inventoryBatches.id, activeBatchIds)))
      : [];

    const divMap = new Map(divRows.map((d) => [d.id, d.divisionName]));
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const whMap = new Map(whRows.map((w) => [w.id, w]));
    const binMap = new Map(binRows.map((b) => [b.id, b]));
    const suppMap = new Map(suppRows.map((s) => [s.id, s]));
    const batchMap = new Map(batchRows.map((b) => [b.id, b]));
    const latestCostByProd = new Map(latestCosts.map((c) => [c.productId, c.landedUnitCost]));

    const binsByWh = new Map<string, Array<{ id: string; binCode: string; zoneCode: string }>>();
    for (const bin of binRows) {
      const list = binsByWh.get(bin.warehouseId) ?? [];
      list.push({ id: bin.id, binCode: bin.binCode, zoneCode: bin.zoneCode });
      binsByWh.set(bin.warehouseId, list);
    }

    const uomsByProd = new Map<string, StorefrontUomDto[]>();
    for (const u of uomRows) {
      const list = uomsByProd.get(u.productId) ?? [];
      list.push({
        id: u.id,
        uomName: u.uomName,
        conversionToBaseQty: u.conversionToBaseQty,
        barcodeEanUpc: u.barcodeEanUpc,
        isBaseLocked: toScale4(u.conversionToBaseQty) === toScale4("1"),
      });
      uomsByProd.set(u.productId, list);
    }

    const visibleTiers = canViewWholesale
      ? tierRows
      : tierRows.filter((r) => r.buyerTier === "END_USER_MRP" || r.buyerTier === "VIP_MEMBER");
    const rulesByProd = new Map<string, StorefrontPriceRuleDto[]>();
    for (const r of visibleTiers) {
      const list = rulesByProd.get(r.productId) ?? [];
      list.push({
        id: r.id,
        buyerTier: r.buyerTier,
        uomName: r.uomName,
        minSlabBaseQty: r.minSlabBaseQty,
        standardTierUnitPrice: r.standardTierUnitPrice,
        minSellingFloorPrice: canViewFloor ? r.minSellingFloorPrice : null,
        isActive: r.isActive,
      });
      rulesByProd.set(r.productId, list);
    }

    const reservedByBal = new Map<string, bigint>();
    for (const r of lockRows) {
      reservedByBal.set(r.stockBalanceId, (reservedByBal.get(r.stockBalanceId) ?? BI_ZERO) + toScale4(r.reservedBaseQty));
    }

    const batchesByProd = new Map<string, StorefrontBatchDto[]>();
    let totalUnitsScale4 = BI_ZERO;
    let totalValueCents = BI_ZERO;
    let totalShortExpiryLots = 0;

    for (const bal of balRows) {
      const qtyScale4 = toScale4(bal.quantityInBaseUom);
      if (qtyScale4 <= BI_ZERO) continue;
      const wh = whMap.get(bal.warehouseId);
      const prod = prodMap.get(bal.productId);
      const batch = batchMap.get(bal.batchId);
      if (!wh || !prod || !batch) continue;

      const reservedScale4 = reservedByBal.get(bal.id) ?? BI_ZERO;
      const freeScale4 = qtyScale4 > reservedScale4 ? qtyScale4 - reservedScale4 : BI_ZERO;
      const costScale4 = toScale4(batch.landedUnitCost);
      const valueCents = roundDivHalfUp(qtyScale4 * costScale4, BigInt(1000000));
      const uoms = uomsByProd.get(prod.id) ?? [];
      const exp = classifyBatchExpiry(batch.expiryDate, prod.minRemainingShelfLifeDaysAtGrn, batch.isExpiredBlocked);

      if (bal.stockBucket === "SALEABLE") totalUnitsScale4 += freeScale4;
      totalValueCents += valueCents;
      if (exp.expiryTier === "SHORT") totalShortExpiryLots += 1;

      const list = batchesByProd.get(prod.id) ?? [];
      list.push({
        batchId: batch.id,
        stockBalanceId: bal.id,
        productId: prod.id,
        batchLotNumber: batch.batchLotNumber,
        warehouseId: wh.id,
        warehouseName: wh.warehouseName,
        warehouseCode: wh.warehouseCode,
        binCode: bal.binId ? (binMap.get(bal.binId)?.binCode ?? null) : null,
        expiryDate: batch.expiryDate,
        daysUntilExpiry: exp.daysUntilExpiry,
        expiryTier: exp.expiryTier,
        ownershipType: bal.ownershipType,
        ownerSupplierName: bal.ownerSupplierId ? (suppMap.get(bal.ownerSupplierId)?.supplierName ?? null) : null,
        stockBucket: bal.stockBucket,
        quantityInBaseUom: bal.quantityInBaseUom,
        freeAvailableBaseQty: fromScale4(freeScale4),
        reservedBaseQty: fromScale4(reservedScale4),
        formattedQty: formatBaseQtyBreakdown(bal.quantityInBaseUom, uoms, prod.baseUom),
        printedMrpPrice: batch.printedMrpPrice,
        clearanceRate: canViewWholesale ? batch.batchRetailerPriceOverride : null,
        landedUnitCost: canViewCost ? batch.landedUnitCost : null,
        stockValueRs: canViewCost ? fromCents(valueCents) : null,
        isExpiredBlocked: batch.isExpiredBlocked,
      });
      batchesByProd.set(prod.id, list);
    }

    let outOfStockSkus = 0;
    const storefrontProducts: StorefrontProductDto[] = prodRows.map((p) => {
      const uoms = uomsByProd.get(p.id) ?? [];
      const rules = (rulesByProd.get(p.id) ?? []).filter((r) => r.isActive);
      const mrpRule = rules.find((r) => r.buyerTier === "END_USER_MRP");
      const wsRule = canViewWholesale ? rules.find((r) => r.buyerTier === "WHOLESALER") : undefined;
      const baseUom = uoms.find((u) => u.isBaseLocked || u.uomName === p.baseUom);

      const batches = (batchesByProd.get(p.id) ?? []).sort((a, b) => {
        if (a.expiryDate && b.expiryDate && a.expiryDate !== b.expiryDate) return a.expiryDate.localeCompare(b.expiryDate);
        if (a.expiryDate && !b.expiryDate) return -1;
        if (!a.expiryDate && b.expiryDate) return 1;
        return a.batchLotNumber.localeCompare(b.batchLotNumber);
      });

      const saleableBatches = batches.filter((b) => b.stockBucket === "SALEABLE");
      const saleableScale4 = saleableBatches.reduce((acc, b) => acc + toScale4(b.freeAvailableBaseQty), BI_ZERO);
      if (p.isActive && saleableScale4 <= BI_ZERO) outOfStockSkus += 1;

      const shortExpiryCount = batches.filter((b) => b.expiryTier === "SHORT").length;
      const expiredCount = batches.filter((b) => b.expiryTier === "EXPIRED").length;
      const clearanceBatch = saleableBatches.find((b) => b.expiryTier === "SHORT" && b.clearanceRate);
      const daysList = saleableBatches.map((b) => b.daysUntilExpiry).filter((d): d is number => d !== null);

      return {
        id: p.id,
        skuCode: p.skuCode,
        productName: p.productName,
        categoryName: p.categoryName,
        brandDivisionId: p.brandDivisionId,
        brandDivisionName: p.brandDivisionId ? (divMap.get(p.brandDivisionId) ?? null) : null,
        baseUom: p.baseUom,
        primaryBarcode: baseUom?.barcodeEanUpc ?? null,
        imageUrl: p.imageUrl,
        trackBatchAndExpiry: p.trackBatchAndExpiry,
        minShelfLifePolicyDays: p.minRemainingShelfLifeDaysAtGrn,
        trackSerialImei: p.trackSerialImei,
        isActive: p.isActive,
        retailMrpPrice: mrpRule?.standardTierUnitPrice ?? null,
        wholesalePrice: wsRule?.standardTierUnitPrice ?? null,
        landedCost: canViewCost ? (latestCostByProd.get(p.id) ?? null) : null,
        clearancePrice: clearanceBatch?.clearanceRate ?? null,
        totalSaleableQty: fromScale4(saleableScale4),
        formattedStock: formatBaseQtyBreakdown(fromScale4(saleableScale4), uoms, p.baseUom),
        shortExpiryCount,
        expiredCount,
        activeBatchCount: batches.length,
        earliestDaysUntilExpiry: daysList.length > 0 ? Math.min(...daysList) : null,
        uoms,
        priceRules: rules,
        batches,
      };
    });

    const categories = Array.from(new Set(prodRows.map((p) => p.categoryName).filter((c): c is string => Boolean(c)))).sort();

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
      warehouses: whRows.map((w) => ({
        id: w.id,
        warehouseCode: w.warehouseCode,
        warehouseName: w.warehouseName,
        warehouseType: w.warehouseType,
        bins: binsByWh.get(w.id) ?? [],
      })),
      divisions: divRows.map((d) => ({ id: d.id, divisionCode: d.divisionCode, divisionName: d.divisionName })),
      categories,
      suppliers: suppRows,
    };
  });
}
