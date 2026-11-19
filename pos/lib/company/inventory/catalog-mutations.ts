import { and, eq, ne } from "drizzle-orm";
import { withTenantContext } from "@/db";
import {
  productBundleItems,
  products,
  productUomConversions,
  productVariants,
} from "@/db/schema/03-catalog-uom-pricing";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { toScale4 } from "@/lib/core-engine/money";
import { syncQuickPricesInTx } from "./catalog-pricing-mutations";
import {
  cleanupReplacedInventoryKeys,
  makeInventoryCode,
  mapInventoryPgError,
  sanitizeInventoryMediaKey,
  writeInventoryAuditLog,
} from "./inventory-media-helper";
import {
  bundleFormSchema,
  productFormSchema,
  uomFormSchema,
  validateInventorySchema,
  variantFormSchema,
} from "./inventory-zod";
import { type AuditMetaInput, InventoryDomainError } from "./types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type DbTx = Parameters<Parameters<typeof withTenantContext>[1]>[0];

async function assertUniqueProductBarcodeInTx(
  tx: DbTx,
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

export function assertCatalogManagePermission(session: HydratedSessionPayload): void {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Buyer accounts cannot modify catalog.");
  }
  const ok =
    session.permissions.includes("inventory.blind_grn") ||
    session.permissions.includes("settings.white_label") ||
    session.permissions.includes("rbac.manage_users");
  if (!ok) throw new AuthError("FORBIDDEN", 403, "Missing catalog management permission.");
}

export async function createProduct(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string; skuCode: string }> {
  assertCatalogManagePermission(session);
  const parsed = validateInventorySchema(productFormSchema, body);
  if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;
  const skuCode = makeInventoryCode("SKU");
  const imageUrl = sanitizeInventoryMediaKey(session, v.imageUrl, "products");

  return withTenantContext(session.activeTenantId, async (tx) => {
    await assertUniqueProductBarcodeInTx(tx, session.activeTenantId, v.primaryBarcode);
    try {
      const [inserted] = await tx
        .insert(products)
        .values({
          tenantId: session.activeTenantId,
          skuCode,
          productName: v.productName,
          productNameUrdu: v.productNameUrdu,
          categoryName: v.categoryName,
          brandDivisionId: v.brandDivisionId,
          baseUom: v.baseUom,
          trackBatchAndExpiry: v.trackBatchAndExpiry,
          trackSerialImei: v.trackSerialImei,
          hasMatrixVariants: v.hasMatrixVariants,
          isComboKitBundle: v.isComboKitBundle,
          isReturnableEmptyAsset: v.isReturnableEmptyAsset,
          linkedReturnableEmptyProductId: v.linkedReturnableEmptyProductId,
          returnableEmptyRatioPerBaseUnit: v.returnableEmptyRatioPerBaseUnit,
          warrantyMonths: v.warrantyMonths,
          minRemainingShelfLifeDaysAtGrn: v.minRemainingShelfLifeDaysAtGrn,
          abcVelocityClass: v.abcVelocityClass,
          isMustSellFocusSku: v.isMustSellFocusSku,
          defaultTaxRatePct: v.defaultTaxRatePct,
          hsnOrTaxCode: v.hsnOrTaxCode,
          unitWeightKg: v.unitWeightKg,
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

      await syncQuickPricesInTx(tx, session, inserted.id, v.baseUom, v.quickRetailMrpPrice, v.quickWholesalePrice);
      await writeInventoryAuditLog(tx, {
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
      mapInventoryPgError(err, `Product "${v.productName}" or generated code conflict.`);
    }
  });
}

export async function updateProduct(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string }> {
  assertCatalogManagePermission(session);
  const productId = typeof body.id === "string" ? body.id.trim() : "";
  if (!UUID_RE.test(productId)) throw new InventoryDomainError("VALIDATION_ERROR", "Valid product id required.", 400);

  const replaced = await withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.tenantId, session.activeTenantId)))
      .limit(1);
    if (!existing) throw new InventoryDomainError("NOT_FOUND", "Product not found.", 404);

    const parsed = validateInventorySchema(productFormSchema, { ...existing, ...body });
    if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
    const v = parsed.data;
    if (v.linkedReturnableEmptyProductId === existing.id) {
      throw new InventoryDomainError("VALIDATION_ERROR", "Product cannot link to itself as returnable empty.", 400);
    }
    const nextImage =
      body.imageUrl !== undefined ? sanitizeInventoryMediaKey(session, v.imageUrl, "products") : existing.imageUrl;

    await tx
      .update(products)
      .set({
        productName: v.productName,
        productNameUrdu: v.productNameUrdu,
        categoryName: v.categoryName,
        brandDivisionId: v.brandDivisionId,
        trackBatchAndExpiry: v.trackBatchAndExpiry,
        trackSerialImei: v.trackSerialImei,
        hasMatrixVariants: v.hasMatrixVariants,
        isComboKitBundle: v.isComboKitBundle,
        isReturnableEmptyAsset: v.isReturnableEmptyAsset,
        linkedReturnableEmptyProductId: v.linkedReturnableEmptyProductId,
        returnableEmptyRatioPerBaseUnit: v.returnableEmptyRatioPerBaseUnit,
        warrantyMonths: v.warrantyMonths,
        minRemainingShelfLifeDaysAtGrn: v.minRemainingShelfLifeDaysAtGrn,
        abcVelocityClass: v.abcVelocityClass,
        isMustSellFocusSku: v.isMustSellFocusSku,
        defaultTaxRatePct: v.defaultTaxRatePct,
        hsnOrTaxCode: v.hsnOrTaxCode,
        unitWeightKg: v.unitWeightKg,
        imageUrl: nextImage,
        isActive: v.isActive,
        updatedAt: new Date(),
      })
      .where(eq(products.id, existing.id));

    if (body.primaryBarcode !== undefined) {
      await assertUniqueProductBarcodeInTx(tx, session.activeTenantId, v.primaryBarcode, existing.id);
      await tx
        .update(productUomConversions)
        .set({ barcodeEanUpc: v.primaryBarcode })
        .where(
          and(
            eq(productUomConversions.tenantId, session.activeTenantId),
            eq(productUomConversions.productId, existing.id),
            eq(productUomConversions.uomName, existing.baseUom)
          )
        );
    }
    await syncQuickPricesInTx(
      tx,
      session,
      existing.id,
      existing.baseUom,
      body.quickRetailMrpPrice !== undefined ? v.quickRetailMrpPrice : null,
      body.quickWholesalePrice !== undefined ? v.quickWholesalePrice : null
    );
    await writeInventoryAuditLog(tx, {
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

  await cleanupReplacedInventoryKeys(session, [replaced.oldKey], [replaced.newKey]);
  return { id: productId };
}

export async function upsertProductUom(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string }> {
  assertCatalogManagePermission(session);
  const parsed = validateInventorySchema(uomFormSchema, body);
  if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [prod] = await tx.select({ id: products.id, baseUom: products.baseUom }).from(products).where(and(eq(products.id, v.productId), eq(products.tenantId, session.activeTenantId))).limit(1);
    if (!prod) throw new InventoryDomainError("NOT_FOUND", "Product not found.", 404);
    await assertUniqueProductBarcodeInTx(tx, session.activeTenantId, v.barcodeEanUpc, v.productId);

    if (v.isDefaultPurchaseUom) {
      await tx.update(productUomConversions).set({ isDefaultPurchaseUom: false }).where(and(eq(productUomConversions.tenantId, session.activeTenantId), eq(productUomConversions.productId, v.productId)));
    }
    if (v.isDefaultWholesaleUom) {
      await tx.update(productUomConversions).set({ isDefaultWholesaleUom: false }).where(and(eq(productUomConversions.tenantId, session.activeTenantId), eq(productUomConversions.productId, v.productId)));
    }
    if (v.isDefaultRetailPosUom) {
      await tx.update(productUomConversions).set({ isDefaultRetailPosUom: false }).where(and(eq(productUomConversions.tenantId, session.activeTenantId), eq(productUomConversions.productId, v.productId)));
    }

    const [existing] = await tx.select().from(productUomConversions).where(and(eq(productUomConversions.tenantId, session.activeTenantId), eq(productUomConversions.productId, v.productId), eq(productUomConversions.uomName, v.uomName))).limit(1);
    const nextConversion = existing && prod.baseUom === v.uomName ? "1.0000" : v.conversionToBaseQty;
    const uomId = existing
      ? (await tx.update(productUomConversions).set({ conversionToBaseQty: nextConversion, barcodeEanUpc: v.barcodeEanUpc, isDefaultPurchaseUom: v.isDefaultPurchaseUom, isDefaultWholesaleUom: v.isDefaultWholesaleUom, isDefaultRetailPosUom: v.isDefaultRetailPosUom }).where(eq(productUomConversions.id, existing.id)).returning({ id: productUomConversions.id }))[0].id
      : (await tx.insert(productUomConversions).values({ tenantId: session.activeTenantId, productId: v.productId, uomName: v.uomName, conversionToBaseQty: nextConversion, barcodeEanUpc: v.barcodeEanUpc, isDefaultPurchaseUom: v.isDefaultPurchaseUom, isDefaultWholesaleUom: v.isDefaultWholesaleUom, isDefaultRetailPosUom: v.isDefaultRetailPosUom }).returning({ id: productUomConversions.id }))[0].id;

    await writeInventoryAuditLog(tx, { tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "UPSERT_PRODUCT_UOM", entityTable: "product_uom_conversions", entityId: uomId, newValues: { productId: v.productId, uomName: v.uomName, conversionToBaseQty: nextConversion }, meta });
    return { id: uomId };
  });
}

export async function deleteProductUom(
  session: HydratedSessionPayload,
  uomId: string,
  meta: AuditMetaInput
): Promise<void> {
  assertCatalogManagePermission(session);
  if (!UUID_RE.test(uomId)) throw new InventoryDomainError("VALIDATION_ERROR", "Valid UOM id required.", 400);

  await withTenantContext(session.activeTenantId, async (tx) => {
    const [row] = await tx.select().from(productUomConversions).where(and(eq(productUomConversions.id, uomId), eq(productUomConversions.tenantId, session.activeTenantId))).limit(1);
    if (!row) throw new InventoryDomainError("NOT_FOUND", "UOM row not found.", 404);
    if (toScale4(row.conversionToBaseQty) === toScale4("1")) {
      throw new InventoryDomainError("VALIDATION_ERROR", "Base UOM (1.0000) is locked and cannot be deleted.", 400);
    }
    await tx.delete(productUomConversions).where(eq(productUomConversions.id, row.id));
    await writeInventoryAuditLog(tx, { tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "DELETE_PRODUCT_UOM", entityTable: "product_uom_conversions", entityId: row.id, oldValues: { uomName: row.uomName, productId: row.productId }, newValues: {}, meta });
  });
}

export async function addProductVariantOrBundle(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string }> {
  assertCatalogManagePermission(session);
  const mode = typeof body.mode === "string" ? body.mode : "";

  return withTenantContext(session.activeTenantId, async (tx) => {
    if (mode === "ADD_VARIANT") {
      const vParsed = validateInventorySchema(variantFormSchema, body);
      if (!vParsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", vParsed.firstError, 400);
      const v = vParsed.data;
      const variantSkuCode = makeInventoryCode("SKU").replace("SKU-", "VAR-");
      const [created] = await tx.insert(productVariants).values({ tenantId: session.activeTenantId, productId: v.productId, variantSkuCode, sizeLabel: v.sizeLabel, colorLabel: v.colorLabel, styleLabel: v.styleLabel, barcodeEanUpc: v.barcodeEanUpc, isActive: v.isActive }).returning({ id: productVariants.id });
      await tx.update(products).set({ hasMatrixVariants: true }).where(eq(products.id, v.productId));
      await writeInventoryAuditLog(tx, { tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "ADD_PRODUCT_VARIANT", entityTable: "product_variants", entityId: created.id, newValues: { productId: v.productId, variantSkuCode, sizeLabel: v.sizeLabel, colorLabel: v.colorLabel }, meta });
      return created;
    }

    const bParsed = validateInventorySchema(bundleFormSchema, body);
    if (!bParsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", bParsed.firstError, 400);
    const b = bParsed.data;
    const [created] = await tx.insert(productBundleItems).values({ tenantId: session.activeTenantId, parentBundleProductId: b.parentBundleProductId, componentProductId: b.componentProductId, componentBaseQty: b.componentBaseQty }).returning({ id: productBundleItems.id });
    await tx.update(products).set({ isComboKitBundle: true }).where(eq(products.id, b.parentBundleProductId));
    await writeInventoryAuditLog(tx, { tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "ADD_BUNDLE_COMPONENT", entityTable: "product_bundle_items", entityId: created.id, newValues: { parentId: b.parentBundleProductId, compId: b.componentProductId, componentBaseQty: b.componentBaseQty }, meta });
    return created;
  });
}
