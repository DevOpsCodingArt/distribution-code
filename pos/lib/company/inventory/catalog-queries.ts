import { and, asc, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { brandDivisions } from "@/db/schema/01-tenant-and-network";
import {
  customerSpecialRates,
  priceTierRules,
  productBundleItems,
  products,
  productUomConversions,
  productVariants,
} from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches, stockBalances } from "@/db/schema/04-warehouse-fefo-depot";
import { customers } from "@/db/schema/06-customer-schemes-sales";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { formatBaseQtyBreakdown } from "@/lib/core-engine/uom-engine";
import { fromScale4, toScale4 } from "@/lib/core-engine/money";
import type {
  BarcodeMatchDto,
  CatalogTabPayload,
  ProductDto,
  ProductUomDto,
} from "./types";

const BI_ZERO = BigInt(0);

export function assertInventoryViewAccess(session: HydratedSessionPayload): void {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Buyer portal users cannot access inventory workspace.");
  }
  const ok =
    session.permissions.includes("inventory.blind_grn") ||
    session.permissions.includes("rbac.manage_users");
  if (!ok) {
    throw new AuthError("FORBIDDEN", 403, "Missing inventory workspace permission.");
  }
}

export async function getCatalogTabData(session: HydratedSessionPayload): Promise<CatalogTabPayload> {
  assertInventoryViewAccess(session);
  const canViewCost = session.permissions.includes("pricing.view_cost");
  const canViewFloor = session.permissions.includes("pricing.view_floor");
  const canViewWholesale = session.permissions.includes("pricing.view_wholesale");

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [prodRows, divRows, uomRows, variantRows, bundleRows, tierRows, specialRows, customerRows, saleableRows, batchRows] =
      await Promise.all([
        tx.select().from(products).where(eq(products.tenantId, session.activeTenantId)).orderBy(asc(products.productName)),
        tx.select().from(brandDivisions).where(and(eq(brandDivisions.tenantId, session.activeTenantId), eq(brandDivisions.isActive, true))).orderBy(asc(brandDivisions.divisionName)),
        tx.select().from(productUomConversions).where(eq(productUomConversions.tenantId, session.activeTenantId)),
        tx.select().from(productVariants).where(eq(productVariants.tenantId, session.activeTenantId)).orderBy(asc(productVariants.variantSkuCode)),
        tx.select().from(productBundleItems).where(eq(productBundleItems.tenantId, session.activeTenantId)),
        tx.select().from(priceTierRules).where(eq(priceTierRules.tenantId, session.activeTenantId)).orderBy(asc(priceTierRules.buyerTier), asc(priceTierRules.minSlabBaseQty)),
        tx.select().from(customerSpecialRates).where(eq(customerSpecialRates.tenantId, session.activeTenantId)),
        tx.select({ id: customers.id, customerCode: customers.customerCode, shopOrBuyerName: customers.shopOrBuyerName, buyerTier: customers.buyerTier }).from(customers).where(and(eq(customers.tenantId, session.activeTenantId), eq(customers.isVerifiedActive, true))).orderBy(asc(customers.shopOrBuyerName)).limit(300),
        tx.select({ productId: stockBalances.productId, qty: stockBalances.quantityInBaseUom }).from(stockBalances).where(and(eq(stockBalances.tenantId, session.activeTenantId), eq(stockBalances.stockBucket, "SALEABLE"))),
        tx.select({ productId: inventoryBatches.productId, landedUnitCost: inventoryBatches.landedUnitCost, createdAt: inventoryBatches.createdAt }).from(inventoryBatches).where(eq(inventoryBatches.tenantId, session.activeTenantId)).orderBy(desc(inventoryBatches.createdAt)),
      ]);

    const divMap = new Map(divRows.map((d) => [d.id, d.divisionName]));
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const custMap = new Map(customerRows.map((c) => [c.id, c]));

    const uomsByProd = new Map<string, ProductUomDto[]>();
    for (const u of uomRows) {
      const list = uomsByProd.get(u.productId) ?? [];
      list.push({
        id: u.id,
        productId: u.productId,
        uomName: u.uomName,
        conversionToBaseQty: u.conversionToBaseQty,
        barcodeEanUpc: u.barcodeEanUpc,
        isDefaultPurchaseUom: u.isDefaultPurchaseUom,
        isDefaultWholesaleUom: u.isDefaultWholesaleUom,
        isDefaultRetailPosUom: u.isDefaultRetailPosUom,
        isBaseUomLocked: toScale4(u.conversionToBaseQty) === toScale4("1"),
      });
      uomsByProd.set(u.productId, list);
    }

    const saleableByProd = new Map<string, bigint>();
    for (const s of saleableRows) {
      saleableByProd.set(s.productId, (saleableByProd.get(s.productId) ?? BI_ZERO) + toScale4(s.qty));
    }

    const costByProd = new Map<string, string>();
    for (const b of batchRows) {
      if (!costByProd.has(b.productId)) costByProd.set(b.productId, b.landedUnitCost);
    }

    const visibleTiers = canViewWholesale
      ? tierRows
      : tierRows.filter((r) => r.buyerTier === "END_USER_MRP" || r.buyerTier === "VIP_MEMBER");

    const productsDto: ProductDto[] = prodRows.map((p) => {
      const uoms = uomsByProd.get(p.id) ?? [];
      const qtyScale4 = saleableByProd.get(p.id) ?? BI_ZERO;
      const pTiers = visibleTiers.filter((t) => t.productId === p.id && t.isActive);
      const mrpRule = pTiers.find((t) => t.buyerTier === "END_USER_MRP");
      const retRule = canViewWholesale ? pTiers.find((t) => t.buyerTier === "BUSINESS_RETAILER") : undefined;
      const wsRule = canViewWholesale ? pTiers.find((t) => t.buyerTier === "WHOLESALER") : undefined;
      const baseUomRow = uoms.find((u) => u.isBaseUomLocked || u.uomName === p.baseUom);
      return {
        id: p.id,
        skuCode: p.skuCode,
        productName: p.productName,
        productNameUrdu: p.productNameUrdu,
        categoryName: p.categoryName,
        brandDivisionId: p.brandDivisionId,
        brandDivisionName: p.brandDivisionId ? (divMap.get(p.brandDivisionId) ?? null) : null,
        baseUom: p.baseUom,
        trackBatchAndExpiry: p.trackBatchAndExpiry,
        trackSerialImei: p.trackSerialImei,
        hasMatrixVariants: p.hasMatrixVariants,
        isComboKitBundle: p.isComboKitBundle,
        isReturnableEmptyAsset: p.isReturnableEmptyAsset,
        linkedReturnableEmptyProductId: p.linkedReturnableEmptyProductId,
        returnableEmptyRatioPerBaseUnit: p.returnableEmptyRatioPerBaseUnit,
        warrantyMonths: p.warrantyMonths,
        minRemainingShelfLifeDaysAtGrn: p.minRemainingShelfLifeDaysAtGrn,
        abcVelocityClass: p.abcVelocityClass,
        isMustSellFocusSku: p.isMustSellFocusSku,
        defaultTaxRatePct: p.defaultTaxRatePct,
        hsnOrTaxCode: p.hsnOrTaxCode,
        unitWeightKg: p.unitWeightKg,
        imageUrl: p.imageUrl,
        isActive: p.isActive,
        saleableBaseQty: fromScale4(qtyScale4),
        formattedStockBreakdown: formatBaseQtyBreakdown(fromScale4(qtyScale4), uoms, p.baseUom),
        latestMrpPrice: mrpRule?.standardTierUnitPrice ?? null,
        latestRetailerPrice: retRule?.standardTierUnitPrice ?? null,
        latestWholesalePrice: wsRule?.standardTierUnitPrice ?? null,
        latestLandedCost: canViewCost ? (costByProd.get(p.id) ?? null) : null,
        primaryBarcode: baseUomRow?.barcodeEanUpc ?? null,
        uoms,
      };
    });

    return {
      products: productsDto,
      divisions: divRows.map((d) => ({ id: d.id, divisionCode: d.divisionCode, divisionName: d.divisionName })),
      returnableEmpties: prodRows
        .filter((p) => p.isReturnableEmptyAsset && p.isActive)
        .map((p) => ({ id: p.id, skuCode: p.skuCode, productName: p.productName })),
      priceTierRules: visibleTiers.map((t) => ({
        id: t.id,
        productId: t.productId,
        buyerTier: t.buyerTier,
        uomName: t.uomName,
        minSlabBaseQty: t.minSlabBaseQty,
        standardTierUnitPrice: t.standardTierUnitPrice,
        minSellingFloorPrice: canViewFloor ? t.minSellingFloorPrice : null,
        cashPaymentDiscountPct: t.cashPaymentDiscountPct,
        effectiveFrom: t.effectiveFrom,
        effectiveTo: t.effectiveTo,
        isActive: t.isActive,
      })),
      specialRates: specialRows.map((sr) => {
        const cust = custMap.get(sr.customerId);
        return {
          id: sr.id,
          customerId: sr.customerId,
          customerName: cust?.shopOrBuyerName ?? "Customer",
          customerCode: cust?.customerCode ?? "",
          productId: sr.productId,
          agreedNetUnitPrice: sr.agreedNetUnitPrice,
          minFloorPriceOverride: canViewFloor ? sr.minFloorPriceOverride : null,
          fixedTradeDiscountPct: sr.fixedTradeDiscountPct,
          effectiveFrom: sr.effectiveFrom,
          effectiveTo: sr.effectiveTo,
          isActive: sr.isActive,
        };
      }),
      variants: variantRows,
      bundleItems: bundleRows.map((b) => {
        const comp = prodMap.get(b.componentProductId);
        return {
          id: b.id,
          parentBundleProductId: b.parentBundleProductId,
          componentProductId: b.componentProductId,
          componentSkuCode: comp?.skuCode ?? "",
          componentName: comp?.productName ?? "Component",
          componentBaseQty: b.componentBaseQty,
        };
      }),
      customersPicker: customerRows,
    };
  });
}

export async function lookupBarcodeAcrossCatalog(
  session: HydratedSessionPayload,
  rawCode: string
): Promise<BarcodeMatchDto[]> {
  assertInventoryViewAccess(session);
  const code = rawCode.trim();
  if (!code) return [];
  const pattern = `%${code}%`;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [uomHits, variantHits, skuHits, batchHits] = await Promise.all([
      tx.select().from(productUomConversions).where(and(eq(productUomConversions.tenantId, session.activeTenantId), ilike(productUomConversions.barcodeEanUpc, pattern))).limit(10),
      tx.select().from(productVariants).where(and(eq(productVariants.tenantId, session.activeTenantId), or(ilike(productVariants.barcodeEanUpc, pattern), ilike(productVariants.variantSkuCode, pattern)))).limit(10),
      tx.select().from(products).where(and(eq(products.tenantId, session.activeTenantId), or(ilike(products.skuCode, pattern), ilike(products.productName, pattern)))).limit(10),
      tx.select().from(inventoryBatches).where(and(eq(inventoryBatches.tenantId, session.activeTenantId), ilike(inventoryBatches.batchLotNumber, pattern))).limit(10),
    ]);

    const pids = Array.from(new Set([
      ...uomHits.map((u) => u.productId),
      ...variantHits.map((v) => v.productId),
      ...skuHits.map((p) => p.id),
      ...batchHits.map((b) => b.productId),
    ]));
    if (pids.length === 0) return [];

    const prods = await tx.select().from(products).where(and(eq(products.tenantId, session.activeTenantId), inArray(products.id, pids)));
    const prodMap = new Map(prods.map((p) => [p.id, p]));
    const matches: BarcodeMatchDto[] = [];

    for (const u of uomHits) {
      const p = prodMap.get(u.productId);
      if (p) matches.push({ source: "UOM", matchedCode: u.barcodeEanUpc ?? u.uomName, productId: p.id, skuCode: p.skuCode, productName: p.productName, uomName: u.uomName, conversionToBaseQty: u.conversionToBaseQty, variantLabel: null, batchLotNumber: null, expiryDate: null, printedMrpPrice: null });
    }
    for (const v of variantHits) {
      const p = prodMap.get(v.productId);
      if (p) matches.push({ source: "VARIANT", matchedCode: v.barcodeEanUpc ?? v.variantSkuCode, productId: p.id, skuCode: p.skuCode, productName: p.productName, uomName: p.baseUom, conversionToBaseQty: "1.0000", variantLabel: [v.sizeLabel, v.colorLabel, v.styleLabel].filter(Boolean).join(" / ") || v.variantSkuCode, batchLotNumber: null, expiryDate: null, printedMrpPrice: null });
    }
    for (const b of batchHits) {
      const p = prodMap.get(b.productId);
      if (p) matches.push({ source: "BATCH", matchedCode: b.batchLotNumber, productId: p.id, skuCode: p.skuCode, productName: p.productName, uomName: p.baseUom, conversionToBaseQty: "1.0000", variantLabel: null, batchLotNumber: b.batchLotNumber, expiryDate: b.expiryDate, printedMrpPrice: b.printedMrpPrice });
    }
    for (const p of skuHits) {
      matches.push({ source: "SKU", matchedCode: p.skuCode, productId: p.id, skuCode: p.skuCode, productName: p.productName, uomName: p.baseUom, conversionToBaseQty: "1.0000", variantLabel: null, batchLotNumber: null, expiryDate: null, printedMrpPrice: null });
    }
    return matches;
  });
}
