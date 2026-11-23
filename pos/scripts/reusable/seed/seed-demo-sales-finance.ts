import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { inventoryBatches } from "@/db/schema/04-warehouse-fefo-depot";
import { customers, dispatchLoadSheets, posShiftSessions, salesInvoices } from "@/db/schema/06-customer-schemes-sales";
import { customerClaimLines, customerClaimsRma } from "@/db/schema/07-bidirectional-claims";
import { postDatedChequeVault } from "@/db/schema/08-finance-roznamcha-gl";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { recordOperationalExpense, submitEodCashHandover, transitionPdcCheque } from "@/lib/company/finance/finance-mutations";
import { recordCustomerCollection } from "@/lib/company/finance/khata-mutations";
import { createDispatchLoadSheet, handleDispatchAction } from "@/lib/company/sales/dispatch-fleet-service";
import { createSaleOrOrder } from "@/lib/company/sales/pos-order-mutations";
import { closePosShift, openPosShift } from "@/lib/company/sales/pos-shift-service";
import { dispatchNotification } from "@/lib/notifications/dispatch";
import { SPECIAL_MEDIA_URLS } from "./seed-demo-catalog-data";
import type { DirectoryInventoryContext } from "./seed-demo-directory-inventory";
import { downloadAndUploadSeedMedia } from "./seed-media-helper";

const META = { ipAddress: "127.0.0.1", deviceInfo: "seed-full-demo" };

function ymdOffset(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export async function seedSalesDispatchAndFinance(params: {
  ownerSession: HydratedSessionPayload;
  vanSession: HydratedSessionPayload;
  driverUserId: string;
  vanUserId: string;
  ctx: DirectoryInventoryContext;
}): Promise<{ uploadedMediaCount: number; seededTransactions: boolean }> {
  const { ownerSession, vanSession, driverUserId, vanUserId, ctx } = params;
  const tenantId = ownerSession.activeTenantId;
  let uploadedMediaCount = 0;

  const alreadySeeded = await withTenantContext(tenantId, async (tx) => {
    const [sheets, pdcs] = await Promise.all([
      tx.select({ id: dispatchLoadSheets.id }).from(dispatchLoadSheets).where(eq(dispatchLoadSheets.tenantId, tenantId)).limit(3),
      tx.select({ id: postDatedChequeVault.id }).from(postDatedChequeVault).where(eq(postDatedChequeVault.tenantId, tenantId)).limit(4),
    ]);
    return sheets.length >= 3 && pdcs.length >= 4;
  });

  if (alreadySeeded) {
    return { uploadedMediaCount: 0, seededTransactions: false };
  }

  const pOil = ctx.productByName.get("Dalda Fortified Cooking Oil 1L Pouch")!;
  const pMilk = ctx.productByName.get("Olper's Full Cream Milk 1000ml")!;
  const pTea = ctx.productByName.get("Tapal Danedar Black Tea 450g Pack")!;
  const pSurf = ctx.productByName.get("Surf Excel Matic Liquid Detergent 1L")!;
  const pWater = ctx.productByName.get("Nestle Pure Life Mineral Water 1.5L (6-Pack)")!;
  const pRice = ctx.productByName.get("Guard Supreme Basmati Rice 5kg Bag")!;

  const shNadeem = ctx.shopByCode.get("CUST-B2B-001")!;
  const shFatah = ctx.shopByCode.get("SHP-WHL-002")!;
  const shMadina = ctx.shopByCode.get("SHP-SUB-003")!;
  const shBismillah = ctx.shopByCode.get("SHP-RET-004")!;
  const shMetro = ctx.shopByCode.get("SHP-RET-005")!;
  const shOverdue = ctx.shopByCode.get("SHP-RET-006")!;
  const shBounced = ctx.shopByCode.get("SHP-BND-007")!;
  const shCashOnly = ctx.shopByCode.get("SHP-INS-008")!;

  // 1. Historical closed shift + Today's active open POS shift
  const hasOpenShift = await withTenantContext(tenantId, async (tx) => {
    const rows = await tx.select({ id: posShiftSessions.id }).from(posShiftSessions).where(and(eq(posShiftSessions.tenantId, tenantId), eq(posShiftSessions.isClosed, false))).limit(1);
    return rows.length > 0;
  });
  if (!hasOpenShift) {
    const closedShift = await openPosShift(ownerSession, { warehouseStoreId: ctx.counterStoreId, openingFloatCash: "10000.00" }, META);
    await closePosShift(ownerSession, { shiftId: closedShift.shiftId, physicalCountedCash: "9950.00" }, META);
    await openPosShift(ownerSession, { warehouseStoreId: ctx.counterStoreId, openingFloatCash: "15000.00" }, META);
  }

  // 2. Desk Counter Sales (Walk-In Cash, Cash-Only HORECA Split, B2B Partial Credit, Overdue B2B Credit)
  await createSaleOrOrder(ownerSession, {
    mode: "DESK_SALE", isWalkIn: true, warehouseId: ctx.counterStoreId,
    cashPaidAmount: "1840.00", cardOrQrPaidAmount: "0.00",
    lines: [
      { productId: pOil, orderedUom: "PIECE", orderedQty: 2, negotiatedUnitPrice: "540.00" },
      { productId: pMilk, orderedUom: "PIECE", orderedQty: 1, negotiatedUnitPrice: "280.00" },
      { productId: pWater, orderedUom: "PIECE", orderedQty: 1, negotiatedUnitPrice: "480.00" },
    ],
  }, META);

  await createSaleOrOrder(ownerSession, {
    mode: "DESK_SALE", isWalkIn: false, customerId: shCashOnly, warehouseId: ctx.mainGodownId,
    cashPaidAmount: "5000.00", cardOrQrPaidAmount: "4900.00",
    lines: [{ productId: pOil, orderedUom: "PIECE", orderedQty: 20, negotiatedUnitPrice: "495.00" }],
  }, META);

  const nadeemDesk = await createSaleOrOrder(ownerSession, {
    mode: "DESK_SALE", isWalkIn: false, customerId: shNadeem, warehouseId: ctx.mainGodownId,
    cashPaidAmount: "5000.00", cardOrQrPaidAmount: "2000.00",
    lines: [
      { productId: pTea, orderedUom: "PIECE", orderedQty: 24, negotiatedUnitPrice: "675.00" },
      { productId: pMilk, orderedUom: "PIECE", orderedQty: 20, negotiatedUnitPrice: "258.00" },
    ],
  }, META);

  // Overdue bill for Rehman Provision (backdate invoiceDate 22 days > 10d aging limit)
  const existingInvCusts = await withTenantContext(tenantId, async (tx) => {
    const rows = await tx.select({ cid: salesInvoices.customerId }).from(salesInvoices).where(eq(salesInvoices.tenantId, tenantId));
    return new Set(rows.map((r) => r.cid));
  });
  if (!existingInvCusts.has(shOverdue)) {
    const overdueSale = await createSaleOrOrder(ownerSession, {
      mode: "DESK_SALE", isWalkIn: false, customerId: shOverdue, warehouseId: ctx.mainGodownId,
      cashPaidAmount: "2000.00", cardOrQrPaidAmount: "0.00", managerOverridePin: "1234",
      lines: [
        { productId: pRice, orderedUom: "PIECE", orderedQty: 10, negotiatedUnitPrice: "1740.00" },
        { productId: pSurf, orderedUom: "PIECE", orderedQty: 15, negotiatedUnitPrice: "640.00" },
      ],
    }, META);
    if (overdueSale.invoiceId) {
      await withTenantContext(tenantId, (tx) =>
        tx.update(salesInvoices).set({ invoiceDate: ymdOffset(-22) }).where(eq(salesInvoices.id, overdueSale.invoiceId!))
      );
    }
  }

  // Credit sale for City Corner Traders (then bounce a cheque on them!)
  if (!existingInvCusts.has(shBounced)) {
    await createSaleOrOrder(ownerSession, {
      mode: "DESK_SALE", isWalkIn: false, customerId: shBounced, warehouseId: ctx.mainGodownId,
      cashPaidAmount: "0.00", cardOrQrPaidAmount: "0.00", managerOverridePin: "1234",
      lines: [
        { productId: pOil, orderedUom: "MASTER_CARTON", orderedQty: 4, negotiatedUnitPrice: "495.00" },
        { productId: pTea, orderedUom: "MASTER_CARTON", orderedQty: 2, negotiatedUnitPrice: "675.00" },
      ],
    }, META);
  }

  // High utilization credit sale for Bismillah Mart (~82% of Rs 90,000 limit)
  if (!existingInvCusts.has(shBismillah)) {
    await createSaleOrOrder(ownerSession, {
      mode: "DESK_SALE", isWalkIn: false, customerId: shBismillah, warehouseId: ctx.mainGodownId,
      cashPaidAmount: "5000.00", cardOrQrPaidAmount: "0.00", managerOverridePin: "1234",
      lines: [
        { productId: pOil, orderedUom: "MASTER_CARTON", orderedQty: 6, negotiatedUnitPrice: "495.00" },
        { productId: pTea, orderedUom: "MASTER_CARTON", orderedQty: 2, negotiatedUnitPrice: "675.00" },
        { productId: pSurf, orderedUom: "MASTER_CARTON", orderedQty: 1, negotiatedUnitPrice: "640.00" },
      ],
    }, META);
  }

  // 3. Van Spot Sales by Waqas Javed (1 handed over in EOD + 1 left pending for user to verify!)
  await createSaleOrOrder(vanSession, {
    mode: "VAN_SALE", isWalkIn: false, customerId: shMetro, warehouseId: ctx.vanWarehouseId,
    cashPaidAmount: "6498.00", cardOrQrPaidAmount: "0.00",
    lines: [
      { productId: pOil, orderedUom: "PIECE", orderedQty: 10, negotiatedUnitPrice: "495.00" },
      { productId: pMilk, orderedUom: "PIECE", orderedQty: 6, negotiatedUnitPrice: "258.00" },
    ],
  }, META);
  await submitEodCashHandover(ownerSession, {
    fieldStaffUserId: vanUserId,
    routeDate: ymdOffset(0),
    denominations: { "5000": 1, "1000": 1, "500": 0, "100": 4, "50": 1, "20": 2, "10": 0, "1": 8 },
  }, META);

  // Second Van Sale stays PROVISIONAL_COLLECTED_IN_FIELD so EOD Handover panel has live pending cash!
  await createSaleOrOrder(vanSession, {
    mode: "VAN_SALE", isWalkIn: false, customerId: shNadeem, warehouseId: ctx.vanWarehouseId,
    cashPaidAmount: "4950.00", cardOrQrPaidAmount: "0.00",
    lines: [{ productId: pOil, orderedUom: "PIECE", orderedQty: 10, negotiatedUnitPrice: "495.00" }],
  }, META);

  // 4. Booked Soft-Locked Orders (Queue + Dispatch Load Sheets + 1 Credit Hold)
  const ordForSheetDelivered = await createSaleOrOrder(ownerSession, {
    mode: "BOOK_ORDER", isWalkIn: false, customerId: shFatah, warehouseId: ctx.mainGodownId,
    lines: [{ productId: pTea, orderedUom: "MASTER_CARTON", orderedQty: 2, negotiatedUnitPrice: "675.00" }],
  }, META);
  const ordForSheetTransitA = await createSaleOrOrder(ownerSession, {
    mode: "BOOK_ORDER", isWalkIn: false, customerId: shMadina, warehouseId: ctx.mainGodownId,
    lines: [
      { productId: pOil, orderedUom: "MASTER_CARTON", orderedQty: 3, negotiatedUnitPrice: "495.00" },
      { productId: pWater, orderedUom: "MASTER_CARTON", orderedQty: 5, negotiatedUnitPrice: "445.00" },
    ],
  }, META);
  const ordForSheetTransitB = await createSaleOrOrder(ownerSession, {
    mode: "BOOK_ORDER", isWalkIn: false, customerId: shMetro, warehouseId: ctx.mainGodownId,
    lines: [{ productId: pMilk, orderedUom: "MASTER_CARTON", orderedQty: 3, negotiatedUnitPrice: "258.00" }],
  }, META);
  const ordForSheetGate = await createSaleOrOrder(ownerSession, {
    mode: "BOOK_ORDER", isWalkIn: false, customerId: shFatah, warehouseId: ctx.mainGodownId,
    lines: [{ productId: pRice, orderedUom: "PIECE", orderedQty: 12, negotiatedUnitPrice: "1740.00" }],
  }, META);

  // Active Soft-Locked Orders staying in Order Queue
  await createSaleOrOrder(ownerSession, {
    mode: "BOOK_ORDER", isWalkIn: false, customerId: shNadeem, warehouseId: ctx.mainGodownId,
    lines: [{ productId: pSurf, orderedUom: "MASTER_CARTON", orderedQty: 1, negotiatedUnitPrice: "640.00" }],
  }, META);
  await createSaleOrOrder(ownerSession, {
    mode: "BOOK_ORDER", isWalkIn: false, customerId: shMadina, warehouseId: ctx.mainGodownId,
    lines: [{ productId: pWater, orderedUom: "MASTER_CARTON", orderedQty: 4, negotiatedUnitPrice: "445.00" }],
  }, META);
  // Credit-Held Order for Bismillah Mart (exceeds remaining Rs 16k credit limit -> HELD_LIMIT_EXCEEDED + Maker-Checker!)
  await createSaleOrOrder(ownerSession, {
    mode: "BOOK_ORDER", isWalkIn: false, customerId: shBismillah, warehouseId: ctx.mainGodownId,
    lines: [{ productId: pRice, orderedUom: "PIECE", orderedQty: 15, negotiatedUnitPrice: "1740.00" }],
  }, META);

  // 5. Three Dispatch Load Sheets: Delivered (with R2 ePOD), In-Transit (2 stops), Loading at Gate
  const epodImg = await downloadAndUploadSeedMedia({ session: ownerSession, category: "EPOD_SIGNATURE", candidateUrls: SPECIAL_MEDIA_URLS.epodSignature });
  if (epodImg.uploaded) uploadedMediaCount += 1;

  const sheetDelivered = await createDispatchLoadSheet(ownerSession, {
    warehouseId: ctx.mainGodownId, driverUserId, routeBeatId: ctx.beatByCode.get("BT-LHR-02") ?? null,
    vehiclePlateNumber: "LEB-4410", orderIds: [ordForSheetDelivered.orderId],
  }, META);
  await handleDispatchAction(ownerSession, { action: "GATE_DISPATCH", loadSheetId: sheetDelivered.loadSheetId }, META);
  const [deliveredInv] = await withTenantContext(tenantId, (tx) =>
    tx.select({ id: salesInvoices.id }).from(salesInvoices).where(eq(salesInvoices.dispatchLoadSheetId, sheetDelivered.loadSheetId)).limit(1)
  );
  if (deliveredInv) {
    await handleDispatchAction(ownerSession, {
      action: "CONFIRM_EPOD", invoiceId: deliveredInv.id,
      epodMode: "DELIVERED_SIGNATURE_VERIFIED", epodPhotoKey: epodImg.objectKey, codCollectedRs: "12000.00",
    }, META);
  }

  const sheetTransit = await createDispatchLoadSheet(ownerSession, {
    warehouseId: ctx.mainGodownId, driverUserId, routeBeatId: ctx.beatByCode.get("BT-LHR-04") ?? null,
    vehiclePlateNumber: "LEB-8821", orderIds: [ordForSheetTransitA.orderId, ordForSheetTransitB.orderId],
  }, META);
  await handleDispatchAction(ownerSession, { action: "GATE_DISPATCH", loadSheetId: sheetTransit.loadSheetId }, META);

  await createDispatchLoadSheet(ownerSession, {
    warehouseId: ctx.mainGodownId, driverUserId, routeBeatId: ctx.beatByCode.get("BT-LHR-02") ?? null,
    vehiclePlateNumber: "LEB-7730", orderIds: [ordForSheetGate.orderId],
  }, META);

  // 6. Collections, PDC Vault (4 states w/ R2 cheque scans) & Roznamcha Expenses
  const chqImgA = await downloadAndUploadSeedMedia({ session: ownerSession, category: "CHEQUE", candidateUrls: SPECIAL_MEDIA_URLS.chequeScanA });
  const chqImgB = await downloadAndUploadSeedMedia({ session: ownerSession, category: "CHEQUE", candidateUrls: SPECIAL_MEDIA_URLS.chequeScanB });
  if (chqImgA.uploaded) uploadedMediaCount += 1;
  if (chqImgB.uploaded) uploadedMediaCount += 1;

  await recordCustomerCollection(ownerSession, {
    customerId: shNadeem, paymentMode: "BANK_TRANSFER_QR", amountCollected: "4000.00", bankReferenceOrTxnId: "IBFT-MEEZAN-7721",
  }, META);

  const pdcSafe = await recordCustomerCollection(ownerSession, {
    customerId: shFatah, paymentMode: "CHEQUE_PDC", amountCollected: "15000.00",
    bankName: "Meezan Bank", branchName: "Shah Alam Branch", chequeNumber: "CHQ-MZ-1041",
    chequeMaturityDate: ymdOffset(7), chequePhotoUrl: chqImgA.objectKey,
  }, META);
  const pdcDep = await recordCustomerCollection(ownerSession, {
    customerId: shMadina, paymentMode: "CHEQUE_PDC", amountCollected: "12000.00",
    bankName: "HBL", branchName: "Circular Road", chequeNumber: "CHQ-HB-2088",
    chequeMaturityDate: ymdOffset(2), chequePhotoUrl: chqImgB.objectKey,
  }, META);
  const pdcClr = await recordCustomerCollection(ownerSession, {
    customerId: shMetro, paymentMode: "CHEQUE_PDC", amountCollected: "8000.00",
    bankName: "MCB Bank", branchName: "DHA Phase 3", chequeNumber: "CHQ-MC-3310",
    chequeMaturityDate: ymdOffset(-1), chequePhotoUrl: chqImgA.objectKey,
  }, META);
  const pdcBnc = await recordCustomerCollection(ownerSession, {
    customerId: shBounced, paymentMode: "CHEQUE_PDC", amountCollected: "25000.00",
    bankName: "UBL", branchName: "Liberty Market", chequeNumber: "CHQ-UB-9091",
    chequeMaturityDate: ymdOffset(-2), chequePhotoUrl: chqImgB.objectKey,
  }, META);

  const pdcRows = await withTenantContext(tenantId, (tx) =>
    tx.select({ id: postDatedChequeVault.id, collectionId: postDatedChequeVault.collectionId }).from(postDatedChequeVault).where(eq(postDatedChequeVault.tenantId, tenantId))
  );
  const pdcByCol = new Map(pdcRows.map((p) => [p.collectionId, p.id]));
  if (pdcByCol.get(pdcSafe.collectionId)) await transitionPdcCheque(ownerSession, { chequeId: pdcByCol.get(pdcSafe.collectionId), action: "RECEIVE_IN_SAFE" }, META);
  if (pdcByCol.get(pdcDep.collectionId)) await transitionPdcCheque(ownerSession, { chequeId: pdcByCol.get(pdcDep.collectionId), action: "DEPOSIT_IN_BANK" }, META);
  if (pdcByCol.get(pdcClr.collectionId)) await transitionPdcCheque(ownerSession, { chequeId: pdcByCol.get(pdcClr.collectionId), action: "MARK_CLEARED" }, META);
  if (pdcByCol.get(pdcBnc.collectionId)) {
    await transitionPdcCheque(ownerSession, {
      chequeId: pdcByCol.get(pdcBnc.collectionId), action: "MARK_BOUNCED",
      bounceReason: "Insufficient funds — bank memo #8841", bouncePenaltyRs: "1500.00",
    }, META);
  }

  await recordOperationalExpense(ownerSession, {
    entryDate: ymdOffset(0), expenseCategory: "FUEL_ROUTE", paidFrom: "CASH",
    amountRs: "4200.00", narration: "Diesel refill for Delivery Van LEB-8821", staffUserId: driverUserId,
  }, META);
  await recordOperationalExpense(ownerSession, {
    entryDate: ymdOffset(0), expenseCategory: "PETTY_LABOR", paidFrom: "CASH",
    amountRs: "1800.00", narration: "Godown carton loading labor wages",
  }, META);

  // 7. Customer Claims / RMA (with R2 damage evidence photo)
  const claimImg = await downloadAndUploadSeedMedia({ session: ownerSession, category: "CLAIM", candidateUrls: SPECIAL_MEDIA_URLS.claimDamage });
  if (claimImg.uploaded) uploadedMediaCount += 1;

  await withTenantContext(tenantId, async (tx) => {
    const [exRma] = await tx.select({ id: customerClaimsRma.id }).from(customerClaimsRma).where(and(eq(customerClaimsRma.tenantId, tenantId), eq(customerClaimsRma.rmaNumber, "RMA-DEMO-1001"))).limit(1);
    const [milkBatch] = await tx.select({ id: inventoryBatches.id }).from(inventoryBatches).where(and(eq(inventoryBatches.tenantId, tenantId), eq(inventoryBatches.productId, pMilk))).limit(1);
    if (!exRma && milkBatch) {
      const [rma] = await tx.insert(customerClaimsRma).values({
        tenantId, warehouseId: ctx.mainGodownId, customerId: shNadeem,
        originalInvoiceId: nadeemDesk.invoiceId, rmaNumber: "RMA-DEMO-1001",
        initiatedChannel: "B2B_RETAILER_PORTAL", settlementSpeedMode: "WAREHOUSE_INSPECTION_REQUIRED",
        claimCategory: "TRANSIT_DAMAGE_LEAKAGE", status: "RMA_PICKUP_ASSIGNED", assignedPickupDriverUserId: driverUserId,
        totalClaimedGrossAmount: "516.00", rejectionOrInspectionNotes: "2 leaky milk packs reported on delivery",
      }).returning({ id: customerClaimsRma.id });
      await tx.insert(customerClaimLines).values({
        tenantId, customerClaimId: rma.id, productId: pMilk, batchId: milkBatch.id,
        claimedBaseQty: "2.0000", originalStandardUnitPrice: "258.00",
        originalNetBilledUnitPriceAfterScheme: "258.0000", mandatoryEvidencePhotoUrls: [claimImg.objectKey],
      });
    }
    await tx.update(customers).set({ lastOrderDate: ymdOffset(0) }).where(eq(customers.id, shNadeem));
  });

  await dispatchNotification({
    tenantId, eventType: "ORDER_PLACED", severity: "WARNING",
    title: "Credit Hold Approval Pending — Bismillah Mart",
    message: "Booked order exceeded credit limit; review in Audit Logs or Sales Order Queue.",
    targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER"], entityType: "SALES_ORDER", actionUrl: "/company/sales?view=queue",
  });

  return { uploadedMediaCount, seededTransactions: true };
}
