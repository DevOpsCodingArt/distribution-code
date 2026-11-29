import { and, asc, eq, gte, isNull, lte, or } from "drizzle-orm";
import { type DatabaseTransaction, withTenantContext } from "@/db";
import {
  customerSpecialRates,
  priceTierRules,
  products,
  productUomConversions,
} from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches, stockBalances } from "@/db/schema/04-warehouse-fefo-depot";
import { portalCartItems } from "@/db/schema/11-portal-cart";
import { resolveProductSellPricing } from "@/lib/company/sales/pricing-resolver";
import { fromCents, fromScale4, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import {
  loadPortalCustomerSummaryInTx,
  pickPortalFulfillmentWarehouseInTx,
  type PortalSessionContext,
} from "./portal-guard";
import type {
  PortalCatalogPayload,
  PortalCatalogProductDto,
  PortalCustomerSummaryDto,
  PortalUomLevel,
  PortalUomOptionDto,
} from "./portal-types";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

export async function loadPortalCatalogInTx(
  tx: DatabaseTransaction,
  ctx: PortalSessionContext
): Promise<{
  customer: PortalCustomerSummaryDto;
  warehouseId: string;
  products: PortalCatalogProductDto[];
  categories: string[];
  cartItemCount: number;
}> {
  const tenantId = ctx.session.activeTenantId;
  const todayIso = new Date().toISOString().slice(0, 10);

  const [customer, wh, prodRows, uomRows, tierRows, specialRows, stockRows, cartRows] =
    await Promise.all([
      loadPortalCustomerSummaryInTx(tx, ctx),
      pickPortalFulfillmentWarehouseInTx(tx, tenantId),
      tx
        .select()
        .from(products)
        .where(and(eq(products.tenantId, tenantId), eq(products.isActive, true)))
        .orderBy(asc(products.productName)),
      tx
        .select()
        .from(productUomConversions)
        .where(eq(productUomConversions.tenantId, tenantId)),
      tx
        .select()
        .from(priceTierRules)
        .where(and(eq(priceTierRules.tenantId, tenantId), eq(priceTierRules.isActive, true))),
      ctx.isB2b
        ? tx
            .select()
            .from(customerSpecialRates)
            .where(
              and(
                eq(customerSpecialRates.tenantId, tenantId),
                eq(customerSpecialRates.customerId, ctx.customerId),
                eq(customerSpecialRates.isActive, true),
                lte(customerSpecialRates.effectiveFrom, todayIso),
                or(
                  isNull(customerSpecialRates.effectiveTo),
                  gte(customerSpecialRates.effectiveTo, todayIso)
                )
              )
            )
        : Promise.resolve([]),
      tx
        .select({
          productId: stockBalances.productId,
          warehouseId: stockBalances.warehouseId,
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
            eq(stockBalances.tenantId, tenantId),
            eq(stockBalances.ownershipType, "DISTRIBUTOR_OWN"),
            eq(stockBalances.stockBucket, "SALEABLE")
          )
        )
        .orderBy(asc(inventoryBatches.expiryDate)),
      tx
        .select({ id: portalCartItems.id })
        .from(portalCartItems)
        .where(
          and(
            eq(portalCartItems.tenantId, tenantId),
            eq(portalCartItems.globalUserId, ctx.session.userId),
            eq(portalCartItems.customerId, ctx.customerId)
          )
        ),
    ]);

  const uomByProd = new Map<string, Array<{ uomLevel: PortalUomLevel; conv: string }>>();
  for (const u of uomRows) {
    const arr = uomByProd.get(u.productId) ?? [];
    arr.push({ uomLevel: u.uomName, conv: u.conversionToBaseQty });
    uomByProd.set(u.productId, arr);
  }

  const tiersByProd = new Map<
    string,
    Array<{ buyerTier: (typeof tierRows)[number]["buyerTier"]; standardUnitPrice: string; minFloorPrice: string }>
  >();
  for (const t of tierRows) {
    const arr = tiersByProd.get(t.productId) ?? [];
    arr.push({
      buyerTier: t.buyerTier,
      standardUnitPrice: t.standardTierUnitPrice,
      minFloorPrice: t.minSellingFloorPrice,
    });
    tiersByProd.set(t.productId, arr);
  }

  const specialByProd = new Map(
    specialRows.map((s) => [
      s.productId,
      {
        agreedNetUnitPrice: s.agreedNetUnitPrice,
        minFloorPriceOverride: s.minFloorPriceOverride,
      },
    ])
  );

  const stockByProd = new Map<
    string,
    {
      totalScale4: bigint;
      batches: Array<{
        expiryDate: string | null;
        printedMrpPrice: string;
        batchRetailerPriceOverride: string | null;
        availableBaseQty: string;
        isExpiredBlocked: boolean;
        isRecalledByPrincipal: boolean;
      }>;
    }
  >();

  for (const row of stockRows) {
    if (row.warehouseId !== wh.id) continue;
    if (row.isExpiredBlocked || row.isRecalledByPrincipal) continue;
    const qtyScale4 = toScale4(row.qty);
    if (qtyScale4 <= BI_ZERO) continue;
    const entry = stockByProd.get(row.productId) ?? { totalScale4: BI_ZERO, batches: [] };
    entry.totalScale4 += qtyScale4;
    entry.batches.push({
      expiryDate: row.expiryDate,
      printedMrpPrice: row.printedMrpPrice,
      batchRetailerPriceOverride: row.batchRetailerPriceOverride,
      availableBaseQty: row.qty,
      isExpiredBlocked: row.isExpiredBlocked,
      isRecalledByPrincipal: row.isRecalledByPrincipal,
    });
    stockByProd.set(row.productId, entry);
  }

  const categorySet = new Set<string>();
  const catalogProducts: PortalCatalogProductDto[] = [];

  for (const p of prodRows) {
    const stockInfo = stockByProd.get(p.id);
    const saleableScale4 = stockInfo?.totalScale4 ?? BI_ZERO;
    const special = ctx.isB2b ? (specialByProd.get(p.id) ?? null) : null;

    // Strict AGENTS.md §4.5 price privacy: B2C always resolves strictly to END_USER_MRP
    const resolved = resolveProductSellPricing({
      buyerTier: ctx.isB2b ? customer.buyerTier : "END_USER_MRP",
      isWalkIn: !ctx.isB2b,
      canViewWholesale: ctx.isB2b,
      canViewFloor: false,
      tiers: tiersByProd.get(p.id) ?? [],
      specialRate: special,
      activeBatches: stockInfo?.batches ?? [],
    });

    const basePriceCents = toCents(resolved.effectiveUnitPrice);
    if (basePriceCents <= BI_ZERO) continue;

    if (p.categoryName) categorySet.add(p.categoryName);

    const uomOpts: PortalUomOptionDto[] = [
      {
        uomLevel: p.baseUom,
        conversionToBaseQty: "1.0000",
        unitPrice: fromCents(basePriceCents),
      },
    ];

    for (const u of uomByProd.get(p.id) ?? []) {
      if (u.uomLevel === p.baseUom) continue;
      const convScale4 = toScale4(u.conv);
      if (convScale4 <= BI_ZERO) continue;
      const uomPriceCents = roundDivHalfUp(basePriceCents * convScale4, BI_SCALE4);
      uomOpts.push({
        uomLevel: u.uomLevel,
        conversionToBaseQty: u.conv,
        unitPrice: fromCents(uomPriceCents),
      });
    }

    catalogProducts.push({
      id: p.id,
      skuCode: p.skuCode,
      productName: p.productName,
      brandName: null,
      categoryName: p.categoryName,
      imageUrl: p.imageUrl,
      baseUom: p.baseUom,
      saleableBaseQty: fromScale4(saleableScale4),
      inStock: saleableScale4 > BI_ZERO,
      unitPrice: resolved.effectiveUnitPrice,
      mrpPrice: resolved.mrpPrice,
      hasSpecialRate: Boolean(special),
      uomOptions: uomOpts,
    });
  }

  return {
    customer,
    warehouseId: wh.id,
    products: catalogProducts,
    categories: Array.from(categorySet).sort((a, b) => a.localeCompare(b)),
    cartItemCount: cartRows.length,
  };
}

export async function getPortalCatalog(
  ctx: PortalSessionContext,
  filters?: { search?: string | null; category?: string | null; inStockOnly?: boolean }
): Promise<PortalCatalogPayload> {
  const data = await withTenantContext(ctx.session.activeTenantId, (tx) =>
    loadPortalCatalogInTx(tx, ctx)
  );

  const q = filters?.search?.trim().toLowerCase() ?? "";
  const cat = filters?.category?.trim() ?? "";

  const filtered = data.products.filter((p) => {
    if (filters?.inStockOnly && !p.inStock) return false;
    if (cat && cat !== "ALL" && p.categoryName !== cat) return false;
    if (!q) return true;
    return (
      p.productName.toLowerCase().includes(q) ||
      p.skuCode.toLowerCase().includes(q) ||
      (p.brandName?.toLowerCase().includes(q) ?? false) ||
      (p.categoryName?.toLowerCase().includes(q) ?? false)
    );
  });

  return {
    customer: data.customer,
    categories: data.categories,
    products: filtered,
    cartItemCount: data.cartItemCount,
  };
}
