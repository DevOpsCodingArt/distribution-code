import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { closeDatabaseConnection, db, withTenantContext } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { priceTierRules, products, productUomConversions } from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches, stockBalances, warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { chartOfAccounts, journalEntries, journalLines } from "@/db/schema/08-finance-roznamcha-gl";
import { hashSecret } from "@/lib/auth/password";
import { ROLE_DEFAULT_PERMISSIONS, type PersonaRoleType } from "@/lib/auth/permissions-catalog";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { createQuickWarehouse, performBatchExpiryAction, receiveSupplyBatch } from "@/lib/company/inventory/batch-stock-service";
import { createStorefrontProduct, removeProductUom, savePriceTierRule, saveProductUom, updateStorefrontProduct } from "@/lib/company/inventory/catalog-service";
import { InventoryDomainError } from "@/lib/company/inventory/inventory-types";
import { getStorefrontInventoryData } from "@/lib/company/inventory/storefront-queries";
import { allocateFefoBatches } from "@/lib/core-engine/fefo-allocator";
import { confirmMediaUpload, presignMediaUpload } from "@/lib/storage/media-service";
import { deleteStoredObject, inspectStoredObjectHeader, isS3StorageConfigured, resolveLocalUploadPath } from "@/lib/storage/s3-storage";

const META = { ipAddress: "127.0.0.1", deviceInfo: "verify-inventory-storefront" };
const WEBP_BYTES = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);

function makeSession(p: { userId: string; tenantId: string; tenantSlug: string; branchId: string; roleType: PersonaRoleType }): HydratedSessionPayload {
  return {
    userId: p.userId,
    fullName: p.roleType,
    email: null,
    phone: "+923000000000",
    isPlatformSuperAdmin: false,
    membershipId: p.userId,
    activeTenantId: p.tenantId,
    activeTenantSlug: p.tenantSlug,
    activeTenantTradeName: p.tenantSlug,
    activeBranchId: p.branchId,
    activeBranchName: "Head Office",
    roleType: p.roleType,
    employeeCode: "EMP-1",
    linkedCustomerId: null,
    linkedSupplierId: null,
    orderScope: "ANY_CUSTOMER",
    permissions: [...ROLE_DEFAULT_PERMISSIONS[p.roleType]],
    homeRoute: "/company/inventory",
    brandConfig: { displayBrandName: p.tenantSlug, themePrimaryHex: "#2563EB", themeSecondaryHex: "#0F172A", enablePosCounter: true, enableOrderTakerSfa: true, enableB2bRetailerPortal: true, enableB2cEndUserPortal: true },
    availableTenants: [],
  };
}

async function expectErrorCode(fn: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await fn();
    assert.fail(`Expected InventoryDomainError(${code}) but succeeded.`);
  } catch (err) {
    assert.ok(err instanceof InventoryDomainError && err.code === code, `Expected ${code}, got ${String(err)}`);
  }
}

async function uploadProductPhoto(session: HydratedSessionPayload, createdKeys: string[]): Promise<string> {
  const pre = await presignMediaUpload(session, { category: "PRODUCT", mimeType: "image/webp", fileSizeBytes: WEBP_BYTES.length });
  createdKeys.push(pre.objectKey);
  if (isS3StorageConfigured()) {
    const res = await fetch(pre.uploadUrl, { method: "PUT", body: WEBP_BYTES, headers: { "Content-Type": "image/webp" } });
    assert.ok(res.ok, `R2 PUT failed (${res.status})`);
  } else {
    const fp = resolveLocalUploadPath(pre.objectKey);
    await fs.mkdir(path.dirname(fp), { recursive: true });
    await fs.writeFile(fp, WEBP_BYTES);
  }
  const receipt = await confirmMediaUpload(session, { objectKey: pre.objectKey, confirmToken: pre.confirmToken }, META);
  return receipt.objectKey;
}

async function runVerification(): Promise<void> {
  const tag = randomBytes(3).toString("hex").toLowerCase();
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const mediaKeys: string[] = [];
  let runError: unknown = null;

  try {
    const [alpha, rival] = await db.insert(tenants).values([
      { slug: `sf-a-${tag}`, legalName: `SF Alpha ${tag}`, tradeName: `SF Alpha ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `SA-${tag.toUpperCase()}` },
      { slug: `sf-r-${tag}`, legalName: `SF Rival ${tag}`, tradeName: `SF Rival ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `SR-${tag.toUpperCase()}` },
    ]).returning();
    tenantIds.push(alpha.id, rival.id);

    const [owner, whMgr] = await db.insert(globalUsers).values([
      { phone: `+923911${tag}`, fullName: "SF Owner", passwordHash: hashSecret("Pass@123!") },
      { phone: `+923912${tag}`, fullName: "SF WH Mgr", passwordHash: hashSecret("Pass@123!") },
    ]).returning();
    userIds.push(owner.id, whMgr.id);

    const [[brA], [brR]] = await Promise.all([
      db.insert(tenantBranches).values({ tenantId: alpha.id, branchCode: "HO-A", branchName: "Alpha HO", city: "Lahore", isHeadOffice: true }).returning(),
      db.insert(tenantBranches).values({ tenantId: rival.id, branchCode: "HO-R", branchName: "Rival HO", city: "Karachi", isHeadOffice: true }).returning(),
    ]);
    await db.insert(tenantMemberships).values([
      { tenantId: alpha.id, globalUserId: owner.id, branchId: brA.id, roleType: "OWNER_CEO", isActive: true },
      { tenantId: alpha.id, globalUserId: whMgr.id, branchId: brA.id, roleType: "WAREHOUSE_MANAGER", isActive: true },
      { tenantId: rival.id, globalUserId: owner.id, branchId: brR.id, roleType: "OWNER_CEO", isActive: true },
    ]);

    const ownerSession = makeSession({ userId: owner.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "OWNER_CEO" });
    const whSession = makeSession({ userId: whMgr.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "WAREHOUSE_MANAGER" });
    const rivalSession = makeSession({ userId: owner.id, tenantId: rival.id, tenantSlug: rival.slug, branchId: brR.id, roleType: "OWNER_CEO" });

    // 1. Product Create + Zod Checks + R2 Media + Barcode Uniqueness
    const [photo1, photo2] = await Promise.all([uploadProductPhoto(ownerSession, mediaKeys), uploadProductPhoto(ownerSession, mediaKeys)]);
    await expectErrorCode(() => createStorefrontProduct(ownerSession, { productName: "Bad Wholesale", retailMrpPrice: "100", wholesalePrice: "120" }, META), "VALIDATION_ERROR");

    const created = await createStorefrontProduct(ownerSession, {
      productName: "Olper Milk 1L",
      categoryName: "Dairy",
      primaryBarcode: `896400-${tag}`,
      retailMrpPrice: "280.00",
      wholesalePrice: "260.00",
      trackBatchAndExpiry: true,
      minShelfLifePolicyDays: 90,
      imageUrl: photo1,
    }, META);
    assert.match(created.skuCode, /^SKU-[0-9A-F]{12}$/);
    await expectErrorCode(() => createStorefrontProduct(ownerSession, { productName: "Dup BC", primaryBarcode: `896400-${tag}` }, META), "DUPLICATE_RECORD");

    const sf1 = await getStorefrontInventoryData(ownerSession);
    const prod1 = sf1.products.find((p) => p.id === created.id)!;
    assert.equal(prod1.isActive, false);
    assert.equal(prod1.trackBatchAndExpiry, true);
    assert.equal(prod1.primaryBarcode, `896400-${tag}`);
    assert.equal(prod1.retailMrpPrice, "280.00");
    assert.equal(prod1.wholesalePrice, "260.00");
    await expectErrorCode(() => removeProductUom(ownerSession, prod1.uoms[0].id, META), "VALIDATION_ERROR");

    await updateStorefrontProduct(ownerSession, { id: created.id, productName: "Olper Milk 1L", imageUrl: photo2, isActive: true }, META);
    assert.equal((await inspectStoredObjectHeader(photo1)).exists, false);

    await saveProductUom(ownerSession, { productId: created.id, uomName: "MASTER_CARTON", conversionToBaseQty: "12" }, META);
    await expectErrorCode(() => savePriceTierRule(ownerSession, { productId: created.id, buyerTier: "BUSINESS_RETAILER", standardTierUnitPrice: "220", minSellingFloorPrice: "250" }, META), "VALIDATION_ERROR");
    await savePriceTierRule(ownerSession, { productId: created.id, buyerTier: "BUSINESS_RETAILER", standardTierUnitPrice: "265", minSellingFloorPrice: "250", isActive: true }, META);

    // 2. Short-Expiry + Long-Expiry Batches Coexistence & FEFO Ordering
    const wh = await createQuickWarehouse(ownerSession, { warehouseName: "Main Godown" }, META);
    assert.match(wh.warehouseCode, /^WH-[0-9A-F]{12}$/);
    const shortExp = new Date(Date.now() + 18 * 86_400_000).toISOString().slice(0, 10);
    const longExp = new Date(Date.now() + 240 * 86_400_000).toISOString().slice(0, 10);

    await expectErrorCode(() => receiveSupplyBatch(ownerSession, { warehouseId: wh.id, productId: created.id, batchLotNumber: `LOT-NOEXP-${tag}`, enteredQty: "10" }, META), "VALIDATION_ERROR");
    await expectErrorCode(() => receiveSupplyBatch(ownerSession, { warehouseId: wh.id, productId: created.id, batchLotNumber: `LOT-SHORT-${tag}`, enteredQty: "10", expiryDate: shortExp, printedMrpPrice: "280" }, META), "VALIDATION_ERROR");

    const shortBatch = await receiveSupplyBatch(ownerSession, {
      warehouseId: wh.id,
      productId: created.id,
      batchLotNumber: `LOT-SHORT-${tag}`,
      enteredQty: "1",
      uomName: "MASTER_CARTON",
      expiryDate: shortExp,
      purchaseUnitCost: "220",
      landedUnitCost: "220",
      printedMrpPrice: "280",
      clearanceRate: "245",
      shortExpiryDecision: "ACCEPT_SALEABLE",
      intakeMode: "OPENING_STOCK",
    }, META);
    assert.equal(shortBatch.expiryStatus, "SHORT");
    assert.equal(shortBatch.addedBaseQty, "12.0000");

    await expectErrorCode(() => receiveSupplyBatch(ownerSession, { warehouseId: wh.id, productId: created.id, batchLotNumber: `LOT-SHORT-${tag}`, enteredQty: "5", expiryDate: longExp, printedMrpPrice: "280", intakeMode: "OPENING_STOCK" }, META), "DUPLICATE_RECORD");
    const longBatch = await receiveSupplyBatch(ownerSession, {
      warehouseId: wh.id,
      productId: created.id,
      batchLotNumber: `LOT-LONG-${tag}`,
      enteredQty: "20",
      expiryDate: longExp,
      purchaseUnitCost: "235",
      landedUnitCost: "235",
      printedMrpPrice: "280",
      intakeMode: "OPENING_STOCK",
    }, META);
    assert.equal(longBatch.expiryStatus, "LONG");

    await invalidateTenantTags(alpha.id, ["inventory"]);
    const sfOwner = await getStorefrontInventoryData(ownerSession);
    const sfProd = sfOwner.products.find((p) => p.id === created.id)!;
    assert.equal(sfProd.batches.length, 2);
    assert.equal(sfProd.batches[0].expiryTier, "SHORT");
    assert.equal(sfProd.batches[1].expiryTier, "LONG");
    assert.equal(sfProd.clearancePrice, "245.00");
    assert.equal(sfOwner.kpis.shortExpiryLots, 1);

    const fefo = allocateFefoBatches(
      sfProd.batches.map((b) => ({
        stockBalanceId: b.stockBalanceId,
        warehouseId: b.warehouseId,
        warehouseName: b.warehouseName,
        binCode: b.binCode,
        batchId: b.batchId,
        batchLotNumber: b.batchLotNumber,
        expiryDate: b.expiryDate,
        printedMrpPrice: b.printedMrpPrice,
        availableBaseQty: b.freeAvailableBaseQty,
        isExpiredBlocked: b.isExpiredBlocked,
        isRecalledByPrincipal: false,
        createdAtIso: "2026-01-01",
      })),
      "15",
      true
    );
    assert.equal(fefo.slices[0].batchLotNumber, `LOT-SHORT-${tag}`);
    assert.equal(fefo.slices[0].allocatedBaseQty, "12.0000");
    assert.equal(fefo.slices[1].batchLotNumber, `LOT-LONG-${tag}`);

    await performBatchExpiryAction(ownerSession, { batchId: shortBatch.batchId, action: "BLOCK_EXPIRED" }, META);

    // 3. Role Blindness & Cross-Tenant RLS
    const sfWh = await getStorefrontInventoryData(whSession);
    assert.equal(sfWh.permissions.canViewCost, false);
    assert.equal(sfWh.kpis.inventoryValueRs, null);
    assert.equal(sfWh.products[0].clearancePrice, null);
    assert.equal(sfWh.products[0].priceRules.every((r) => r.minSellingFloorPrice === null), true);

    const sfRival = await getStorefrontInventoryData(rivalSession);
    assert.equal(sfRival.products.length, 0);
    const leaked = await withTenantContext(rival.id, async (tx) => {
      await tx.execute(sql.raw("SET LOCAL ROLE authenticated"));
      const [p, b] = await Promise.all([
        tx.select().from(products).where(eq(products.tenantId, alpha.id)),
        tx.select().from(inventoryBatches).where(eq(inventoryBatches.tenantId, alpha.id)),
      ]);
      return p.length + b.length;
    });
    assert.equal(leaked, 0);

    console.log("INVENTORY_STOREFRONT_VERIFIED");
  } catch (err) {
    runError = err;
  }

  await Promise.all(mediaKeys.map((k) => deleteStoredObject(k).catch(() => undefined)));
  await Promise.all(
    tenantIds.map((tid) =>
      withTenantContext(tid, async (tx) => {
        await tx.delete(journalLines).where(eq(journalLines.tenantId, tid));
        await tx.delete(journalEntries).where(eq(journalEntries.tenantId, tid));
        await tx.delete(chartOfAccounts).where(eq(chartOfAccounts.tenantId, tid));
        await tx.delete(stockBalances).where(eq(stockBalances.tenantId, tid));
        await tx.delete(inventoryBatches).where(eq(inventoryBatches.tenantId, tid));
        await tx.delete(warehouses).where(eq(warehouses.tenantId, tid));
        await tx.delete(priceTierRules).where(eq(priceTierRules.tenantId, tid));
        await tx.delete(productUomConversions).where(eq(productUomConversions.tenantId, tid));
        await tx.delete(products).where(eq(products.tenantId, tid));
      })
    )
  );
  if (tenantIds.length > 0) await db.delete(tenants).where(inArray(tenants.id, tenantIds));
  if (userIds.length > 0) await db.delete(globalUsers).where(inArray(globalUsers.id, userIds));
  await closeDatabaseConnection();

  if (runError) {
    console.error("[Storefront Inventory Verify Failed]", runError);
    process.exit(1);
  }
}

void runVerification();
