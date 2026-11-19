import { and, asc, eq, gt, sql } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { brandDivisions, globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { products, productUomConversions } from "@/db/schema/03-catalog-uom-pricing";
import {
  inventoryBatches,
  stockBalances,
  stockReservations,
  warehouseBins,
  warehouses,
} from "@/db/schema/04-warehouse-fefo-depot";
import { goodsReceiptNotes, suppliers } from "@/db/schema/05-supplier-procurement-grn";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, fromScale4, roundDivHalfUp, toScale4 } from "@/lib/core-engine/money";
import { formatBaseQtyBreakdown } from "@/lib/core-engine/uom-engine";
import { assertInventoryViewAccess } from "./catalog-queries";
import type {
  BucketSummaryDto,
  InitialStockTabPayload,
  StockBalanceRowDto,
  StockBucket,
  WarehouseBinDto,
} from "./types";

const BI_ZERO = BigInt(0);
const ALL_BUCKETS: readonly StockBucket[] = [
  "SALEABLE",
  "SOFT_LOCKED_RESERVED",
  "FREE_PROMO_POOL",
  "PROMO_QUOTA_HOLD",
  "QUARANTINE_INSPECTION",
  "DAMAGED_SUPPLIER_CLAIM",
  "IN_TRANSIT_GIT",
];

export async function getInitialStockTabData(session: HydratedSessionPayload): Promise<InitialStockTabPayload> {
  assertInventoryViewAccess(session);
  const canViewCost = session.permissions.includes("pricing.view_cost");
  const canViewFloor = session.permissions.includes("pricing.view_floor");
  const canViewWholesale = session.permissions.includes("pricing.view_wholesale");
  const canManageCatalog =
    session.permissions.includes("inventory.blind_grn") ||
    session.permissions.includes("settings.white_label") ||
    session.permissions.includes("rbac.manage_users");
  const canManageDepot =
    session.permissions.includes("depot.consignment") ||
    session.permissions.includes("inventory.blind_grn") ||
    session.permissions.includes("rbac.manage_users");
  const canApproveCycleCount =
    session.permissions.includes("rbac.manage_users") ||
    session.permissions.includes("finance.roznamcha");

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [
      [tenantRow],
      whRows,
      binRows,
      branchRows,
      staffRows,
      divRows,
      prodRows,
      uomRows,
      suppRows,
      batchRows,
      balRows,
      activeLockRows,
      grnPendingRows,
    ] = await Promise.all([
      tx.select({ industryPreset: tenants.industryPreset, rules: tenants.workflowRulesConfig }).from(tenants).where(eq(tenants.id, session.activeTenantId)).limit(1),
      tx.select().from(warehouses).where(eq(warehouses.tenantId, session.activeTenantId)).orderBy(asc(warehouses.warehouseCode)),
      tx.select().from(warehouseBins).where(eq(warehouseBins.tenantId, session.activeTenantId)).orderBy(asc(warehouseBins.pickingSequenceOrder)),
      tx.select({ id: tenantBranches.id, branchName: tenantBranches.branchName }).from(tenantBranches).where(eq(tenantBranches.tenantId, session.activeTenantId)),
      tx
        .select({ id: globalUsers.id, fullName: globalUsers.fullName })
        .from(tenantMemberships)
        .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
        .where(eq(tenantMemberships.tenantId, session.activeTenantId)),
      tx.select({ id: brandDivisions.id, divisionCode: brandDivisions.divisionCode, divisionName: brandDivisions.divisionName }).from(brandDivisions).where(and(eq(brandDivisions.tenantId, session.activeTenantId), eq(brandDivisions.isActive, true))).orderBy(asc(brandDivisions.divisionName)),
      tx.select().from(products).where(eq(products.tenantId, session.activeTenantId)).orderBy(asc(products.productName)),
      tx.select({ productId: productUomConversions.productId, uomName: productUomConversions.uomName, conversionToBaseQty: productUomConversions.conversionToBaseQty }).from(productUomConversions).where(eq(productUomConversions.tenantId, session.activeTenantId)),
      tx.select({ id: suppliers.id, supplierCode: suppliers.supplierCode, supplierName: suppliers.supplierName }).from(suppliers).where(eq(suppliers.tenantId, session.activeTenantId)).orderBy(asc(suppliers.supplierName)),
      tx.select().from(inventoryBatches).where(eq(inventoryBatches.tenantId, session.activeTenantId)),
      tx.select().from(stockBalances).where(eq(stockBalances.tenantId, session.activeTenantId)).limit(500),
      tx.select({ stockBalanceId: stockReservations.stockBalanceId, reservedBaseQty: stockReservations.reservedBaseQty }).from(stockReservations).where(and(eq(stockReservations.tenantId, session.activeTenantId), eq(stockReservations.status, "ACTIVE_LOCK"), gt(stockReservations.softLockExpiresAt, sql`NOW()`))),
      tx.select({ id: goodsReceiptNotes.id, status: goodsReceiptNotes.status }).from(goodsReceiptNotes).where(eq(goodsReceiptNotes.tenantId, session.activeTenantId)),
    ]);

    const branchMap = new Map(branchRows.map((b) => [b.id, b.branchName]));
    const staffMap = new Map(staffRows.map((s) => [s.id, s.fullName]));
    const divMap = new Map(divRows.map((d) => [d.id, d.divisionName]));
    const whMap = new Map(whRows.map((w) => [w.id, w]));
    const binMap = new Map(binRows.map((b) => [b.id, b]));
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const suppMap = new Map(suppRows.map((s) => [s.id, s]));
    const batchMap = new Map(batchRows.map((b) => [b.id, b]));

    const uomsByProd = new Map<string, Array<{ uomName: typeof uomRows[number]["uomName"]; conversionToBaseQty: string }>>();
    for (const u of uomRows) {
      const list = uomsByProd.get(u.productId) ?? [];
      list.push({ uomName: u.uomName, conversionToBaseQty: u.conversionToBaseQty });
      uomsByProd.set(u.productId, list);
    }

    const binsByWh = new Map<string, WarehouseBinDto[]>();
    for (const bin of binRows) {
      const list = binsByWh.get(bin.warehouseId) ?? [];
      list.push(bin);
      binsByWh.set(bin.warehouseId, list);
    }

    const activeReserveByBal = new Map<string, bigint>();
    for (const r of activeLockRows) {
      activeReserveByBal.set(r.stockBalanceId, (activeReserveByBal.get(r.stockBalanceId) ?? BI_ZERO) + toScale4(r.reservedBaseQty));
    }

    const bucketTotals = new Map<StockBucket, { qty: bigint; rows: number; valCents: bigint }>();
    for (const b of ALL_BUCKETS) bucketTotals.set(b, { qty: BI_ZERO, rows: 0, valCents: BI_ZERO });

    let saleableValCents = BI_ZERO;
    let distOwnValCents = BI_ZERO;
    let depotBaseQty = BI_ZERO;
    let quarantineDamagedCount = 0;
    const saleableByProd = new Map<string, bigint>();
    const balancesDto: StockBalanceRowDto[] = [];

    for (const row of balRows) {
      const qtyScale4 = toScale4(row.quantityInBaseUom);
      if (qtyScale4 <= BI_ZERO) continue;
      const wh = whMap.get(row.warehouseId);
      const prod = prodMap.get(row.productId);
      const batch = batchMap.get(row.batchId);
      if (!wh || !prod || !batch) continue;

      const bin = row.binId ? binMap.get(row.binId) : undefined;
      const supp = row.ownerSupplierId ? suppMap.get(row.ownerSupplierId) : undefined;
      const uoms = uomsByProd.get(prod.id) ?? [];
      const reservedScale4 = activeReserveByBal.get(row.id) ?? BI_ZERO;
      const freeScale4 = qtyScale4 > reservedScale4 ? qtyScale4 - reservedScale4 : BI_ZERO;
      const costScale4 = toScale4(batch.landedUnitCost);
      const rowValueCents = roundDivHalfUp(qtyScale4 * costScale4, BigInt(1000000));

      const agg = bucketTotals.get(row.stockBucket)!;
      agg.qty += qtyScale4;
      agg.rows += 1;
      agg.valCents += rowValueCents;

      if (row.stockBucket === "SALEABLE") {
        saleableValCents += rowValueCents;
        saleableByProd.set(prod.id, (saleableByProd.get(prod.id) ?? BI_ZERO) + freeScale4);
      }
      if (row.ownershipType === "DISTRIBUTOR_OWN") distOwnValCents += rowValueCents;
      if (row.ownershipType === "COMPANY_DEPOT_CONSIGNMENT") depotBaseQty += qtyScale4;
      if (row.stockBucket === "QUARANTINE_INSPECTION" || row.stockBucket === "DAMAGED_SUPPLIER_CLAIM") {
        quarantineDamagedCount += 1;
      }

      balancesDto.push({
        id: row.id,
        warehouseId: wh.id,
        warehouseName: wh.warehouseName,
        warehouseCode: wh.warehouseCode,
        binId: row.binId,
        binCode: bin?.binCode ?? null,
        productId: prod.id,
        skuCode: prod.skuCode,
        productName: prod.productName,
        productNameUrdu: prod.productNameUrdu,
        categoryName: prod.categoryName,
        brandDivisionId: prod.brandDivisionId,
        brandDivisionName: prod.brandDivisionId ? (divMap.get(prod.brandDivisionId) ?? null) : null,
        imageUrl: prod.imageUrl,
        isMustSellFocusSku: prod.isMustSellFocusSku,
        batchId: batch.id,
        batchLotNumber: batch.batchLotNumber,
        expiryDate: batch.expiryDate,
        printedMrpPrice: batch.printedMrpPrice,
        isExpiredBlocked: batch.isExpiredBlocked,
        isRecalledByPrincipal: batch.isRecalledByPrincipal,
        ownershipType: row.ownershipType,
        ownerSupplierId: row.ownerSupplierId,
        ownerSupplierName: supp?.supplierName ?? null,
        stockBucket: row.stockBucket,
        quantityInBaseUom: row.quantityInBaseUom,
        activeReservedBaseQty: fromScale4(reservedScale4),
        freeAvailableBaseQty: fromScale4(freeScale4),
        formattedBreakdown: formatBaseQtyBreakdown(row.quantityInBaseUom, uoms, prod.baseUom),
        landedUnitCost: canViewCost ? batch.landedUnitCost : null,
        stockValueRs: canViewCost ? fromCents(rowValueCents) : null,
        updatedAt: row.updatedAt.toISOString(),
      });
    }

    const thirtyDaysLater = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
    const nearExpiryBatchesCount = batchRows.filter((b) => b.expiryDate && b.expiryDate <= thirtyDaysLater).length;
    const activeProds = prodRows.filter((p) => p.isActive);
    const lowStockSkusCount = activeProds.filter((p) => (saleableByProd.get(p.id) ?? BI_ZERO) <= BI_ZERO).length;
    const pendingGrnCount = grnPendingRows.filter((g) => g.status === "BLIND_COUNT_IN_PROGRESS" || g.status === "DISCREPANCY_REVIEW").length;
    const categories = Array.from(new Set(prodRows.map((p) => p.categoryName).filter((c): c is string => Boolean(c)))).sort();

    const bucketSummary: BucketSummaryDto[] = ALL_BUCKETS.map((bucket) => {
      const a = bucketTotals.get(bucket)!;
      return {
        bucket,
        totalBaseQty: fromScale4(a.qty),
        rowCount: a.rows,
        totalValueRs: canViewCost ? fromCents(a.valCents) : null,
      };
    });

    return {
      permissions: { canViewCost, canViewFloor, canViewWholesale, canManageCatalog, canManageDepot, canApproveCycleCount },
      industryPreset: tenantRow?.industryPreset ?? "FMCG_PHARMA",
      strictFefoEnabled: tenantRow?.rules?.strictFefoEnabled ?? true,
      kpis: {
        activeSkusCount: activeProds.length,
        lowStockSkusCount,
        nearExpiryBatchesCount,
        quarantineOrDamagedRowsCount: quarantineDamagedCount,
        pendingGrnCount,
        totalSaleableValueRs: canViewCost ? fromCents(saleableValCents) : null,
        distributorOwnValueRs: canViewCost ? fromCents(distOwnValCents) : null,
        companyDepotBaseQty: fromScale4(depotBaseQty),
      },
      bucketSummary,
      balances: balancesDto,
      warehouses: whRows.map((w) => {
        const wBins = binsByWh.get(w.id) ?? [];
        return {
          ...w,
          branchName: branchMap.get(w.branchId) ?? "Branch",
          assignedDriverName: w.assignedVehicleUserId ? (staffMap.get(w.assignedVehicleUserId) ?? null) : null,
          binCount: wBins.length,
          bins: wBins,
        };
      }),
      divisions: divRows,
      categories,
      productPickers: prodRows.map((p) => ({
        id: p.id,
        skuCode: p.skuCode,
        productName: p.productName,
        productNameUrdu: p.productNameUrdu,
        categoryName: p.categoryName,
        brandDivisionId: p.brandDivisionId,
        baseUom: p.baseUom,
        trackBatchAndExpiry: p.trackBatchAndExpiry,
        trackSerialImei: p.trackSerialImei,
        isMustSellFocusSku: p.isMustSellFocusSku,
        imageUrl: p.imageUrl,
        uoms: uomsByProd.get(p.id) ?? [],
      })),
      suppliersPicker: suppRows,
    };
  });
}
