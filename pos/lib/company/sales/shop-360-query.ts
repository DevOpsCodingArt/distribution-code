import { and, asc, desc, eq, gt } from "drizzle-orm";
import { withTenantRead } from "@/db";
import { brandDivisions } from "@/db/schema/01-tenant-and-network";
import { priceTierRules, products, productUomConversions } from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches, stockBalances, warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { customers, routeBeats, salesInvoices, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, fromScale4, toCents, toScale4 } from "@/lib/core-engine/money";
import { assertSalesWorkspaceAccess, buildSalesPermissions } from "./sales-route-helpers";
import {
  type BuyerTier,
  type SalesCatalogProductDto,
  SalesDomainError,
  type ShopCardDto,
  type ShopWorkspacePayload,
} from "./sales-types";

const BI_ZERO = BigInt(0);

function computeDaysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const ms = new Date(`${dateStr}T00:00:00Z`).getTime() - Date.now();
  return Math.ceil(ms / 86_400_000);
}

function resolveTierPrice(params: {
  tier: BuyerTier;
  mrp: string;
  tierMap: Map<string, { standardUnitPrice: string; minFloorPrice: string }>;
  canViewWholesale: boolean;
  canViewFloor: boolean;
}): { tierUnitPrice: string; floorPrice: string | null } {
  if (params.tier === "END_USER_MRP") {
    return { tierUnitPrice: params.mrp, floorPrice: null };
  }
  const direct = params.tierMap.get(params.tier) ?? params.tierMap.get("BUSINESS_RETAILER");
  const tierUnitPrice = params.canViewWholesale && direct ? direct.standardUnitPrice : params.mrp;
  const floorPrice = params.canViewFloor && direct ? direct.minFloorPrice : null;
  return { tierUnitPrice, floorPrice };
}

export async function getShopWorkspaceData(
  session: HydratedSessionPayload,
  params: { customerId: string | null; isWalkIn: boolean; warehouseId: string | null }
): Promise<ShopWorkspacePayload> {
  assertSalesWorkspaceAccess(session);
  return withTenantRead(session.activeTenantId, async (tx) => {
    const [vanRows, whRows, custRows] = await Promise.all([
      tx
        .select({ id: warehouses.id })
        .from(warehouses)
        .where(
          and(
            eq(warehouses.tenantId, session.activeTenantId),
            eq(warehouses.warehouseType, "VAN_VEHICLE"),
            eq(warehouses.assignedVehicleUserId, session.userId),
            eq(warehouses.isActive, true)
          )
        )
        .limit(1),
      tx
        .select({ id: warehouses.id, warehouseType: warehouses.warehouseType })
        .from(warehouses)
        .where(and(eq(warehouses.tenantId, session.activeTenantId), eq(warehouses.isActive, true)))
        .orderBy(asc(warehouses.warehouseName)),
      !params.isWalkIn && params.customerId
        ? tx
            .select()
            .from(customers)
            .where(and(eq(customers.id, params.customerId), eq(customers.tenantId, session.activeTenantId)))
            .limit(1)
        : Promise.resolve([]),
    ]);

    const perms = buildSalesPermissions(session, vanRows[0]?.id ?? null);
    if (perms.isDriverOnly) throw new SalesDomainError("FORBIDDEN", "Delivery drivers cannot open shop billing desk.", 403);

    const selectedWarehouseId =
      perms.lockedVanWarehouseId ??
      (params.warehouseId && whRows.some((w) => w.id === params.warehouseId) ? params.warehouseId : null) ??
      whRows.find((w) => w.warehouseType === "RETAIL_POS_STORE")?.id ??
      whRows[0]?.id ??
      "";

    let shop: ShopCardDto | null = null;
    let activeTier: BuyerTier = "END_USER_MRP";

    if (!params.isWalkIn) {
      if (!params.customerId) throw new SalesDomainError("VALIDATION_ERROR", "Select a shop or Walk-In Cash Desk.", 400);
      const c = custRows[0];
      if (!c) throw new SalesDomainError("NOT_FOUND", "Shop not found.", 404);
      activeTier = c.buyerTier;
      const [beat] = c.assignedRouteBeatId
        ? await tx.select({ beatName: routeBeats.beatName }).from(routeBeats).where(and(eq(routeBeats.id, c.assignedRouteBeatId), eq(routeBeats.tenantId, session.activeTenantId))).limit(1)
        : [];
      const lim = toCents(c.creditLimitAmount);
      const bal = toCents(c.currentOutstandingBalance);
      shop = {
        id: c.id,
        customerCode: c.customerCode,
        shopOrBuyerName: c.shopOrBuyerName,
        ownerContactName: c.ownerContactName,
        phone: c.phone,
        whatsappPhone: c.whatsappPhone,
        address: c.address,
        channelType: c.channelType,
        shopPhotoUrl: c.shopPhotoUrl,
        lastOrderDate: c.lastOrderDate,
        buyerTier: c.buyerTier,
        beatId: c.assignedRouteBeatId,
        beatName: beat?.beatName ?? null,
        allowCreditBilling: c.allowCreditBilling,
        creditLimitAmount: c.creditLimitAmount,
        creditAgingLimitDays: c.creditAgingLimitDays,
        maxOpenUnpaidBills: c.maxOpenUnpaidBills,
        currentOutstandingBalance: c.currentOutstandingBalance,
        availableCreditRs: fromCents(lim > bal ? lim - bal : BI_ZERO),
        openUnpaidBillsCount: 0,
        overdueBillsCount: 0,
        hasChequeBounceLock: c.hasChequeBounceLock,
        isAssignedToMe: false,
      };
    }

    const [prodRows, uomRows, tierRows, divRows, stockRows, shopOrderRows, shopInvRows] = await Promise.all([
      tx.select().from(products).where(and(eq(products.tenantId, session.activeTenantId), eq(products.isActive, true))).orderBy(asc(products.productName)),
      tx.select().from(productUomConversions).where(eq(productUomConversions.tenantId, session.activeTenantId)),
      tx.select().from(priceTierRules).where(and(eq(priceTierRules.tenantId, session.activeTenantId), eq(priceTierRules.isActive, true))),
      tx.select({ id: brandDivisions.id, divisionName: brandDivisions.divisionName }).from(brandDivisions).where(eq(brandDivisions.tenantId, session.activeTenantId)),
      selectedWarehouseId
        ? tx
            .select({
              productId: stockBalances.productId,
              stockBucket: stockBalances.stockBucket,
              qty: stockBalances.quantityInBaseUom,
              expiryDate: inventoryBatches.expiryDate,
              printedMrpPrice: inventoryBatches.printedMrpPrice,
              batchRetailerPriceOverride: inventoryBatches.batchRetailerPriceOverride,
              isExpiredBlocked: inventoryBatches.isExpiredBlocked,
              isRecalledByPrincipal: inventoryBatches.isRecalledByPrincipal,
            })
            .from(stockBalances)
            .innerJoin(inventoryBatches, eq(stockBalances.batchId, inventoryBatches.id))
            .where(
              and(
                eq(stockBalances.tenantId, session.activeTenantId),
                eq(stockBalances.warehouseId, selectedWarehouseId),
                eq(stockBalances.ownershipType, "DISTRIBUTOR_OWN"),
                gt(stockBalances.quantityInBaseUom, "0.0000")
              )
            )
            .orderBy(asc(inventoryBatches.expiryDate))
        : Promise.resolve([]),
      shop
        ? tx.select().from(salesOrders).where(and(eq(salesOrders.tenantId, session.activeTenantId), eq(salesOrders.customerId, shop.id))).orderBy(desc(salesOrders.createdAt)).limit(40)
        : Promise.resolve([]),
      shop
        ? tx.select().from(salesInvoices).where(and(eq(salesInvoices.tenantId, session.activeTenantId), eq(salesInvoices.customerId, shop.id))).orderBy(desc(salesInvoices.createdAt)).limit(40)
        : Promise.resolve([]),
    ]);

    if (shop) {
      let openCount = 0;
      let overdueCount = 0;
      for (const inv of shopInvRows) {
        if (toCents(inv.balanceDueOnKhata) > BI_ZERO) {
          openCount += 1;
          const age = Math.floor((Date.now() - new Date(`${inv.invoiceDate}T00:00:00Z`).getTime()) / 86_400_000);
          if (age > shop.creditAgingLimitDays) overdueCount += 1;
        }
      }
      shop.openUnpaidBillsCount = openCount;
      shop.overdueBillsCount = overdueCount;
    }

    const divMap = new Map(divRows.map((d) => [d.id, d.divisionName]));
    const uomsByProd = new Map<string, SalesCatalogProductDto["uoms"]>();
    for (const u of uomRows) {
      const list = uomsByProd.get(u.productId) ?? [];
      list.push({ uomName: u.uomName, conversionToBaseQty: u.conversionToBaseQty, barcodeEanUpc: u.barcodeEanUpc });
      uomsByProd.set(u.productId, list);
    }

    const tiersByProd = new Map<string, Map<string, { standardUnitPrice: string; minFloorPrice: string }>>();
    for (const t of tierRows) {
      const m = tiersByProd.get(t.productId) ?? new Map();
      m.set(t.buyerTier, { standardUnitPrice: t.standardTierUnitPrice, minFloorPrice: t.minSellingFloorPrice });
      tiersByProd.set(t.productId, m);
    }

    const stockAgg = new Map<string, { ready: bigint; locked: bigint; transit: bigint; mrp: string | null; clearance: string | null; shortDays: number | null }>();
    for (const s of stockRows) {
      const cur = stockAgg.get(s.productId) ?? { ready: BI_ZERO, locked: BI_ZERO, transit: BI_ZERO, mrp: null, clearance: null, shortDays: null };
      const q = toScale4(s.qty);
      if (s.stockBucket === "SALEABLE" && !s.isExpiredBlocked && !s.isRecalledByPrincipal) {
        cur.ready += q;
        if (!cur.mrp && q > BI_ZERO) cur.mrp = s.printedMrpPrice;
        if (q > BI_ZERO && s.batchRetailerPriceOverride && !cur.clearance) cur.clearance = s.batchRetailerPriceOverride;
        const d = computeDaysUntil(s.expiryDate);
        if (q > BI_ZERO && d !== null && d >= 0 && d <= 90 && (cur.shortDays === null || d < cur.shortDays)) {
          cur.shortDays = d;
        }
      } else if (s.stockBucket === "SOFT_LOCKED_RESERVED") {
        cur.locked += q;
      } else if (s.stockBucket === "IN_TRANSIT_GIT") {
        cur.transit += q;
      }
      stockAgg.set(s.productId, cur);
    }

    const catalogProducts: SalesCatalogProductDto[] = prodRows.map((p) => {
      const tMap = tiersByProd.get(p.id) ?? new Map();
      const agg = stockAgg.get(p.id);
      const mrp = tMap.get("END_USER_MRP")?.standardUnitPrice ?? agg?.mrp ?? "0.00";
      const resolved = resolveTierPrice({
        tier: activeTier,
        mrp,
        tierMap: tMap,
        canViewWholesale: !params.isWalkIn && perms.canViewWholesale,
        canViewFloor: !params.isWalkIn && perms.canViewFloor,
      });
      const baseUoms = uomsByProd.get(p.id) ?? [];
      const primaryBarcode = baseUoms.find((u) => u.barcodeEanUpc)?.barcodeEanUpc ?? null;
      const hasBase = baseUoms.some((u) => u.uomName === p.baseUom);
      const uoms = hasBase
        ? baseUoms
        : [{ uomName: p.baseUom, conversionToBaseQty: "1.0000", barcodeEanUpc: primaryBarcode }, ...baseUoms];
      const clearancePrice = agg?.clearance && toCents(agg.clearance) > BI_ZERO ? agg.clearance : null;
      return {
        id: p.id,
        skuCode: p.skuCode,
        productName: p.productName,
        categoryName: p.categoryName,
        brandName: p.brandDivisionId ? (divMap.get(p.brandDivisionId) ?? null) : null,
        primaryBarcode,
        imageUrl: p.imageUrl,
        baseUom: p.baseUom,
        uoms,
        mrpPrice: mrp,
        tierUnitPrice: clearancePrice && toCents(clearancePrice) < toCents(resolved.tierUnitPrice) ? clearancePrice : resolved.tierUnitPrice,
        floorPrice: resolved.floorPrice,
        clearancePrice,
        shortExpiryDaysLeft: agg?.shortDays ?? null,
        readyBaseQty: fromScale4(agg?.ready ?? BI_ZERO),
        lockedBaseQty: fromScale4(agg?.locked ?? BI_ZERO),
        inTransitBaseQty: fromScale4(agg?.transit ?? BI_ZERO),
      };
    });

    return {
      isWalkIn: params.isWalkIn,
      shop,
      selectedWarehouseId,
      products: catalogProducts,
      shopOrders: shopOrderRows.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerId: o.customerId,
        customerName: shop?.shopOrBuyerName ?? "Shop",
        customerCode: shop?.customerCode ?? "",
        warehouseId: o.warehouseId,
        warehouseName: "",
        orderChannel: o.orderChannel,
        appliedBuyerTier: o.appliedBuyerTier,
        creditGateStatus: o.creditGateStatus,
        fulfillmentStatus: o.fulfillmentStatus,
        netPayableAmount: o.netPayableAmount,
        bookedByName: "",
        lineCount: 0,
        totalReservedBaseQty: "0.0000",
        earliestLockExpiresAt: null,
        isLockExpired: false,
        createdAt: o.createdAt.toISOString(),
        linesSummary: "",
      })),
      shopInvoices: shopInvRows.map((i) => ({
        id: i.id,
        salesOrderId: i.salesOrderId,
        invoiceNumber: i.invoiceNumber,
        invoiceDate: i.invoiceDate,
        netPayableAmount: i.netPayableAmount,
        cashPaidAmount: i.cashPaidAmount,
        cardOrQrPaidAmount: i.cardOrQrPaidAmount,
        balanceDueOnKhata: i.balanceDueOnKhata,
        epodStatus: i.epodStatus,
        dispatchLoadSheetId: i.dispatchLoadSheetId,
      })),
    };
  });
}
