import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { closeDatabaseConnection, db, withTenantContext } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { makerCheckerApprovals } from "@/db/schema/02-rbac-and-security";
import { priceTierRules, products, productUomConversions } from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches, stockBalances, stockReservations, warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import {
  customers,
  dispatchLoadSheets,
  posShiftSessions,
  salesInvoices,
  salesOrderLines,
  salesOrders,
} from "@/db/schema/06-customer-schemes-sales";
import { chartOfAccounts, journalEntries, journalLines, paymentCollections } from "@/db/schema/08-finance-roznamcha-gl";
import { hashSecret } from "@/lib/auth/password";
import { ROLE_DEFAULT_PERMISSIONS, type PersonaRoleType } from "@/lib/auth/permissions-catalog";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { getFinanceWorkspaceData } from "@/lib/company/finance/finance-queries";
import { createDispatchLoadSheet, handleDispatchAction } from "@/lib/company/sales/dispatch-fleet-service";
import { handleOrderAction } from "@/lib/company/sales/order-lifecycle-mutations";
import { createSaleOrOrder } from "@/lib/company/sales/pos-order-mutations";
import { closePosShift, openPosShift } from "@/lib/company/sales/pos-shift-service";
import { getPrintableDocumentData } from "@/lib/company/sales/print-document-query";
import { SalesDomainError } from "@/lib/company/sales/sales-types";
import { getShopWorkspaceData } from "@/lib/company/sales/shop-360-query";
import { getSalesWorkspaceData } from "@/lib/company/sales/shop-workspace-queries";
import { transferStockBetweenWarehouses } from "@/lib/company/sales/stock-bucket-ops";

const META = { ipAddress: "127.0.0.1", deviceInfo: "verify-sales-dispatch" };

function makeSession(p: { userId: string; tenantId: string; tenantSlug: string; branchId: string; roleType: PersonaRoleType }): HydratedSessionPayload {
  return {
    userId: p.userId, fullName: p.roleType, email: null, phone: "+923000000000", isPlatformSuperAdmin: false,
    membershipId: p.userId, activeTenantId: p.tenantId, activeTenantSlug: p.tenantSlug, activeTenantTradeName: p.tenantSlug,
    activeBranchId: p.branchId, activeBranchName: "Head Office", roleType: p.roleType, employeeCode: "EMP-1",
    linkedCustomerId: null, linkedSupplierId: null, orderScope: "ANY_CUSTOMER",
    permissions: [...ROLE_DEFAULT_PERMISSIONS[p.roleType]], homeRoute: "/company/sales",
    brandConfig: { displayBrandName: p.tenantSlug, themePrimaryHex: "#2563EB", themeSecondaryHex: "#0F172A", enablePosCounter: true, enableOrderTakerSfa: true, enableB2bRetailerPortal: true, enableB2cEndUserPortal: true },
    availableTenants: [],
  };
}

async function expectErrorCode(fn: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await fn();
    assert.fail(`Expected error ${code} but succeeded.`);
  } catch (err) {
    const ok = (err instanceof SalesDomainError && err.code === code) || (err instanceof AuthError && err.code === code);
    assert.ok(ok, `Expected ${code}, got ${String(err)}`);
  }
}

async function runVerification(): Promise<void> {
  const tag = randomBytes(3).toString("hex").toLowerCase();
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  let runError: unknown = null;

  try {
    const [alpha, rival] = await db
      .insert(tenants)
      .values([
        { slug: `sls-a-${tag}`, legalName: `Sales Alpha ${tag}`, tradeName: `Sales Alpha ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `SA-${tag.toUpperCase()}` },
        { slug: `sls-r-${tag}`, legalName: `Sales Rival ${tag}`, tradeName: `Sales Rival ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `SR-${tag.toUpperCase()}` },
      ])
      .returning();
    tenantIds.push(alpha.id, rival.id);

    const [owner, cashier, booker, vanGuy, driver] = await db
      .insert(globalUsers)
      .values([
        { phone: `+923511${tag}`, fullName: "Sales Owner", passwordHash: hashSecret("Pass@123!") },
        { phone: `+923512${tag}`, fullName: "Desk Cashier", passwordHash: hashSecret("Pass@123!") },
        { phone: `+923513${tag}`, fullName: "Field Booker", passwordHash: hashSecret("Pass@123!") },
        { phone: `+923514${tag}`, fullName: "Van Salesman", passwordHash: hashSecret("Pass@123!") },
        { phone: `+923515${tag}`, fullName: "Route Driver", passwordHash: hashSecret("Pass@123!") },
      ])
      .returning();
    userIds.push(owner.id, cashier.id, booker.id, vanGuy.id, driver.id);

    const [[brA], [brR]] = await Promise.all([
      db.insert(tenantBranches).values({ tenantId: alpha.id, branchCode: "HO-A", branchName: "Alpha HO", city: "Lahore", isHeadOffice: true }).returning(),
      db.insert(tenantBranches).values({ tenantId: rival.id, branchCode: "HO-R", branchName: "Rival HO", city: "Karachi", isHeadOffice: true }).returning(),
    ]);

    await db.insert(tenantMemberships).values([
      { tenantId: alpha.id, globalUserId: owner.id, branchId: brA.id, roleType: "OWNER_CEO", managerOverridePinHash: hashSecret("4829"), isActive: true },
      { tenantId: alpha.id, globalUserId: cashier.id, branchId: brA.id, roleType: "BILLING_OPERATOR_POS", isActive: true },
      { tenantId: alpha.id, globalUserId: booker.id, branchId: brA.id, roleType: "ORDER_TAKER_SFA", isActive: true },
      { tenantId: alpha.id, globalUserId: vanGuy.id, branchId: brA.id, roleType: "VAN_SALESMAN", isActive: true },
      { tenantId: alpha.id, globalUserId: driver.id, branchId: brA.id, roleType: "DELIVERY_DRIVER", isActive: true },
      { tenantId: rival.id, globalUserId: owner.id, branchId: brR.id, roleType: "OWNER_CEO", isActive: true },
    ]);

    const [godown, counterWh, vanWh] = await db
      .insert(warehouses)
      .values([
        { tenantId: alpha.id, branchId: brA.id, warehouseCode: `GD-${tag}`, warehouseName: "Main Godown", warehouseType: "MAIN_GODOWN" },
        { tenantId: alpha.id, branchId: brA.id, warehouseCode: `POS-${tag}`, warehouseName: "Front Counter Store", warehouseType: "RETAIL_POS_STORE" },
        { tenantId: alpha.id, branchId: brA.id, warehouseCode: `VAN-${tag}`, warehouseName: "Sales Van #1", warehouseType: "VAN_VEHICLE", assignedVehicleUserId: vanGuy.id, vehiclePlateNumber: "LEB-7711" },
      ])
      .returning();

    const [prod] = await db
      .insert(products)
      .values({ tenantId: alpha.id, skuCode: `SKU-${tag}`, productName: "Dalda Cooking Oil 1L", baseUom: "PIECE", categoryName: "Cooking Oil", trackBatchAndExpiry: true, isActive: true })
      .returning();

    await db.insert(productUomConversions).values({ tenantId: alpha.id, productId: prod.id, uomName: "MASTER_CARTON", conversionToBaseQty: "12.0000" });
    const todayIso = new Date().toISOString().slice(0, 10);
    await db.insert(priceTierRules).values([
      { tenantId: alpha.id, productId: prod.id, buyerTier: "END_USER_MRP", standardTierUnitPrice: "100.00", minSellingFloorPrice: "100.00", effectiveFrom: todayIso },
      { tenantId: alpha.id, productId: prod.id, buyerTier: "BUSINESS_RETAILER", standardTierUnitPrice: "85.00", minSellingFloorPrice: "80.00", effectiveFrom: todayIso },
    ]);

    const shortExp = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
    const longExp = new Date(Date.now() + 200 * 86_400_000).toISOString().slice(0, 10);
    const [bShort, bLong] = await db
      .insert(inventoryBatches)
      .values([
        { tenantId: alpha.id, productId: prod.id, batchLotNumber: `SHORT-${tag}`, expiryDate: shortExp, purchaseUnitCost: "65.0000", landedUnitCost: "70.0000", printedMrpPrice: "100.00" },
        { tenantId: alpha.id, productId: prod.id, batchLotNumber: `LONG-${tag}`, expiryDate: longExp, purchaseUnitCost: "65.0000", landedUnitCost: "70.0000", printedMrpPrice: "100.00" },
      ])
      .returning();

    await db.insert(stockBalances).values([
      { tenantId: alpha.id, warehouseId: godown.id, productId: prod.id, batchId: bShort.id, ownershipType: "DISTRIBUTOR_OWN", stockBucket: "SALEABLE", quantityInBaseUom: "10.0000" },
      { tenantId: alpha.id, warehouseId: godown.id, productId: prod.id, batchId: bLong.id, ownershipType: "DISTRIBUTOR_OWN", stockBucket: "SALEABLE", quantityInBaseUom: "50.0000" },
    ]);

    const [shopOk, shopLocked] = await db
      .insert(customers)
      .values([
        { tenantId: alpha.id, customerCode: `SH1-${tag}`, shopOrBuyerName: "Al-Madina Mart", phone: `+923521${tag}`, buyerTier: "BUSINESS_RETAILER", allowCreditBilling: true, creditLimitAmount: "5000.00" },
        { tenantId: alpha.id, customerCode: `SH2-${tag}`, shopOrBuyerName: "Locked Kirana", phone: `+923522${tag}`, buyerTier: "BUSINESS_RETAILER", allowCreditBilling: true, creditLimitAmount: "5000.00", hasChequeBounceLock: true },
      ])
      .returning();

    const ownerSession = makeSession({ userId: owner.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "OWNER_CEO" });
    const cashierSession = makeSession({ userId: cashier.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "BILLING_OPERATOR_POS" });
    const bookerSession = makeSession({ userId: booker.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "ORDER_TAKER_SFA" });
    const vanSession = makeSession({ userId: vanGuy.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "VAN_SALESMAN" });
    const driverSession = makeSession({ userId: driver.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "DELIVERY_DRIVER" });
    const rivalSession = makeSession({ userId: owner.id, tenantId: rival.id, tenantSlug: rival.slug, branchId: brR.id, roleType: "OWNER_CEO" });

    // 1. FEFO Internal Stock Transfer: Godown -> Counter (15) & Van (10)
    const tr1 = await transferStockBetweenWarehouses(ownerSession, { fromWarehouseId: godown.id, toWarehouseId: counterWh.id, productId: prod.id, qtyBase: "15" }, META);
    assert.equal(tr1.batchCount, 2); // 10 short + 5 long FEFO
    await transferStockBetweenWarehouses(ownerSession, { fromWarehouseId: godown.id, toWarehouseId: vanWh.id, productId: prod.id, qtyBase: "10" }, META);

    // 2. POS Shift Open + Walk-In Cash Desk Sale (Strict MRP)
    const shift = await openPosShift(cashierSession, { warehouseStoreId: counterWh.id, openingFloatCash: "1000.00" }, META);
    const walkInSale = await createSaleOrOrder(
      cashierSession,
      { mode: "DESK_SALE", isWalkIn: true, warehouseId: counterWh.id, cashPaidAmount: "400.00", lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "4", negotiatedUnitPrice: "85.00" }] },
      META
    );
    assert.equal(walkInSale.netPayableAmount, "400.00"); // Walk-In forced to strict MRP 100 x 4!
    assert.ok(walkInSale.invoiceNumber);

    // 3. Floor MSP Guard & Manager Override PIN
    await expectErrorCode(
      () =>
        createSaleOrOrder(
          cashierSession,
          { mode: "DESK_SALE", customerId: shopOk.id, warehouseId: counterWh.id, cashPaidAmount: "150.00", lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "2", negotiatedUnitPrice: "75.00" }] },
          META
        ),
      "FLOOR_PRICE_BLOCKED"
    );
    const pinSale = await createSaleOrOrder(
      cashierSession,
      { mode: "DESK_SALE", customerId: shopOk.id, warehouseId: counterWh.id, cashPaidAmount: "150.00", managerOverridePin: "4829", lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "2", negotiatedUnitPrice: "75.00" }] },
      META
    );
    assert.equal(pinSale.netPayableAmount, "150.00");

    // 3b. Locked Base Price + Individual Item Discount + Total Bill Discount + Floor Guard
    await expectErrorCode(
      () => createSaleOrOrder(cashierSession, { mode: "DESK_SALE", customerId: shopOk.id, warehouseId: counterWh.id, cashPaidAmount: "153.00", billDiscountType: "PERCENT", billDiscountValue: "10.00", lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "2" }] }, META),
      "FLOOR_PRICE_BLOCKED"
    );
    const discSale = await createSaleOrOrder(
      ownerSession,
      { mode: "DESK_SALE", customerId: shopOk.id, warehouseId: counterWh.id, cashPaidAmount: "162.00", billDiscountType: "FLAT_RS", billDiscountValue: "4.00", lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "2", lineDiscountType: "FLAT_RS", lineDiscountValue: "4.00" }] },
      META
    );
    assert.equal(discSale.netPayableAmount, "162.00");
    const discDoc = await getPrintableDocumentData(ownerSession, { orderId: discSale.orderId });
    assert.equal(discDoc.kind, "ORDER_OR_INVOICE");
    assert.equal(discDoc.lines[0].standardUnitPrice, "85.00");
    assert.equal(discDoc.totals.grossAmount, "170.00");
    assert.equal(discDoc.totals.itemDiscountAmount, "4.00");
    assert.equal(discDoc.totals.billDiscountAmount, "4.00");
    assert.equal(discDoc.totals.discountAmount, "8.00");

    // 4. Order Taker RBAC + Soft-Lock Booking + Bounce Lock Hold + POS Priority Preemption
    await expectErrorCode(
      () => createSaleOrOrder(bookerSession, { mode: "DESK_SALE", customerId: shopOk.id, warehouseId: godown.id, cashPaidAmount: "85.00", lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "1", negotiatedUnitPrice: "85.00" }] }, META),
      "FORBIDDEN"
    );

    const lockedBook = await createSaleOrOrder(
      bookerSession,
      { mode: "BOOK_ORDER", customerId: shopLocked.id, warehouseId: godown.id, lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "2", negotiatedUnitPrice: "85.00" }] },
      META
    );
    assert.equal(lockedBook.creditGateStatus, "HELD_CHEQUE_BOUNCE_LOCK");
    await handleOrderAction(ownerSession, { orderId: lockedBook.orderId, action: "CANCEL_RELEASE" }, META);

    const book1 = await createSaleOrOrder(
      bookerSession,
      { mode: "BOOK_ORDER", customerId: shopOk.id, warehouseId: godown.id, lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "10", negotiatedUnitPrice: "85.00" }] },
      META
    );
    assert.equal(book1.invoiceId, null);
    await handleOrderAction(ownerSession, { orderId: book1.orderId, action: "PREEMPT_SOFT_LOCK", reason: "Urgent counter customer" }, META);

    // 5. Load Sheet -> Gate Dispatch (IN_TRANSIT_GIT) -> Driver RBAC & e-POD + COD
    const book2 = await createSaleOrOrder(
      bookerSession,
      { mode: "BOOK_ORDER", customerId: shopOk.id, warehouseId: godown.id, lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "5", negotiatedUnitPrice: "85.00" }] },
      META
    );
    const ls = await createDispatchLoadSheet(ownerSession, { warehouseId: godown.id, driverUserId: driver.id, orderIds: [book2.orderId], vehiclePlateNumber: "LEB-9012" }, META);
    assert.equal(ls.invoicesCount, 1);

    await handleDispatchAction(ownerSession, { action: "GATE_DISPATCH", loadSheetId: ls.loadSheetId }, META);

    const driverWs = await getSalesWorkspaceData(driverSession);
    assert.equal(driverWs.permissions.isDriverOnly, true);
    assert.equal(driverWs.shops.length, 0);
    assert.equal(driverWs.loadSheets.length, 1);
    const stopInvId = driverWs.loadSheets[0].stops[0].invoiceId;
    await expectErrorCode(
      () => handleDispatchAction(driverSession, { action: "CONFIRM_EPOD", invoiceId: stopInvId, epodMode: "DELIVERED_OTP_VERIFIED", deliveryOtpCode: "1234", codCollectedRs: "425.00" }, META),
      "INVALID_DELIVERY_OTP"
    );
    const [invOtpRow] = await db.select({ otp: salesInvoices.deliveryOtpCode }).from(salesInvoices).where(eq(salesInvoices.id, stopInvId));
    assert.ok(invOtpRow?.otp, "Generated delivery OTP missing after GATE_DISPATCH.");

    await handleDispatchAction(driverSession, { action: "CONFIRM_EPOD", invoiceId: stopInvId, epodMode: "DELIVERED_OTP_VERIFIED", deliveryOtpCode: invOtpRow.otp, codCollectedRs: "425.00" }, META);
    const [codRow] = await db.select().from(paymentCollections).where(and(eq(paymentCollections.tenantId, alpha.id), eq(paymentCollections.collectedByUserId, driver.id)));
    assert.equal(codRow.amountCollected, "425.00");

    // 6. Van Salesman Warehouse Lock + Van Spot Sale
    await expectErrorCode(
      () => createSaleOrOrder(vanSession, { mode: "VAN_SALE", customerId: shopOk.id, warehouseId: godown.id, cashPaidAmount: "85.00", lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "1", negotiatedUnitPrice: "85.00" }] }, META),
      "FORBIDDEN"
    );
    const vanSale = await createSaleOrOrder(
      vanSession,
      { mode: "VAN_SALE", customerId: shopOk.id, warehouseId: vanWh.id, cashPaidAmount: "255.00", lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "3", negotiatedUnitPrice: "85.00" }] },
      META
    );
    assert.equal(vanSale.netPayableAmount, "255.00");

    // 7. Close Shift Z-Report + Shop 360 Query + Balanced GL Trial Balance + RLS
    const closed = await closePosShift(cashierSession, { shiftId: shift.shiftId, physicalCountedCash: "1540.00" }, META);
    assert.equal(closed.varianceRs, "-10.00"); // 1000 float + 400 walkIn + 150 pinSale = 1550 expected

    const shop360 = await getShopWorkspaceData(ownerSession, { customerId: shopOk.id, isWalkIn: false, warehouseId: counterWh.id });
    assert.equal(shop360.shop?.id, shopOk.id);
    assert.ok(shop360.shopInvoices.length >= 3);

    // 7b. Printable Order, Invoice, Load Sheet + Driver & Tenant Guards
    const printOrder = await getPrintableDocumentData(ownerSession, { orderId: book2.orderId });
    assert.equal(printOrder.kind, "ORDER_OR_INVOICE");
    assert.equal(printOrder.lines.length, 1);
    const printInv = await getPrintableDocumentData(ownerSession, { invoiceId: stopInvId });
    assert.equal(printInv.kind, "ORDER_OR_INVOICE");
    assert.ok(printInv.invoiceNumber);
    const printLs = await getPrintableDocumentData(driverSession, { loadSheetId: ls.loadSheetId });
    assert.equal(printLs.kind, "LOAD_SHEET");
    assert.equal(printLs.stops.length, 1);
    assert.equal(printLs.pickingSummary.length, 1);
    await expectErrorCode(() => getPrintableDocumentData(driverSession, { orderId: walkInSale.orderId }), "FORBIDDEN");
    await expectErrorCode(() => getPrintableDocumentData(rivalSession, { orderId: book2.orderId }), "NOT_FOUND");

    const finData = await getFinanceWorkspaceData(ownerSession);
    assert.equal(finData.trialBalance?.isBalanced, true);

    const rivalWs = await getSalesWorkspaceData(rivalSession);
    assert.equal(rivalWs.shops.length, 0);
    assert.equal(rivalWs.orders.length, 0);

    const leaked = await withTenantContext(rival.id, async (tx) => {
      await tx.execute(sql`SET LOCAL ROLE authenticated`);
      return tx.select({ id: salesOrders.id }).from(salesOrders).where(eq(salesOrders.tenantId, alpha.id));
    });
    assert.equal(leaked.length, 0, "RLS leak detected!");

    console.log("SALES_DISPATCH_VERIFIED");
  } catch (err) {
    runError = err;
  } finally {
    if (tenantIds.length > 0) {
      await db.delete(makerCheckerApprovals).where(inArray(makerCheckerApprovals.tenantId, tenantIds));
      await db.delete(paymentCollections).where(inArray(paymentCollections.tenantId, tenantIds));
      await db.delete(journalLines).where(inArray(journalLines.tenantId, tenantIds));
      await db.delete(journalEntries).where(inArray(journalEntries.tenantId, tenantIds));
      await db.delete(chartOfAccounts).where(inArray(chartOfAccounts.tenantId, tenantIds));
      await db.delete(salesInvoices).where(inArray(salesInvoices.tenantId, tenantIds));
      await db.delete(dispatchLoadSheets).where(inArray(dispatchLoadSheets.tenantId, tenantIds));
      await db.delete(posShiftSessions).where(inArray(posShiftSessions.tenantId, tenantIds));
      await db.delete(stockReservations).where(inArray(stockReservations.tenantId, tenantIds));
      await db.delete(salesOrderLines).where(inArray(salesOrderLines.tenantId, tenantIds));
      await db.delete(salesOrders).where(inArray(salesOrders.tenantId, tenantIds));
      await db.delete(stockBalances).where(inArray(stockBalances.tenantId, tenantIds));
      await db.delete(inventoryBatches).where(inArray(inventoryBatches.tenantId, tenantIds));
      await db.delete(priceTierRules).where(inArray(priceTierRules.tenantId, tenantIds));
      await db.delete(productUomConversions).where(inArray(productUomConversions.tenantId, tenantIds));
      await db.delete(products).where(inArray(products.tenantId, tenantIds));
      await db.delete(customers).where(inArray(customers.tenantId, tenantIds));
      await db.delete(warehouses).where(inArray(warehouses.tenantId, tenantIds));
      await db.delete(tenantMemberships).where(inArray(tenantMemberships.tenantId, tenantIds));
      await db.delete(tenantBranches).where(inArray(tenantBranches.tenantId, tenantIds));
      await db.delete(tenants).where(inArray(tenants.id, tenantIds));
    }
    if (userIds.length > 0) {
      await db.delete(globalUsers).where(inArray(globalUsers.id, userIds));
    }
    await closeDatabaseConnection();
  }

  if (runError) {
    console.error("SALES_DISPATCH_VERIFY_FAILED:", runError);
    process.exit(1);
  }
}

void runVerification();
