import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { closeDatabaseConnection, db, withTenantContext } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { priceTierRules, products, productUomConversions } from "@/db/schema/03-catalog-uom-pricing";
import { hashSecret } from "@/lib/auth/password";
import { ROLE_DEFAULT_PERMISSIONS } from "@/lib/auth/permissions-catalog";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { buildBrandThemeSummary } from "@/lib/auth/session-queries";
import { allocateFefoBatches } from "@/lib/core-engine/fefo-allocator";
import { allocateRemainderPaisa, computeWeightedAvgScale4, fromCents, fromScale4, toCents, toScale4 } from "@/lib/core-engine/money";
import { formatBaseQtyBreakdown } from "@/lib/core-engine/uom-engine";
import { createProduct, deleteProductUom, updateProduct, upsertProductUom } from "@/lib/company/inventory/catalog-mutations";
import { upsertPriceTierRule } from "@/lib/company/inventory/catalog-pricing-mutations";
import { getCatalogTabData, lookupBarcodeAcrossCatalog } from "@/lib/company/inventory/catalog-queries";
import { getInitialStockTabData } from "@/lib/company/inventory/wms-queries";
import { confirmMediaUpload, presignMediaUpload } from "@/lib/storage/media-service";
import { deleteStoredObject, inspectStoredObjectHeader, isS3StorageConfigured, resolveLocalUploadPath } from "@/lib/storage/s3-storage";

const META = { ipAddress: "127.0.0.1", deviceInfo: "verify-inventory-slice1" };
const VALID_WEBP = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);

function makeSession(p: {
  userId: string;
  tenantId: string;
  tenantSlug: string;
  branchId: string;
  roleType: HydratedSessionPayload["roleType"];
}): HydratedSessionPayload {
  return {
    userId: p.userId,
    fullName: p.roleType,
    roleType: p.roleType,
    permissions: [...ROLE_DEFAULT_PERMISSIONS[p.roleType]],
    membershipId: p.userId,
    email: null,
    phone: "+923999000123",
    isPlatformSuperAdmin: false,
    activeTenantId: p.tenantId,
    activeTenantSlug: p.tenantSlug,
    activeTenantTradeName: p.tenantSlug,
    activeBranchId: p.branchId,
    activeBranchName: "HO",
    employeeCode: null,
    linkedCustomerId: null,
    linkedSupplierId: null,
    orderScope: "ANY_CUSTOMER",
    homeRoute: "/company/inventory",
    brandConfig: buildBrandThemeSummary(null, p.tenantSlug),
    availableTenants: [],
  };
}

async function expectCode(fn: () => Promise<unknown>, expectedCode: string): Promise<void> {
  let caught: unknown = null;
  try {
    await fn();
  } catch (err) {
    caught = err;
  }
  const actual = caught && typeof caught === "object" && "code" in caught ? (caught as { code?: string }).code : String(caught);
  assert.equal(actual, expectedCode, `Expected "${expectedCode}", got "${String(actual)}"`);
}

async function putTestProductPhoto(session: HydratedSessionPayload, createdKeys: string[]): Promise<string> {
  const presign = await presignMediaUpload(session, { category: "PRODUCT", mimeType: "image/webp", fileSizeBytes: VALID_WEBP.length });
  createdKeys.push(presign.objectKey);
  if (isS3StorageConfigured()) {
    const res = await fetch(presign.uploadUrl, { method: "PUT", headers: { "Content-Type": "image/webp" }, body: new Uint8Array(VALID_WEBP) });
    assert(res.ok, `R2 PUT failed: ${res.status}`);
  } else {
    const fp = resolveLocalUploadPath(presign.objectKey);
    await fs.mkdir(path.dirname(fp), { recursive: true });
    await fs.writeFile(fp, VALID_WEBP);
  }
  const receipt = await confirmMediaUpload(session, { objectKey: presign.objectKey, confirmToken: presign.confirmToken }, META);
  return receipt.objectKey;
}

async function runSlice1Verification(): Promise<void> {
  // 1. Pure Core Engine deterministic math checks
  assert.equal(fromScale4(computeWeightedAvgScale4(toScale4("10"), toScale4("100"), toScale4("10"), toScale4("120"))), "110.0000");
  const alloc = allocateRemainderPaisa(toCents("100.00"), [BigInt(1), BigInt(1), BigInt(1)]);
  assert.equal(fromCents(alloc.reduce((a, b) => a + b, BigInt(0))), "100.00");
  assert.equal(formatBaseQtyBreakdown("148", [{ uomName: "MASTER_CARTON", conversionToBaseQty: "12.0000" }, { uomName: "PIECE", conversionToBaseQty: "1.0000" }]), "12 Ctn + 4 Pc");
  const fefo = allocateFefoBatches([
    { stockBalanceId: "1", warehouseId: "w", warehouseName: "HO", binCode: null, batchId: "b2", batchLotNumber: "L2", expiryDate: "2027-06-01", printedMrpPrice: "100.00", availableBaseQty: "10.0000", isExpiredBlocked: false, isRecalledByPrincipal: false, createdAtIso: "2026-01-01" },
    { stockBalanceId: "2", warehouseId: "w", warehouseName: "HO", binCode: null, batchId: "b1", batchLotNumber: "L1", expiryDate: "2026-12-01", printedMrpPrice: "95.00", availableBaseQty: "6.0000", isExpiredBlocked: false, isRecalledByPrincipal: false, createdAtIso: "2026-01-02" },
  ], "8", true);
  assert.equal(fefo.slices[0].batchLotNumber, "L1");
  assert.equal(fefo.hasMultipleMrps, true);

  const tag = randomBytes(3).toString("hex").toLowerCase();
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const createdKeys: string[] = [];
  let runError: unknown = null;

  try {
    const [alpha, rival] = await db.insert(tenants).values([
      { slug: `inv-a-${tag}`, legalName: `Inv Alpha ${tag}`, tradeName: `Inv Alpha ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `IA-${tag.toUpperCase()}` },
      { slug: `inv-r-${tag}`, legalName: `Inv Rival ${tag}`, tradeName: `Inv Rival ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `IR-${tag.toUpperCase()}` },
    ]).returning();
    tenantIds.push(alpha.id, rival.id);

    const [owner, whMgr] = await db.insert(globalUsers).values([
      { phone: `+923811${tag}`, fullName: "Inv Owner", passwordHash: hashSecret("Pass@123!") },
      { phone: `+923812${tag}`, fullName: "Inv WH Mgr", passwordHash: hashSecret("Pass@123!") },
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

    // 2. Create Product (locked CSPRNG SKU, default false checkboxes, 1-step barcode + MRP + wholesale pricing, R2 photo)
    const [photo1, photo2] = await Promise.all([putTestProductPhoto(ownerSession, createdKeys), putTestProductPhoto(ownerSession, createdKeys)]);
    await expectCode(
      () => createProduct(ownerSession, { productName: "Bad Price SKU", quickRetailMrpPrice: "100.00", quickWholesalePrice: "150.00" }, META),
      "VALIDATION_ERROR"
    );
    const created = await createProduct(
      ownerSession,
      {
        skuCode: "SPOOFED-SKU",
        productName: "Tapal Danedar 900g",
        categoryName: "Tea",
        primaryBarcode: `896001-${tag}`,
        quickRetailMrpPrice: "1250.00",
        quickWholesalePrice: "1100.00",
        imageUrl: photo1,
      },
      META
    );
    assert.match(created.skuCode, /^SKU-[0-9A-F]{12}$/);
    await expectCode(
      () => createProduct(ownerSession, { productName: "Dup Barcode SKU", primaryBarcode: `896001-${tag}` }, META),
      "DUPLICATE_RECORD"
    );

    const catAfterCreate = await getCatalogTabData(ownerSession);
    const pRow = catAfterCreate.products.find((p) => p.id === created.id)!;
    assert.equal(pRow.isActive, false);
    assert.equal(pRow.trackBatchAndExpiry, false);
    assert.equal(pRow.uoms[0].isBaseUomLocked, true);
    assert.equal(pRow.primaryBarcode, `896001-${tag}`);
    assert.equal(pRow.latestMrpPrice, "1250.00");
    assert.equal(pRow.latestWholesalePrice, "1100.00");

    await expectCode(() => deleteProductUom(ownerSession, pRow.uoms[0].id, META), "VALIDATION_ERROR");

    await updateProduct(ownerSession, { id: created.id, productName: "Tapal Danedar 900g", imageUrl: photo2, isActive: true }, META);
    assert.equal((await inspectStoredObjectHeader(photo1)).exists, false, "Replaced product photo must delete from R2");

    await upsertProductUom(ownerSession, { productId: created.id, uomName: "MASTER_CARTON", conversionToBaseQty: "24", barcodeEanUpc: `896100-${tag}`, isDefaultWholesaleUom: true }, META);
    const bcHits = await lookupBarcodeAcrossCatalog(ownerSession, `896100-${tag}`);
    assert.equal(bcHits.length, 1);
    assert.equal(bcHits[0].uomName, "MASTER_CARTON");

    await expectCode(() => upsertPriceTierRule(ownerSession, { productId: created.id, buyerTier: "BUSINESS_RETAILER", standardTierUnitPrice: "80", minSellingFloorPrice: "90" }, META), "VALIDATION_ERROR");
    await upsertPriceTierRule(ownerSession, { productId: created.id, buyerTier: "BUSINESS_RETAILER", standardTierUnitPrice: "100", minSellingFloorPrice: "90", isActive: true }, META);

    // 3. Warehouse Manager Cost/Floor Blindness + Tab 1 SSR Payload Check
    const whCatalog = await getCatalogTabData(whSession);
    assert.equal(whCatalog.priceTierRules.every((r) => r.minSellingFloorPrice === null), true);
    const whStockTab = await getInitialStockTabData(whSession);
    assert.equal(whStockTab.kpis.totalSaleableValueRs, null);
    assert.equal(whStockTab.permissions.canViewCost, false);

    // 4. Cross-Tenant RLS Isolation Check
    const rivalCatalog = await getCatalogTabData(rivalSession);
    assert.equal(rivalCatalog.products.length, 0);
    const leaked = await withTenantContext(rival.id, async (tx) => {
      await tx.execute(sql.raw("SET LOCAL ROLE authenticated"));
      const [pRows, uRows, rRows] = await Promise.all([
        tx.select().from(products).where(eq(products.tenantId, alpha.id)),
        tx.select().from(productUomConversions).where(eq(productUomConversions.tenantId, alpha.id)),
        tx.select().from(priceTierRules).where(eq(priceTierRules.tenantId, alpha.id)),
      ]);
      return pRows.length + uRows.length + rRows.length;
    });
    assert.equal(leaked, 0, "Rival leaked Alpha Slice 1 catalog rows!");

    console.log("INVENTORY_SLICE1_VERIFIED");
  } catch (err) {
    runError = err;
  }

  await Promise.all(createdKeys.map((k) => deleteStoredObject(k).catch(() => undefined)));
  await Promise.all(
    tenantIds.map((tid) =>
      withTenantContext(tid, async (tx) => {
        await tx.delete(priceTierRules).where(eq(priceTierRules.tenantId, tid));
        await tx.delete(productUomConversions).where(eq(productUomConversions.tenantId, tid));
        await tx.delete(products).where(eq(products.tenantId, tid));
        await tx.delete(immutableAuditLogs).where(eq(immutableAuditLogs.tenantId, tid));
      })
    )
  );
  if (tenantIds.length > 0) await db.delete(tenants).where(inArray(tenants.id, tenantIds));
  if (userIds.length > 0) await db.delete(globalUsers).where(inArray(globalUsers.id, userIds));
  await closeDatabaseConnection();

  if (runError) {
    console.error("[Inventory Slice 1 Failed]", runError);
    process.exit(1);
  }
}

void runSlice1Verification();
