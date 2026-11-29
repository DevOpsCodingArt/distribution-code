import { and, eq, ne } from "drizzle-orm";
import { type DatabaseTransaction, withTenantContext } from "@/db";
import { priceTierRules, products, productUomConversions } from "@/db/schema/03-catalog-uom-pricing";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { toScale4 } from "@/lib/core-engine/money";
import {
  priceRuleSaveSchema,
  productSaveSchema,
  uomSaveSchema,
  validateSchema,
} from "./inventory-schemas";
import { type AuditMetaInput, type BuyerTier, InventoryDomainError, type UomLevel } from "./inventory-types";
import {
  assertInventoryManage,
  cleanupReplacedProductImage,
  makeSecureCode,
  mapPgInventoryError,
  sanitizeProductMediaKey,
  writeInventoryAudit,
} from "./route-helpers";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function assertUniqueBarcodeInTx(
  tx: DatabaseTransaction,
  tenantId: string,
  barcode: string | null,
  excludeProductId?: string
): Promise<void> {
  if (!barcode) return;
  const whereClause = excludeProductId
    ? and(
        eq(productUomConversions.tenantId, tenantId),
        eq(productUomConversions.barcodeEanUpc, barcode),
        ne(productUomConversions.productId, excludeProductId)
      )
    : and(eq(productUomConversions.tenantId, tenantId), eq(productUomConversions.barcodeEanUpc, barcode));
  const [dup] = await tx.select({ id: productUomConversions.id }).from(productUomConversions).where(whereClause).limit(1);
  if (dup) {
    throw new InventoryDomainError("DUPLICATE_RECORD", `Barcode "${barcode}" is already assigned to another product.`, 409);
  }
}

async function syncTierRateInTx(
  tx: DatabaseTransaction,
  tenantId: string,
  productId: string,
  buyerTier: BuyerTier,
  uomName: UomLevel,
  unitPrice: string
): Promise<void> {
  const [existing] = await tx
    .select()
    .from(priceTierRules)
    .where(
      and(
        eq(priceTierRules.tenantId, tenantId),
        eq(priceTierRules.productId, productId),
        eq(priceTierRules.buyerTier, buyerTier),
        eq(priceTierRules.uomName, uomName),
        eq(priceTierRules.minSlabBaseQty, "1.0000")
      )
    )
    .limit(1);

  if (existing) {
    const nextFloor = Number(existing.minSellingFloorPrice) > Number(unitPrice) ? unitPrice : existing.minSellingFloorPrice;
    await tx
      .update(priceTierRules)
      .set({ standardTierUnitPrice: unitPrice, minSellingFloorPrice: nextFloor, isActive: true })
      .where(eq(priceTierRules.id, existing.id));
    return;
  }

  await tx.insert(priceTierRules).values({
    tenantId,
    productId,
    buyerTier,
    uomName,
    minSlabBaseQty: "1.0000",
    standardTierUnitPrice: unitPrice,
    minSellingFloorPrice: unitPrice,
    cashPaymentDiscountPct: "0.00",
    effectiveFrom: new Date().toISOString().slice(0, 10),
    isActive: true,
  });
}

export async function createStorefrontProduct(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string; skuCode: string }> {
  assertInventoryManage(session);
  const parsed = validateSchema(productSaveSchema, body);
  if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;
  const skuCode = makeSecureCode("SKU");
  const imageUrl = sanitizeProductMediaKey(session, v.imageUrl);

  return withTenantContext(session.activeTenantId, async (tx) => {
    await assertUniqueBarcodeInTx(tx, session.activeTenantId, v.primaryBarcode);
    try {
      const [inserted] = await tx
        .insert(products)
        .values({
          tenantId: session.activeTenantId,
          skuCode,
          productName: v.productName,
          categoryName: v.categoryName,
          brandDivisionId: v.brandDivisionId,
          baseUom: v.baseUom,
          trackBatchAndExpiry: v.trackBatchAndExpiry,
          minRemainingShelfLifeDaysAtGrn: v.minShelfLifePolicyDays,
          trackSerialImei: v.trackSerialImei,
          imageUrl,
          isActive: v.isActive,
        })
        .returning({ id: products.id, skuCode: products.skuCode });

      await tx.insert(productUomConversions).values({
        tenantId: session.activeTenantId,
        productId: inserted.id,
        uomName: v.baseUom,
        conversionToBaseQty: "1.0000",
        barcodeEanUpc: v.primaryBarcode,
        isDefaultPurchaseUom: true,
        isDefaultWholesaleUom: true,
        isDefaultRetailPosUom: true,
      });

      if (v.retailMrpPrice !== null && Number(v.retailMrpPrice) > 0) {
        await syncTierRateInTx(tx, session.activeTenantId, inserted.id, "END_USER_MRP", v.baseUom, v.retailMrpPrice);
      }
      if (v.wholesalePrice !== null && Number(v.wholesalePrice) > 0 && session.permissions.includes("pricing.view_wholesale")) {
        await syncTierRateInTx(tx, session.activeTenantId, inserted.id, "WHOLESALER", v.baseUom, v.wholesalePrice);
        await syncTierRateInTx(tx, session.activeTenantId, inserted.id, "BUSINESS_RETAILER", v.baseUom, v.wholesalePrice);
      }

      await writeInventoryAudit(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "CREATE_PRODUCT",
        entityTable: "products",
        entityId: inserted.id,
        newValues: { skuCode, productName: v.productName, baseUom: v.baseUom, isActive: v.isActive },
        meta,
      });
      return inserted;
    } catch (err) {
      mapPgInventoryError(err, `Product "${v.productName}" or generated code conflict.`);
    }
  });
}

export async function updateStorefrontProduct(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string }> {
  assertInventoryManage(session);
  const productId = typeof body.id === "string" ? body.id.trim() : "";
  if (!UUID_RE.test(productId)) throw new InventoryDomainError("VALIDATION_ERROR", "Valid product id required.", 400);

  const imageDiff = await withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.tenantId, session.activeTenantId)))
      .limit(1);
    if (!existing) throw new InventoryDomainError("NOT_FOUND", "Product not found.", 404);

    const parsed = validateSchema(productSaveSchema, {
      ...existing,
      minShelfLifePolicyDays: body.minShelfLifePolicyDays ?? existing.minRemainingShelfLifeDaysAtGrn,
      ...body,
    });
    if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
    const v = parsed.data;
    const nextImage = body.imageUrl !== undefined ? sanitizeProductMediaKey(session, v.imageUrl) : existing.imageUrl;

    await tx
      .update(products)
      .set({
        productName: v.productName,
        categoryName: v.categoryName,
        brandDivisionId: v.brandDivisionId,
        trackBatchAndExpiry: v.trackBatchAndExpiry,
        minRemainingShelfLifeDaysAtGrn: v.minShelfLifePolicyDays,
        trackSerialImei: v.trackSerialImei,
        imageUrl: nextImage,
        isActive: v.isActive,
        updatedAt: new Date(),
      })
      .where(eq(products.id, existing.id));

    if (body.primaryBarcode !== undefined) {
      await assertUniqueBarcodeInTx(tx, session.activeTenantId, v.primaryBarcode, existing.id);
      await tx
        .update(productUomConversions)
        .set({ barcodeEanUpc: v.primaryBarcode })
        .where(and(eq(productUomConversions.tenantId, session.activeTenantId), eq(productUomConversions.productId, existing.id), eq(productUomConversions.uomName, existing.baseUom)));
    }
    if (body.retailMrpPrice !== undefined && v.retailMrpPrice !== null && Number(v.retailMrpPrice) > 0) {
      await syncTierRateInTx(tx, session.activeTenantId, existing.id, "END_USER_MRP", existing.baseUom, v.retailMrpPrice);
    }
    if (body.wholesalePrice !== undefined && v.wholesalePrice !== null && Number(v.wholesalePrice) > 0 && session.permissions.includes("pricing.view_wholesale")) {
      await syncTierRateInTx(tx, session.activeTenantId, existing.id, "WHOLESALER", existing.baseUom, v.wholesalePrice);
      const [existingRetailerRule] = await tx
        .select({ id: priceTierRules.id })
        .from(priceTierRules)
        .where(and(eq(priceTierRules.tenantId, session.activeTenantId), eq(priceTierRules.productId, existing.id), eq(priceTierRules.buyerTier, "BUSINESS_RETAILER"), eq(priceTierRules.uomName, existing.baseUom), eq(priceTierRules.minSlabBaseQty, "1.0000")))
        .limit(1);
      if (!existingRetailerRule) {
        await syncTierRateInTx(tx, session.activeTenantId, existing.id, "BUSINESS_RETAILER", existing.baseUom, v.wholesalePrice);
      }
    }

    await writeInventoryAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "UPDATE_PRODUCT",
      entityTable: "products",
      entityId: existing.id,
      oldValues: { productName: existing.productName, isActive: existing.isActive, imageUrl: existing.imageUrl },
      newValues: { productName: v.productName, isActive: v.isActive, imageUrl: nextImage },
      meta,
    });
    return { oldKey: body.imageUrl !== undefined ? existing.imageUrl : null, newKey: nextImage };
  });

  await cleanupReplacedProductImage(session, imageDiff.oldKey, imageDiff.newKey);
  return { id: productId };
}

export async function saveProductUom(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string }> {
  assertInventoryManage(session);
  const parsed = validateSchema(uomSaveSchema, body);
  if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [prod] = await tx.select({ id: products.id, baseUom: products.baseUom }).from(products).where(and(eq(products.id, v.productId), eq(products.tenantId, session.activeTenantId))).limit(1);
    if (!prod) throw new InventoryDomainError("NOT_FOUND", "Product not found.", 404);
    await assertUniqueBarcodeInTx(tx, session.activeTenantId, v.barcodeEanUpc, v.productId);

    const [existing] = await tx.select().from(productUomConversions).where(and(eq(productUomConversions.tenantId, session.activeTenantId), eq(productUomConversions.productId, v.productId), eq(productUomConversions.uomName, v.uomName))).limit(1);
    const nextConv = existing && prod.baseUom === v.uomName ? "1.0000" : v.conversionToBaseQty;
    const uomId = existing
      ? (await tx.update(productUomConversions).set({ conversionToBaseQty: nextConv, barcodeEanUpc: v.barcodeEanUpc }).where(eq(productUomConversions.id, existing.id)).returning({ id: productUomConversions.id }))[0].id
      : (await tx.insert(productUomConversions).values({ tenantId: session.activeTenantId, productId: v.productId, uomName: v.uomName, conversionToBaseQty: nextConv, barcodeEanUpc: v.barcodeEanUpc }).returning({ id: productUomConversions.id }))[0].id;

    await writeInventoryAudit(tx, { tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "SAVE_PRODUCT_UOM", entityTable: "product_uom_conversions", entityId: uomId, newValues: { productId: v.productId, uomName: v.uomName, conversionToBaseQty: nextConv }, meta });
    return { id: uomId };
  });
}

export async function removeProductUom(
  session: HydratedSessionPayload,
  uomId: string,
  meta: AuditMetaInput
): Promise<void> {
  assertInventoryManage(session);
  if (!UUID_RE.test(uomId)) throw new InventoryDomainError("VALIDATION_ERROR", "Valid UOM id required.", 400);

  await withTenantContext(session.activeTenantId, async (tx) => {
    const [row] = await tx.select().from(productUomConversions).where(and(eq(productUomConversions.id, uomId), eq(productUomConversions.tenantId, session.activeTenantId))).limit(1);
    if (!row) throw new InventoryDomainError("NOT_FOUND", "Pack unit not found.", 404);
    if (toScale4(row.conversionToBaseQty) === toScale4("1")) {
      throw new InventoryDomainError("VALIDATION_ERROR", "Base unit (1.0000) cannot be deleted.", 400);
    }
    await tx.delete(productUomConversions).where(eq(productUomConversions.id, row.id));
    await writeInventoryAudit(tx, { tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "DELETE_PRODUCT_UOM", entityTable: "product_uom_conversions", entityId: row.id, oldValues: { uomName: row.uomName, productId: row.productId }, newValues: {}, meta });
  });
}

export async function savePriceTierRule(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string }> {
  const canFloor = session.permissions.includes("pricing.view_floor") || session.permissions.includes("rbac.manage_users");
  if (!canFloor) throw new AuthError("FORBIDDEN", 403, "Requires pricing.view_floor permission.");
  const parsed = validateSchema(priceRuleSaveSchema, body);
  if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx.select().from(priceTierRules).where(and(eq(priceTierRules.tenantId, session.activeTenantId), eq(priceTierRules.productId, v.productId), eq(priceTierRules.buyerTier, v.buyerTier), eq(priceTierRules.uomName, v.uomName), eq(priceTierRules.minSlabBaseQty, "1.0000"))).limit(1);
    const id = existing
      ? (await tx.update(priceTierRules).set({ standardTierUnitPrice: v.standardTierUnitPrice, minSellingFloorPrice: v.minSellingFloorPrice, isActive: v.isActive }).where(eq(priceTierRules.id, existing.id)).returning({ id: priceTierRules.id }))[0].id
      : (await tx.insert(priceTierRules).values({ tenantId: session.activeTenantId, productId: v.productId, buyerTier: v.buyerTier, uomName: v.uomName, minSlabBaseQty: "1.0000", standardTierUnitPrice: v.standardTierUnitPrice, minSellingFloorPrice: v.minSellingFloorPrice, cashPaymentDiscountPct: "0.00", effectiveFrom: new Date().toISOString().slice(0, 10), isActive: v.isActive }).returning({ id: priceTierRules.id }))[0].id;

    await writeInventoryAudit(tx, { tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "SAVE_PRICE_TIER", entityTable: "price_tier_rules", entityId: id, newValues: { productId: v.productId, buyerTier: v.buyerTier, standardTierUnitPrice: v.standardTierUnitPrice }, meta });
    return { id };
  });
}
