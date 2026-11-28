import { and, eq, inArray } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { makerCheckerApprovals } from "@/db/schema/02-rbac-and-security";
import { inventoryBatches, stockBalances, stockReservations } from "@/db/schema/04-warehouse-fefo-depot";
import { customers, posShiftSessions, salesInvoices, salesOrderLines, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { type GlJournalLineInput, postBalancedJournalEntryInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { fromCents, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import { emitOrderLifecycleNotifications } from "@/lib/notifications/emit-sales-orders";
import {
  buildSalesPermissions,
  makeSalesCode,
  verifyManagerOverridePinInTx,
  writeSalesAudit,
} from "./sales-route-helpers";
import { orderActionSchema, validateSalesSchema } from "./sales-schemas";
import { type SalesAuditMeta, SalesDomainError } from "./sales-types";
import { adjustStockBucketInTx } from "./stock-bucket-ops";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

export async function handleOrderAction(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: SalesAuditMeta
): Promise<{ orderId: string; status: string; invoiceNumber?: string }> {
  const parsed = validateSalesSchema(orderActionSchema, body);
  if (!parsed.ok) throw new SalesDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;
  const perms = buildSalesPermissions(session);

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const [orderRow] = await tx
      .select({ order: salesOrders, customerName: customers.shopOrBuyerName })
      .from(salesOrders)
      .innerJoin(customers, eq(salesOrders.customerId, customers.id))
      .where(and(eq(salesOrders.id, v.orderId), eq(salesOrders.tenantId, session.activeTenantId)))
      .limit(1);
    if (!orderRow) throw new SalesDomainError("NOT_FOUND", "Sales order not found.", 404);
    const { order, customerName } = orderRow;

    if (v.action === "APPROVE_CREDIT_HOLD") {
      const pinMgr = await verifyManagerOverridePinInTx(tx, session.activeTenantId, v.managerOverridePin);
      if (!session.permissions.includes("rbac.manage_users") && !pinMgr) {
        throw new AuthError("FORBIDDEN", 403, "Requires Manager role or valid Manager Override PIN.");
      }
      await tx
        .update(salesOrders)
        .set({ creditGateStatus: "MANAGER_OVERRIDDEN", creditOverrideByUserId: pinMgr ?? session.userId, fulfillmentStatus: "APPROVED_FOR_PICKING" })
        .where(eq(salesOrders.id, order.id));
      await tx
        .update(makerCheckerApprovals)
        .set({ status: "APPROVED", approvedByUserId: pinMgr ?? session.userId, resolvedAt: new Date() })
        .where(
          and(
            eq(makerCheckerApprovals.tenantId, session.activeTenantId),
            eq(makerCheckerApprovals.referenceEntityId, order.id),
            eq(makerCheckerApprovals.status, "PENDING")
          )
        );
      await writeSalesAudit(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "APPROVE_ORDER_CREDIT_HOLD",
        entityTable: "sales_orders",
        entityId: order.id,
        oldValues: { creditGateStatus: order.creditGateStatus },
        newValues: { creditGateStatus: "MANAGER_OVERRIDDEN", fulfillmentStatus: "APPROVED_FOR_PICKING" },
        reason: v.reason,
        meta,
      });
      return {
        result: { orderId: order.id, status: "APPROVED_FOR_PICKING" },
        notif: { order, customerName, invoiceNumber: undefined as string | undefined },
      };
    }

    const activeRes = await tx
      .select({
        id: stockReservations.id,
        productId: stockReservations.productId,
        batchId: stockReservations.batchId,
        qty: stockReservations.reservedBaseQty,
        warehouseId: stockBalances.warehouseId,
      })
      .from(stockReservations)
      .innerJoin(stockBalances, eq(stockReservations.stockBalanceId, stockBalances.id))
      .where(and(eq(stockReservations.salesOrderId, order.id), eq(stockReservations.status, "ACTIVE_LOCK")));

    if (v.action === "CANCEL_RELEASE" || v.action === "PREEMPT_SOFT_LOCK") {
      if (v.action === "PREEMPT_SOFT_LOCK" && !perms.canPreemptSoftLock) {
        throw new AuthError("FORBIDDEN", 403, "Requires orders.override_soft_lock permission to preempt stock locks.");
      }
      if (order.fulfillmentStatus === "INVOICED_DISPATCHED" || order.fulfillmentStatus === "DELIVERED_FULL") {
        throw new SalesDomainError("VALIDATION_ERROR", "Cannot cancel or preempt an already invoiced/delivered order.", 400);
      }

      const nextResStatus = v.action === "PREEMPT_SOFT_LOCK" ? "OVERRIDDEN_BY_POS_PRIORITY" : "CANCELLED";
      const nextOrdStatus = v.action === "PREEMPT_SOFT_LOCK" ? "BACKORDERED_SHORT_STOCK" : "CANCELLED_OR_REJECTED";

      await Promise.all(
        activeRes.map(async (r) => {
          const q = toScale4(r.qty);
          await tx
            .update(stockReservations)
            .set({ status: nextResStatus, overriddenByUserId: session.userId, overrideNotes: v.reason ?? v.action })
            .where(eq(stockReservations.id, r.id));
          await adjustStockBucketInTx(tx, {
            tenantId: session.activeTenantId,
            warehouseId: r.warehouseId,
            productId: r.productId,
            batchId: r.batchId,
            bucket: "SOFT_LOCKED_RESERVED",
            deltaScale4: -q,
          });
          await adjustStockBucketInTx(tx, {
            tenantId: session.activeTenantId,
            warehouseId: r.warehouseId,
            productId: r.productId,
            batchId: r.batchId,
            bucket: "SALEABLE",
            deltaScale4: q,
          });
        })
      );

      await tx.update(salesOrders).set({ fulfillmentStatus: nextOrdStatus }).where(eq(salesOrders.id, order.id));
      if (v.action === "CANCEL_RELEASE") {
        await tx
          .update(makerCheckerApprovals)
          .set({ status: "REJECTED", approvedByUserId: session.userId, resolvedAt: new Date() })
          .where(and(eq(makerCheckerApprovals.tenantId, session.activeTenantId), eq(makerCheckerApprovals.referenceEntityId, order.id), eq(makerCheckerApprovals.status, "PENDING")));
      } else {
        await tx.insert(makerCheckerApprovals).values({
          tenantId: session.activeTenantId,
          actionType: "SOFT_LOCK_POS_PRIORITY_OVERRIDE",
          referenceEntityTable: "sales_orders",
          referenceEntityId: order.id,
          requestedByUserId: order.bookedByUserId ?? session.userId,
          approvedByUserId: session.userId,
          requestedAmountOrRate: order.netPayableAmount,
          requestReason: v.reason ?? `POS priority preempt on ${order.orderNumber}`,
          approvalMethod: "RBAC_OVERRIDE",
          status: "APPROVED",
          resolvedAt: new Date(),
        });
      }
      await writeSalesAudit(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: v.action,
        entityTable: "sales_orders",
        entityId: order.id,
        oldValues: { fulfillmentStatus: order.fulfillmentStatus },
        newValues: { fulfillmentStatus: nextOrdStatus, releasedLocks: activeRes.length },
        reason: v.reason,
        meta,
      });
      return {
        result: { orderId: order.id, status: nextOrdStatus },
        notif: { order, customerName, invoiceNumber: undefined as string | undefined },
      };
    }

    // CONVERT_TO_DESK_INVOICE
    if (!perms.canDeskBill) {
      throw new AuthError("FORBIDDEN", 403, "Requires pos.counter_bill permission to convert order into Desk Invoice.");
    }
    if (order.creditGateStatus.startsWith("HELD_")) {
      throw new SalesDomainError("CREDIT_GATE_BLOCKED", "Order is on credit hold. Approve credit hold before invoicing.", 403);
    }

    const [cust] = await tx.select().from(customers).where(eq(customers.id, order.customerId)).limit(1);
    if (!cust) throw new SalesDomainError("NOT_FOUND", "Customer not found.", 404);

    const netCents = toCents(order.netPayableAmount);
    const cashCents = toCents(v.cashPaidAmount);
    const cardCents = toCents(v.cardOrQrPaidAmount);
    if (cashCents + cardCents > netCents) throw new SalesDomainError("VALIDATION_ERROR", "Tender exceeds order total.", 400);
    const creditCents = netCents - cashCents - cardCents;

    const batchIds = [...new Set(activeRes.map((r) => r.batchId))];
    const batchRows = batchIds.length
      ? await tx.select({ id: inventoryBatches.id, cost: inventoryBatches.landedUnitCost }).from(inventoryBatches).where(inArray(inventoryBatches.id, batchIds))
      : [];
    const costMap = new Map(batchRows.map((b) => [b.id, b.cost]));

    let cogsCents = BI_ZERO;
    if (activeRes.length > 0) {
      await Promise.all(
        activeRes.map(async (r) => {
          const q = toScale4(r.qty);
          cogsCents += roundDivHalfUp(toCents(costMap.get(r.batchId) ?? "0.00") * q, BI_SCALE4);
          await tx.update(stockReservations).set({ status: "CONSUMED_BY_INVOICE" }).where(eq(stockReservations.id, r.id));
          await adjustStockBucketInTx(tx, {
            tenantId: session.activeTenantId,
            warehouseId: r.warehouseId,
            productId: r.productId,
            batchId: r.batchId,
            bucket: "SOFT_LOCKED_RESERVED",
            deltaScale4: -q,
          });
        })
      );
    } else {
      const lines = await tx.select().from(salesOrderLines).where(eq(salesOrderLines.salesOrderId, order.id));
      await Promise.all(
        lines.map(async (l) => {
          if (!l.allocatedBatchId) return;
          await adjustStockBucketInTx(tx, {
            tenantId: session.activeTenantId,
            warehouseId: order.warehouseId,
            productId: l.productId,
            batchId: l.allocatedBatchId,
            bucket: "SALEABLE",
            deltaScale4: -toScale4(l.orderedBaseQty),
          });
        })
      );
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const invoiceNumber = makeSalesCode("INV");
    const [activeShift] = await tx
      .select()
      .from(posShiftSessions)
      .where(and(eq(posShiftSessions.tenantId, session.activeTenantId), eq(posShiftSessions.cashierUserId, session.userId), eq(posShiftSessions.isClosed, false)))
      .limit(1);

    const [inv] = await tx
      .insert(salesInvoices)
      .values({
        tenantId: session.activeTenantId,
        salesOrderId: order.id,
        customerId: cust.id,
        posShiftId: activeShift?.id ?? null,
        invoiceNumber,
        invoiceDate: todayIso,
        grossAmount: order.grossTotalAmount,
        totalDiscountAmount: fromCents(toCents(order.bargainDiscountTotal) + toCents(order.schemeDiscountTotal)),
        totalTaxAmount: order.taxTotalAmount,
        netPayableAmount: order.netPayableAmount,
        cashPaidAmount: fromCents(cashCents),
        cardOrQrPaidAmount: fromCents(cardCents),
        balanceDueOnKhata: fromCents(creditCents),
        epodStatus: "COUNTER_HANDOVER",
        deliveredAt: new Date(),
      })
      .returning({ id: salesInvoices.id });

    if (activeShift && cashCents > BI_ZERO) {
      await tx.update(posShiftSessions).set({ systemExpectedCash: fromCents(toCents(activeShift.systemExpectedCash) + cashCents) }).where(eq(posShiftSessions.id, activeShift.id));
    }
    if (creditCents > BI_ZERO) {
      await tx.update(customers).set({ currentOutstandingBalance: fromCents(toCents(cust.currentOutstandingBalance) + creditCents), lastOrderDate: todayIso }).where(eq(customers.id, cust.id));
    }
    await tx.update(salesOrders).set({ fulfillmentStatus: "DELIVERED_FULL" }).where(eq(salesOrders.id, order.id));

    const glLines: GlJournalLineInput[] = [];
    if (cashCents > BI_ZERO) glLines.push({ accountCode: SYSTEM_GL_CODES.CASH_ON_HAND, debitCents: cashCents });
    if (cardCents > BI_ZERO) glLines.push({ accountCode: SYSTEM_GL_CODES.BANK_MAIN, debitCents: cardCents });
    if (creditCents > BI_ZERO) glLines.push({ accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, debitCents: creditCents, partyCustomerId: cust.id });
    glLines.push({ accountCode: SYSTEM_GL_CODES.SALES_REVENUE, creditCents: netCents });
    if (cogsCents > BI_ZERO) {
      glLines.push({ accountCode: SYSTEM_GL_CODES.COGS_DISTRIBUTOR, debitCents: cogsCents });
      glLines.push({ accountCode: SYSTEM_GL_CODES.INVENTORY_OWN, creditCents: cogsCents });
    }
    await postBalancedJournalEntryInTx(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      entryDate: todayIso,
      sourceType: "POS_COUNTER_INVOICE",
      sourceDocumentId: inv.id,
      narration: `Desk Invoice ${invoiceNumber} from ${order.orderNumber} · ${cust.shopOrBuyerName}`,
      roznamchaCashInCents: cashCents + cardCents,
      lines: glLines,
    });

    await writeSalesAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "CONVERT_ORDER_TO_DESK_INVOICE",
      entityTable: "sales_invoices",
      entityId: inv.id,
      newValues: { orderNumber: order.orderNumber, invoiceNumber, netPayableAmount: order.netPayableAmount },
      meta,
    });
    return {
      result: { orderId: order.id, status: "DELIVERED_FULL", invoiceNumber },
      notif: { order, customerName, invoiceNumber },
    };
  });

  scheduleNotificationsAfter(() =>
    emitOrderLifecycleNotifications({
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actorName: session.fullName,
      action: v.action,
      orderId: txOut.notif.order.id,
      orderNumber: txOut.notif.order.orderNumber,
      customerId: txOut.notif.order.customerId,
      customerName: txOut.notif.customerName,
      bookedByUserId: txOut.notif.order.bookedByUserId,
      netPayableAmount: txOut.notif.order.netPayableAmount,
      invoiceNumber: txOut.notif.invoiceNumber,
      reason: v.reason,
    })
  );
  return txOut.result;
}
