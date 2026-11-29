import { queryTenantSingleRtt } from "@/db/single-rtt";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, fromScale4, toCents, toScale4 } from "@/lib/core-engine/money";
import { resolveProductSellPricing, type SaleableBatchPricingInput, type SpecialCustomerRateInput } from "./pricing-resolver";
import { assertSalesWorkspaceAccess, buildSalesPermissions } from "./sales-route-helpers";
import {
  type BuyerTier,
  type SalesCatalogProductDto,
  SalesDomainError,
  type SalesOrderRowDto,
  type SalesProductUomDto,
  type ShopCardDto,
  type ShopInvoiceRowDto,
  type ShopWorkspacePayload,
  type UomLevel,
} from "./sales-types";
import { SHOP_360_SINGLE_RTT_SQL } from "./shop-360-sql";

const BI_ZERO = BigInt(0);

interface RawShop360Payload {
  vanWhId: string | null;
  selectedWarehouseId: string | null;
  shop: {
    id: string;
    customerCode: string;
    shopOrBuyerName: string;
    ownerContactName: string | null;
    phone: string;
    whatsappPhone: string | null;
    address: string | null;
    channelType: string;
    shopPhotoUrl: string | null;
    lastOrderDate: string | null;
    buyerTier: BuyerTier;
    beatId: string | null;
    beatName: string | null;
    allowCreditBilling: boolean;
    creditLimitAmount: string;
    creditAgingLimitDays: number;
    maxOpenUnpaidBills: number;
    currentOutstandingBalance: string;
    hasChequeBounceLock: boolean;
  } | null;
  products: Array<{
    id: string;
    skuCode: string;
    productName: string;
    categoryName: string | null;
    brandName: string | null;
    baseUom: UomLevel;
    imageUrl: string | null;
    uoms: SalesProductUomDto[];
    tiers: Array<{ buyerTier: BuyerTier; standardUnitPrice: string; minFloorPrice: string }>;
    specialRate: SpecialCustomerRateInput | null;
  }>;
  stock: Array<{
    productId: string;
    stockBucket: string;
    qty: string;
    expiryDate: string | null;
    printedMrpPrice: string;
    batchRetailerPriceOverride: string | null;
    isExpiredBlocked: boolean;
    isRecalledByPrincipal: boolean;
  }>;
  shopOrders: Array<{
    id: string;
    orderNumber: string;
    customerId: string;
    warehouseId: string;
    orderChannel: SalesOrderRowDto["orderChannel"];
    appliedBuyerTier: BuyerTier;
    creditGateStatus: SalesOrderRowDto["creditGateStatus"];
    fulfillmentStatus: SalesOrderRowDto["fulfillmentStatus"];
    netPayableAmount: string;
    createdAt: string;
  }>;
  shopInvoices: ShopInvoiceRowDto[];
}

function computeDaysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const ms = new Date(`${dateStr}T00:00:00Z`).getTime() - Date.now();
  return Math.ceil(ms / 86_400_000);
}

export async function getShopWorkspaceData(
  session: HydratedSessionPayload,
  params: { customerId: string | null; isWalkIn: boolean; warehouseId: string | null }
): Promise<ShopWorkspacePayload> {
  const basePerms = assertSalesWorkspaceAccess(session);
  if (basePerms.isDriverOnly) {
    throw new SalesDomainError("FORBIDDEN", "Delivery drivers cannot open shop billing desk.", 403);
  }
  if (!params.isWalkIn && !params.customerId) {
    throw new SalesDomainError("VALIDATION_ERROR", "Select a shop or Walk-In Cash Desk.", 400);
  }

  const raw = await queryTenantSingleRtt<RawShop360Payload>(
    session.activeTenantId,
    SHOP_360_SINGLE_RTT_SQL,
    {
      userId: session.userId,
      customerId: params.customerId ?? "",
      isWalkIn: params.isWalkIn,
      warehouseId: params.warehouseId ?? "",
      isVanRole: session.roleType === "VAN_SALESMAN",
    }
  );

  const perms = buildSalesPermissions(session, raw.vanWhId ?? null);
  let shop: ShopCardDto | null = null;
  let activeTier: BuyerTier = "END_USER_MRP";

  if (!params.isWalkIn) {
    if (!raw.shop) throw new SalesDomainError("NOT_FOUND", "Shop not found.", 404);
    activeTier = raw.shop.buyerTier;
    const lim = toCents(raw.shop.creditLimitAmount);
    const bal = toCents(raw.shop.currentOutstandingBalance);
    let openCount = 0;
    let overdueCount = 0;
    for (const inv of raw.shopInvoices) {
      if (toCents(inv.balanceDueOnKhata) > BI_ZERO) {
        openCount += 1;
        const age = Math.floor((Date.now() - new Date(`${inv.invoiceDate}T00:00:00Z`).getTime()) / 86_400_000);
        if (age > raw.shop.creditAgingLimitDays) overdueCount += 1;
      }
    }
    shop = {
      ...raw.shop,
      availableCreditRs: fromCents(lim > bal ? lim - bal : BI_ZERO),
      openUnpaidBillsCount: openCount,
      overdueBillsCount: overdueCount,
      isAssignedToMe: false,
    };
  }

  const stockAgg = new Map<string, { ready: bigint; locked: bigint; transit: bigint; shortDays: number | null; batches: SaleableBatchPricingInput[] }>();
  for (const s of raw.stock) {
    const cur = stockAgg.get(s.productId) ?? { ready: BI_ZERO, locked: BI_ZERO, transit: BI_ZERO, shortDays: null, batches: [] };
    const q = toScale4(s.qty);
    if (s.stockBucket === "SALEABLE" && !s.isExpiredBlocked && !s.isRecalledByPrincipal) {
      cur.ready += q;
      cur.batches.push({
        expiryDate: s.expiryDate,
        printedMrpPrice: s.printedMrpPrice,
        batchRetailerPriceOverride: s.batchRetailerPriceOverride,
        availableBaseQty: s.qty,
        isExpiredBlocked: s.isExpiredBlocked,
        isRecalledByPrincipal: s.isRecalledByPrincipal,
      });
      const d = computeDaysUntil(s.expiryDate);
      if (q > BI_ZERO && d !== null && d >= 0 && d <= 90 && (cur.shortDays === null || d < cur.shortDays)) cur.shortDays = d;
    } else if (s.stockBucket === "SOFT_LOCKED_RESERVED") cur.locked += q;
    else if (s.stockBucket === "IN_TRANSIT_GIT") cur.transit += q;
    stockAgg.set(s.productId, cur);
  }

  const catalogProducts: SalesCatalogProductDto[] = raw.products.map((p) => {
    const agg = stockAgg.get(p.id);
    const pricing = resolveProductSellPricing({
      buyerTier: activeTier,
      isWalkIn: params.isWalkIn,
      canViewWholesale: !params.isWalkIn && perms.canViewWholesale,
      canViewFloor: !params.isWalkIn && perms.canViewFloor,
      tiers: p.tiers,
      specialRate: p.specialRate ?? null,
      activeBatches: agg?.batches ?? [],
    });
    const primaryBarcode = p.uoms.find((u) => u.barcodeEanUpc)?.barcodeEanUpc ?? null;
    const uoms = p.uoms.some((u) => u.uomName === p.baseUom) ? p.uoms : [{ uomName: p.baseUom, conversionToBaseQty: "1.0000", barcodeEanUpc: primaryBarcode }, ...p.uoms];
    return {
      id: p.id, skuCode: p.skuCode, productName: p.productName, categoryName: p.categoryName, brandName: p.brandName,
      primaryBarcode, imageUrl: p.imageUrl, baseUom: p.baseUom, uoms, mrpPrice: pricing.mrpPrice,
      tierUnitPrice: pricing.effectiveUnitPrice,
      floorPrice: pricing.floorPrice, clearancePrice: pricing.clearancePrice, shortExpiryDaysLeft: agg?.shortDays ?? null,
      readyBaseQty: fromScale4(agg?.ready ?? BI_ZERO), lockedBaseQty: fromScale4(agg?.locked ?? BI_ZERO), inTransitBaseQty: fromScale4(agg?.transit ?? BI_ZERO),
    };
  });

  return {
    isWalkIn: params.isWalkIn,
    shop,
    selectedWarehouseId: raw.selectedWarehouseId ?? "",
    products: catalogProducts,
    shopOrders: raw.shopOrders.map((o) => ({
      ...o,
      customerName: shop?.shopOrBuyerName ?? "Shop",
      customerCode: shop?.customerCode ?? "",
      warehouseName: "",
      bookedByName: "",
      lineCount: 0,
      totalReservedBaseQty: "0.0000",
      earliestLockExpiresAt: null,
      isLockExpired: false,
      linesSummary: "",
    })),
    shopInvoices: raw.shopInvoices,
  };
}
