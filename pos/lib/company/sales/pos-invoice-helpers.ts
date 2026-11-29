import { and, asc, eq, sql } from "drizzle-orm";
import type { DatabaseTransaction } from "@/db";
import { makerCheckerApprovals } from "@/db/schema/02-rbac-and-security";
import { stockBalances, stockReservations } from "@/db/schema/04-warehouse-fefo-depot";
import { customers, posShiftSessions, salesInvoices, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import { paymentCollections } from "@/db/schema/08-finance-roznamcha-gl";
import { type GlJournalLineInput, postBalancedJournalEntryInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { fromCents, toScale4 } from "@/lib/core-engine/money";
import { makeSalesCode } from "./sales-route-helpers";
import type { CreditGateStatus } from "./sales-types";
import { adjustStockBucketInTx } from "./stock-bucket-ops";

const BI_ZERO = BigInt(0);

export async function ensureWalkInCustomerInTx(tx: DatabaseTransaction, tenantId: string) {
  const [existing] = await tx
    .select()
    .from(customers)
    .where(and(eq(customers.tenantId, tenantId), eq(customers.customerCode, "WALKIN-COUNTER")))
    .limit(1);
  if (existing) return existing;
  const [created] = await tx
    .insert(customers)
    .values({
      tenantId,
      customerCode: "WALKIN-COUNTER",
      shopOrBuyerName: "Walk-In Cash Desk",
      phone: "0000000000",
      buyerTier: "END_USER_MRP",
      channelType: "WALK_IN_END_USER",
      allowCreditBilling: false,
      allowChequePayment: false,
      creditLimitAmount: "0.00",
    })
    .returning();
  return created;
}

export async function preemptLocksForProductInTx(
  tx: DatabaseTransaction,
  params: { tenantId: string; warehouseId: string; productId: string; neededScale4: bigint; actorUserId: string; reason: string | null }
): Promise<{
  freed: bigint;
  preemptedOrders: Array<{ orderId: string; orderNumber: string; bookedByUserId: string | null }>;
}> {
  const activeLocks = await tx
    .select({
      id: stockReservations.id,
      salesOrderId: stockReservations.salesOrderId,
      orderNumber: salesOrders.orderNumber,
      bookedByUserId: salesOrders.bookedByUserId,
      batchId: stockReservations.batchId,
      reservedBaseQty: stockReservations.reservedBaseQty,
    })
    .from(stockReservations)
    .innerJoin(stockBalances, eq(stockReservations.stockBalanceId, stockBalances.id))
    .innerJoin(salesOrders, eq(stockReservations.salesOrderId, salesOrders.id))
    .where(
      and(
        eq(stockReservations.tenantId, params.tenantId),
        eq(stockReservations.productId, params.productId),
        eq(stockBalances.warehouseId, params.warehouseId),
        eq(stockReservations.status, "ACTIVE_LOCK"),
        sql`${stockReservations.softLockExpiresAt} > NOW()`
      )
    )
    .orderBy(asc(stockReservations.reservedAt));

  let freed = BI_ZERO;
  const toPreempt: typeof activeLocks = [];
  for (const lock of activeLocks) {
    if (freed >= params.neededScale4) break;
    toPreempt.push(lock);
    freed += toScale4(lock.reservedBaseQty);
  }

  await Promise.all(
    toPreempt.map(async (lock) => {
      const q = toScale4(lock.reservedBaseQty);
      await tx
        .update(stockReservations)
        .set({ status: "OVERRIDDEN_BY_POS_PRIORITY", overriddenByUserId: params.actorUserId, overrideNotes: params.reason ?? "Preempted by Counter POS" })
        .where(eq(stockReservations.id, lock.id));
      await tx.update(salesOrders).set({ fulfillmentStatus: "BACKORDERED_SHORT_STOCK" }).where(eq(salesOrders.id, lock.salesOrderId));
      await adjustStockBucketInTx(tx, { tenantId: params.tenantId, warehouseId: params.warehouseId, productId: params.productId, batchId: lock.batchId, bucket: "SOFT_LOCKED_RESERVED", deltaScale4: -q });
      await adjustStockBucketInTx(tx, { tenantId: params.tenantId, warehouseId: params.warehouseId, productId: params.productId, batchId: lock.batchId, bucket: "SALEABLE", deltaScale4: q });
    })
  );
  for (const lock of toPreempt) {
    const q = toScale4(lock.reservedBaseQty);
    await tx
      .update(stockReservations)
      .set({ status: "OVERRIDDEN_BY_POS_PRIORITY", overriddenByUserId: params.actorUserId, overrideNotes: params.reason ?? "Preempted by Counter POS" })
      .where(eq(stockReservations.id, lock.id));
    await tx.update(salesOrders).set({ fulfillmentStatus: "BACKORDERED_SHORT_STOCK" }).where(eq(salesOrders.id, lock.salesOrderId));
    await adjustStockBucketInTx(tx, { tenantId: params.tenantId, warehouseId: params.warehouseId, productId: params.productId, batchId: lock.batchId, bucket: "SOFT_LOCKED_RESERVED", deltaScale4: -q });
    await adjustStockBucketInTx(tx, { tenantId: params.tenantId, warehouseId: params.warehouseId, productId: params.productId, batchId: lock.batchId, bucket: "SALEABLE", deltaScale4: q });
  }
  const byOrder = new Map<string, { orderId: string; orderNumber: string; bookedByUserId: string | null }>();
  for (const lock of toPreempt) {
    if (!byOrder.has(lock.salesOrderId)) {
      byOrder.set(lock.salesOrderId, {
        orderId: lock.salesOrderId,
        orderNumber: lock.orderNumber,
        bookedByUserId: lock.bookedByUserId,
      });
    }
  }
  return { freed, preemptedOrders: [...byOrder.values()] };
}

export async function finalizeImmediateInvoiceInTx(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    actorUserId: string;
    mode: "DESK_SALE" | "VAN_SALE";
    orderId: string;
    customerId: string;
    customerName: string;
    customerBalance: string;
    grossTotalCents: bigint;
    totalDiscountCents: bigint;
    netTotalCents: bigint;
    cashCents: bigint;
    cardCents: bigint;
    creditDeltaCents: bigint;
    totalCogsCents: bigint;
  }
): Promise<{ invoiceId: string; invoiceNumber: string }> {
  const todayIso = new Date().toISOString().slice(0, 10);
  const invoiceNumber = makeSalesCode("INV");

  const [activeShift] =
    params.mode === "DESK_SALE"
      ? await tx
        .select()
        .from(posShiftSessions)
        .where(and(eq(posShiftSessions.tenantId, params.tenantId), eq(posShiftSessions.cashierUserId, params.actorUserId), eq(posShiftSessions.isClosed, false)))
        .limit(1)
      : [];

  const [inv] = await tx
    .insert(salesInvoices)
    .values({
      tenantId: params.tenantId,
      salesOrderId: params.orderId,
      customerId: params.customerId,
      posShiftId: activeShift?.id ?? null,
      invoiceNumber,
      invoiceDate: todayIso,
      grossAmount: fromCents(params.grossTotalCents),
      totalDiscountAmount: fromCents(params.totalDiscountCents),
      netPayableAmount: fromCents(params.netTotalCents),
      cashPaidAmount: fromCents(params.cashCents),
      cardOrQrPaidAmount: fromCents(params.cardCents),
      balanceDueOnKhata: fromCents(params.creditDeltaCents),
      epodStatus: "COUNTER_HANDOVER",
      deliveredAt: new Date(),
    })
    .returning({ id: salesInvoices.id });

  if (activeShift && params.cashCents > BI_ZERO) {
    const cashDeltaStr = fromCents(params.cashCents);
    await tx
      .update(posShiftSessions)
      .set({ systemExpectedCash: sql`(${posShiftSessions.systemExpectedCash} + ${cashDeltaStr}::numeric(14,2))` })
      .where(and(eq(posShiftSessions.id, activeShift.id), eq(posShiftSessions.tenantId, params.tenantId)));
  }

  const arDeltaCents = params.mode === "VAN_SALE" ? params.cashCents + params.creditDeltaCents : params.creditDeltaCents;
  if (arDeltaCents > BI_ZERO) {
    const arDeltaStr = fromCents(arDeltaCents);
    await tx
      .update(customers)
      .set({
        currentOutstandingBalance: sql`(${customers.currentOutstandingBalance} + ${arDeltaStr}::numeric(14,2))`,
        lastOrderDate: todayIso,
      })
      .where(and(eq(customers.id, params.customerId), eq(customers.tenantId, params.tenantId)));
  } else {
    await tx
      .update(customers)
      .set({ lastOrderDate: todayIso })
      .where(and(eq(customers.id, params.customerId), eq(customers.tenantId, params.tenantId)));
  }

  if (params.mode === "VAN_SALE" && params.cashCents > BI_ZERO) {
    await tx.insert(paymentCollections).values({
      tenantId: params.tenantId,
      customerId: params.customerId,
      collectedByUserId: params.actorUserId,
      provisionalReceiptNumber: makeSalesCode("VRCP"),
      paymentMode: "CASH",
      amountCollected: fromCents(params.cashCents),
      verificationStatus: "PROVISIONAL_COLLECTED_IN_FIELD",
    });
  }

  const glLines: GlJournalLineInput[] = [];
  if (params.mode === "DESK_SALE" && params.cashCents > BI_ZERO) glLines.push({ accountCode: SYSTEM_GL_CODES.CASH_ON_HAND, debitCents: params.cashCents });
  if (params.mode === "VAN_SALE" && params.cashCents > BI_ZERO) glLines.push({ accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, debitCents: params.cashCents, partyCustomerId: params.customerId });
  if (params.cardCents > BI_ZERO) glLines.push({ accountCode: SYSTEM_GL_CODES.BANK_MAIN, debitCents: params.cardCents });
  if (params.creditDeltaCents > BI_ZERO) glLines.push({ accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, debitCents: params.creditDeltaCents, partyCustomerId: params.customerId });
  glLines.push({ accountCode: SYSTEM_GL_CODES.SALES_REVENUE, creditCents: params.netTotalCents });
  if (params.totalCogsCents > BI_ZERO) {
    glLines.push({ accountCode: SYSTEM_GL_CODES.COGS_DISTRIBUTOR, debitCents: params.totalCogsCents });
    glLines.push({ accountCode: SYSTEM_GL_CODES.INVENTORY_OWN, creditCents: params.totalCogsCents });
  }

  await postBalancedJournalEntryInTx(tx, {
    tenantId: params.tenantId,
    actorUserId: params.actorUserId,
    entryDate: todayIso,
    sourceType: params.mode === "DESK_SALE" ? "POS_COUNTER_INVOICE" : "VAN_SALES_INVOICE",
    sourceDocumentId: inv.id,
    narration: `${params.mode === "DESK_SALE" ? "Desk POS" : "Van Spot"} ${invoiceNumber} · ${params.customerName}`,
    roznamchaCashInCents: params.mode === "DESK_SALE" ? params.cashCents + params.cardCents : params.cardCents,
    lines: glLines,
  });

  return { invoiceId: inv.id, invoiceNumber };
}

export async function recordOrderMakerCheckerInTx(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    orderId: string;
    orderNumber: string;
    actorUserId: string;
    managerPinUserId: string | null;
    creditGateStatus: CreditGateStatus;
    netTotalStr: string;
    creditLimitAmount: string;
    overrideReason: string | null;
    floorBreachedByPin: boolean;
    floorBreachPending?: boolean;
    floorBreachRateStr: string | null;
    floorBreachMinStr: string | null;
  }
): Promise<void> {
  if (params.creditGateStatus.startsWith("HELD_")) {
    await tx.insert(makerCheckerApprovals).values({
      tenantId: params.tenantId,
      actionType: "CREDIT_GATE_HOLD_OVERRIDE",
      referenceEntityTable: "sales_orders",
      referenceEntityId: params.orderId,
      requestedByUserId: params.actorUserId,
      requestedAmountOrRate: params.netTotalStr,
      thresholdFloorOrLimit: params.creditLimitAmount,
      requestReason: params.overrideReason ?? `Credit gate ${params.creditGateStatus} on order ${params.orderNumber}`,
      approvalMethod: "REMOTE_QUEUE",
    });
  } else if (params.creditGateStatus === "MANAGER_OVERRIDDEN" && params.managerPinUserId) {
    await tx.insert(makerCheckerApprovals).values({
      tenantId: params.tenantId,
      actionType: "CREDIT_GATE_HOLD_OVERRIDE",
      referenceEntityTable: "sales_orders",
      referenceEntityId: params.orderId,
      requestedByUserId: params.actorUserId,
      approvedByUserId: params.managerPinUserId,
      requestedAmountOrRate: params.netTotalStr,
      thresholdFloorOrLimit: params.creditLimitAmount,
      requestReason: params.overrideReason ?? `Credit gate PIN override on ${params.orderNumber}`,
      approvalMethod: "MANAGER_PIN",
      status: "APPROVED",
      resolvedAt: new Date(),
    });
  }
  if (params.floorBreachedByPin && params.managerPinUserId) {
    await tx.insert(makerCheckerApprovals).values({
      tenantId: params.tenantId,
      actionType: "FLOOR_PRICE_BARGAIN_OVERRIDE",
      referenceEntityTable: "sales_orders",
      referenceEntityId: params.orderId,
      requestedByUserId: params.actorUserId,
      approvedByUserId: params.managerPinUserId,
      requestedAmountOrRate: params.floorBreachRateStr,
      thresholdFloorOrLimit: params.floorBreachMinStr,
      requestReason: params.overrideReason ?? `Floor MSP PIN override on ${params.orderNumber}`,
      approvalMethod: "MANAGER_PIN",
      status: "APPROVED",
      resolvedAt: new Date(),
    });
  } else if (params.floorBreachPending) {
    await tx.insert(makerCheckerApprovals).values({
      tenantId: params.tenantId,
      actionType: "FLOOR_PRICE_BARGAIN_OVERRIDE",
      referenceEntityTable: "sales_orders",
      referenceEntityId: params.orderId,
      requestedByUserId: params.actorUserId,
      requestedAmountOrRate: params.floorBreachRateStr,
      thresholdFloorOrLimit: params.floorBreachMinStr,
      requestReason: params.overrideReason ?? `Below-floor bargain approval requested on ${params.orderNumber}`,
      approvalMethod: "REMOTE_QUEUE",
    });
  }
}
