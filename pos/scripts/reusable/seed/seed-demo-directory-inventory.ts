import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { products } from "@/db/schema/03-catalog-uom-pricing";
import { stockBalances } from "@/db/schema/04-warehouse-fefo-depot";
import { customers, routeBeats } from "@/db/schema/06-customer-schemes-sales";
import { returnableAssetLedgers } from "@/db/schema/08-finance-roznamcha-gl";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { receiveSupplyBatch } from "@/lib/company/inventory/batch-stock-service";
import { createStorefrontProduct, saveProductUom } from "@/lib/company/inventory/catalog-service";
import { transferStockBetweenWarehouses } from "@/lib/company/sales/stock-bucket-ops";
import { DEMO_PRODUCTS } from "./seed-demo-catalog-data";
import { DEMO_BEATS, DEMO_CONSUMERS, DEMO_TRADE_SHOPS } from "./seed-demo-directory-data";
import { ensureAllBuyerTierPrices, seedBrandingStaffRbac, seedWarehousesAndSuppliers } from "./seed-demo-setup-rbac";
import { downloadAndUploadSeedMedia } from "./seed-media-helper";

const META = { ipAddress: "127.0.0.1", deviceInfo: "seed-full-demo" };

function daysFromTodayYmd(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export interface DirectoryInventoryContext {
  mainGodownId: string;
  counterStoreId: string;
  vanWarehouseId: string;
  productByName: Map<string, string>;
  shopByCode: Map<string, string>;
  beatByCode: Map<string, string>;
  uploadedMediaCount: number;
}

export async function seedDirectoryAndInventory(
  session: HydratedSessionPayload,
  userByEmail: Map<string, string>,
  headBranchId: string
): Promise<DirectoryInventoryContext> {
  const tenantId = session.activeTenantId;
  let uploadedMediaCount = await seedBrandingStaffRbac(session, userByEmail);
  const vanUserId = userByEmail.get("vansales@almeezan.test") ?? null;
  const sfaUserId = userByEmail.get("sfa@almeezan.test") ?? null;
  const driverUserId = userByEmail.get("driver@almeezan.test") ?? null;

  const { mainGodownId, counterStoreId, vanWarehouseId, brandMap } = await seedWarehousesAndSuppliers(tenantId, headBranchId, vanUserId);

  const existingProducts = await withTenantContext(tenantId, (tx) =>
    tx.select({ id: products.id, productName: products.productName, imageUrl: products.imageUrl }).from(products).where(eq(products.tenantId, tenantId))
  );
  const prodByName = new Map(existingProducts.map((p) => [p.productName, p]));
  const productByName = new Map<string, string>();

  for (const spec of DEMO_PRODUCTS) {
    const existing = prodByName.get(spec.productName);
    const imgRes = await downloadAndUploadSeedMedia({
      session, category: "PRODUCT", candidateUrls: spec.imageUrls, existingKey: existing?.imageUrl,
    });
    if (imgRes.uploaded) uploadedMediaCount += 1;

    if (existing) {
      productByName.set(spec.productName, existing.id);
      await ensureAllBuyerTierPrices(tenantId, existing.id, spec);
      if (existing.imageUrl !== imgRes.objectKey) {
        await withTenantContext(tenantId, (tx) => tx.update(products).set({ imageUrl: imgRes.objectKey }).where(eq(products.id, existing.id)));
      }
      if (spec.batches.length > 0) {
        const curMain = await withTenantContext(tenantId, async (tx) => {
          const rows = await tx.select({ q: stockBalances.quantityInBaseUom }).from(stockBalances)
            .where(and(eq(stockBalances.tenantId, tenantId), eq(stockBalances.warehouseId, mainGodownId), eq(stockBalances.productId, existing.id), eq(stockBalances.stockBucket, "SALEABLE")));
          return rows.reduce((acc, r) => acc + Number(r.q), 0);
        });
        if (curMain < 60) {
          const refBat = spec.batches[spec.batches.length - 1];
          await receiveSupplyBatch(session, {
            warehouseId: mainGodownId, productId: existing.id, batchLotNumber: `${refBat.lot}-R${Date.now().toString().slice(-5)}`,
            uomName: spec.baseUom, enteredQty: "240",
            expiryDate: spec.trackExpiry ? daysFromTodayYmd(240) : null,
            printedMrpPrice: spec.mrp, purchaseUnitCost: spec.cost, landedUnitCost: spec.cost,
            clearanceRate: "", shortExpiryDecision: "NORMAL", intakeMode: "OPENING_STOCK",
          }, META);
        }
      }
      continue;
    }

    const created = await createStorefrontProduct(session, {
      productName: spec.productName, categoryName: spec.categoryName,
      brandDivisionId: brandMap.get(spec.brandName) ?? null, baseUom: spec.baseUom,
      primaryBarcode: spec.barcode, retailMrpPrice: spec.mrp, wholesalePrice: spec.wholesale,
      trackBatchAndExpiry: spec.trackExpiry, minShelfLifePolicyDays: spec.policyDays,
      imageUrl: imgRes.objectKey, isActive: true,
    }, META);
    productByName.set(spec.productName, created.id);
    await ensureAllBuyerTierPrices(tenantId, created.id, spec);

    if (spec.isReturnable) {
      await withTenantContext(tenantId, (tx) => tx.update(products).set({ isReturnableEmptyAsset: true }).where(eq(products.id, created.id)));
    }
    if (spec.boxFactor) await saveProductUom(session, { productId: created.id, uomName: "INNER_BOX", conversionToBaseQty: spec.boxFactor }, META);
    if (spec.cartonFactor) await saveProductUom(session, { productId: created.id, uomName: "MASTER_CARTON", conversionToBaseQty: spec.cartonFactor }, META);

    for (const bat of spec.batches) {
      await receiveSupplyBatch(session, {
        warehouseId: mainGodownId, productId: created.id, batchLotNumber: bat.lot,
        uomName: spec.baseUom, enteredQty: bat.qty,
        expiryDate: bat.daysLeft !== null ? daysFromTodayYmd(bat.daysLeft) : null,
        printedMrpPrice: spec.mrp, purchaseUnitCost: spec.cost, landedUnitCost: spec.cost,
        clearanceRate: bat.clearance ?? "", shortExpiryDecision: bat.shortDecision ?? "NORMAL", intakeMode: "OPENING_STOCK",
      }, META);
    }
  }

  const coreStockNames = [
    "Dalda Fortified Cooking Oil 1L Pouch",
    "Olper's Full Cream Milk 1000ml",
    "Tapal Danedar Black Tea 450g Pack",
    "Surf Excel Matic Liquid Detergent 1L",
    "Nestle Pure Life Mineral Water 1.5L (6-Pack)",
    "Guard Supreme Basmati Rice 5kg Bag",
  ];
  for (const name of coreStockNames) {
    const pid = productByName.get(name);
    if (!pid) continue;
    for (const dest of [
      { id: counterStoreId, qty: "24", note: "Initial counter shelf restock" },
      { id: vanWarehouseId, qty: "24", note: "Initial van LEB-9041 load" },
    ]) {
      const hasStock = await withTenantContext(tenantId, async (tx) => {
        const rows = await tx.select({ q: stockBalances.quantityInBaseUom }).from(stockBalances)
          .where(and(eq(stockBalances.tenantId, tenantId), eq(stockBalances.warehouseId, dest.id), eq(stockBalances.productId, pid), eq(stockBalances.stockBucket, "SALEABLE")));
        return rows.reduce((acc, r) => acc + Number(r.q), 0) >= 12;
      });
      if (!hasStock) {
        await transferStockBetweenWarehouses(session, { fromWarehouseId: mainGodownId, toWarehouseId: dest.id, productId: pid, qtyBase: dest.qty, notes: dest.note }, META).catch(() => undefined);
      }
    }
  }

  const beatByCode = new Map<string, string>();
  await withTenantContext(tenantId, async (tx) => {
    for (const b of DEMO_BEATS) {
      const [ex] = await tx.select({ id: routeBeats.id }).from(routeBeats).where(and(eq(routeBeats.tenantId, tenantId), eq(routeBeats.beatCode, b.beatCode))).limit(1);
      if (ex) {
        beatByCode.set(b.beatCode, ex.id);
      } else {
        const [ins] = await tx.insert(routeBeats).values({
          tenantId, branchId: headBranchId, beatCode: b.beatCode, beatName: b.beatName,
          cityOrZone: b.cityOrZone, territoryName: b.territoryName, scheduledDayOfWeek: b.scheduledDayOfWeek,
          assignedOrderTakerUserId: sfaUserId, assignedDriverUserId: driverUserId, isActive: true,
        }).returning({ id: routeBeats.id });
        beatByCode.set(b.beatCode, ins.id);
      }
    }
  });

  const shopByCode = new Map<string, string>();
  for (const s of DEMO_TRADE_SHOPS) {
    const existing = await withTenantContext(tenantId, (tx) =>
      tx.select({ id: customers.id, shopPhotoUrl: customers.shopPhotoUrl }).from(customers).where(and(eq(customers.tenantId, tenantId), eq(customers.customerCode, s.code))).limit(1)
    );
    const imgRes = await downloadAndUploadSeedMedia({ session, category: "CUSTOMER_PHOTO", candidateUrls: s.imageUrls, existingKey: existing[0]?.shopPhotoUrl });
    if (imgRes.uploaded) uploadedMediaCount += 1;

    await withTenantContext(tenantId, async (tx) => {
      if (existing[0]) {
        shopByCode.set(s.code, existing[0].id);
        await tx.update(customers).set({
          ownerContactName: s.ownerName, whatsappPhone: s.whatsapp, address: s.address,
          assignedRouteBeatId: beatByCode.get(s.beatCode) ?? null, channelType: s.channelType,
          creditLimitAmount: s.creditLimit, creditAgingLimitDays: s.agingDays, maxOpenUnpaidBills: s.maxOpenBills,
          allowCreditBilling: s.allowCredit, shopPhotoUrl: imgRes.objectKey,
        }).where(eq(customers.id, existing[0].id));
      } else {
        const [ins] = await tx.insert(customers).values({
          tenantId, customerCode: s.code, shopOrBuyerName: s.name, ownerContactName: s.ownerName,
          phone: s.phone, whatsappPhone: s.whatsapp, buyerTier: s.tier, channelType: s.channelType,
          assignedRouteBeatId: beatByCode.get(s.beatCode) ?? null, address: s.address,
          allowCreditBilling: s.allowCredit, creditLimitAmount: s.creditLimit,
          creditAgingLimitDays: s.agingDays, maxOpenUnpaidBills: s.maxOpenBills,
          shopPhotoUrl: imgRes.objectKey, isVerifiedActive: true,
        }).returning({ id: customers.id });
        shopByCode.set(s.code, ins.id);
      }
    });
  }

  for (const c of DEMO_CONSUMERS) {
    const existing = await withTenantContext(tenantId, (tx) =>
      tx.select({ id: customers.id, shopPhotoUrl: customers.shopPhotoUrl }).from(customers).where(and(eq(customers.tenantId, tenantId), eq(customers.customerCode, c.code))).limit(1)
    );
    const imgRes = await downloadAndUploadSeedMedia({ session, category: "CUSTOMER_PHOTO", candidateUrls: c.imageUrls, existingKey: existing[0]?.shopPhotoUrl });
    if (imgRes.uploaded) uploadedMediaCount += 1;

    await withTenantContext(tenantId, async (tx) => {
      if (existing[0]) {
        await tx.update(customers).set({ address: c.address, buyerTier: c.tier, loyaltyPointsBalance: c.loyaltyPoints, shopPhotoUrl: imgRes.objectKey }).where(eq(customers.id, existing[0].id));
      } else {
        await tx.insert(customers).values({
          tenantId, customerCode: c.code, shopOrBuyerName: c.name, phone: c.phone, buyerTier: c.tier,
          address: c.address, allowCreditBilling: false, creditLimitAmount: "0.00",
          loyaltyPointsBalance: c.loyaltyPoints, shopPhotoUrl: imgRes.objectKey, isVerifiedActive: true,
        });
      }
    });
  }

  const crateProductId = productByName.get("Returnable Beverage Plastic Crate (24-Slot)");
  if (crateProductId) {
    await withTenantContext(tenantId, async (tx) => {
      for (const cs of [
        { code: "CUST-B2B-001", issued: "24.00", returned: "14.00", bal: "10.00", dep: "5000.00" },
        { code: "SHP-WHL-002", issued: "60.00", returned: "42.00", bal: "18.00", dep: "9000.00" },
        { code: "SHP-RET-005", issued: "30.00", returned: "22.00", bal: "8.00", dep: "4000.00" },
      ]) {
        const cid = shopByCode.get(cs.code);
        if (!cid) continue;
        const [ex] = await tx.select({ id: returnableAssetLedgers.id }).from(returnableAssetLedgers)
          .where(and(eq(returnableAssetLedgers.tenantId, tenantId), eq(returnableAssetLedgers.customerId, cid), eq(returnableAssetLedgers.returnableProductId, crateProductId))).limit(1);
        if (!ex) {
          await tx.insert(returnableAssetLedgers).values({
            tenantId, customerId: cid, returnableProductId: crateProductId,
            totalQtyIssued: cs.issued, totalQtyReturned: cs.returned, runningUnreturnedBalance: cs.bal, securityDepositHeldRs: cs.dep,
          });
        }
      }
    });
  }

  return { mainGodownId, counterStoreId, vanWarehouseId, productByName, shopByCode, beatByCode, uploadedMediaCount };
}
