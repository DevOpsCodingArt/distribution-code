import { and, eq, inArray, sql } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { inventoryBatches, stockBalances, stockReservations } from "@/db/schema/04-warehouse-fefo-depot";
import {
  customers,
  posShiftSessions,
  salesInvoices,
  salesOrderLines,
  salesOrders,
} from "@/db/schema/06-customer-schemes-sales";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { type GlJournalLineInput, postBalancedJournalEntryInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { fromCents, fromScale4, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import { buildSalesPermissions, makeSalesCode, writeSalesAudit } from "./sales-route-helpers";
import { counterReturnSchema, validateSalesSchema } from "./sales-schemas";
import { type SalesAuditMeta, SalesDomainError } from "./sales-types";
import { adjustStockBucketInTx } from "./stock-bucket-ops";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

export async function processCounterReturnRefund(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: SalesAuditMeta
): Promise<{
  invoiceId: string;
  creditNoteNumber: string;
  refundAmountRs: string;
  remainingKhataDueRs: string;
}> {
  const perms = buildSalesPermissions(session);
  if (!perms.canDeskBill) {
    throw new AuthError("FORBIDDEN", 403, "Requires pos.counter_bill permission to issue POS returns/refunds.");
  }
  const parsed = validateSalesSchema(counterReturnSchema, body);
  if (!parsed.ok) throw new SalesDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${session.activeTenantId}|RET|${v.invoiceId}`}))`);
    const [invRow] = await tx
      .select({ inv: salesInvoices, order: salesOrders, custName: customers.shopOrBuyerName })
      .from(salesInvoices)
      .innerJoin(salesOrders, eq(salesInvoices.salesOrderId, salesOrders.id))
      .innerJoin(customers, eq(salesInvoices.customerId, customers.id))
      .where(and(eq(salesInvoices.id, v.invoiceId), eq(salesInvoices.tenantId, session.activeTenantId)))
      .limit(1);
    if (!invRow) throw new SalesDomainError("NOT_FOUND", "Invoice not found.", 404);
    const { inv, order, custName } = invRow;

    if (inv.epodStatus === "IN_TRANSIT" || inv.epodStatus === "REJECTED_AT_DOORSTEP") {
      throw new SalesDomainError("VALIDATION_ERROR", `Cannot process counter return on ${inv.epodStatus} invoice.`, 400);
    }

    const [orderLines, consumedSlices, priorReturnAudits] = await Promise.all([
      tx.select().from(salesOrderLines).where(and(eq(salesOrderLines.tenantId, session.activeTenantId), eq(salesOrderLines.salesOrderId, order.id))),
      tx.select({
        productId: stockReservations.productId,
        batchId: stockReservations.batchId,
        qty: stockReservations.reservedBaseQty,
        whId: stockBalances.warehouseId,
        landedCost: inventoryBatches.landedUnitCost,
      })
        .from(stockReservations)
        .innerJoin(stockBalances, eq(stockReservations.stockBalanceId, stockBalances.id))
        .innerJoin(inventoryBatches, eq(stockReservations.batchId, inventoryBatches.id))
        .where(and(eq(stockReservations.tenantId, session.activeTenantId), eq(stockReservations.salesOrderId, order.id), eq(stockReservations.status, "CONSUMED_BY_INVOICE"))),
      tx.select({ newValues: immutableAuditLogs.newValues })
        .from(immutableAuditLogs)
        .where(and(eq(immutableAuditLogs.tenantId, session.activeTenantId), eq(immutableAuditLogs.entityTable, "sales_invoices"), eq(immutableAuditLogs.entityId, inv.id), eq(immutableAuditLogs.actionType, "COUNTER_RETURN_REFUND"))),
    ]);

    const prevReturnedByProd = new Map<string, bigint>();
    for (const a of priorReturnAudits) {
      const rec = a.newValues as { refundedByProduct?: Record<string, string> } | null;
      if (rec?.refundedByProduct) {
        for (const [pid, qtyStr] of Object.entries(rec.refundedByProduct)) {
          prevReturnedByProd.set(pid, (prevReturnedByProd.get(pid) ?? BI_ZERO) + toScale4(qtyStr));
        }
      }
    }

    const lineByProd = new Map<string, { ordScale4: bigint; lineNetCents: bigint; fallbackBatchId: string | null }>();
    for (const ol of orderLines) {
      const prev = lineByProd.get(ol.productId);
      lineByProd.set(ol.productId, {
        ordScale4: (prev?.ordScale4 ?? BI_ZERO) + toScale4(ol.orderedBaseQty),
        lineNetCents: (prev?.lineNetCents ?? BI_ZERO) + toCents(ol.lineNetTotal),
        fallbackBatchId: prev?.fallbackBatchId ?? ol.allocatedBatchId ?? null,
      });
    }

    const fallbackBatchIds = [...new Set([...lineByProd.values()].map((l) => l.fallbackBatchId).filter((b): b is string => Boolean(b)))];
    const fallbackBatches = fallbackBatchIds.length
      ? await tx.select({ id: inventoryBatches.id, landedCost: inventoryBatches.landedUnitCost }).from(inventoryBatches).where(and(eq(inventoryBatches.tenantId, session.activeTenantId), inArray(inventoryBatches.id, fallbackBatchIds)))
      : [];
    const fallbackCostMap = new Map(fallbackBatches.map((b) => [b.id, b.landedCost]));

    let totalLineNetCents = BI_ZERO;
    for (const info of lineByProd.values()) totalLineNetCents += info.lineNetCents;

    let returnedLineNetCents = BI_ZERO;
    const returnByProd = new Map<string, bigint>();
    for (const reqLine of v.lines) {
      const sold = lineByProd.get(reqLine.productId);
      if (!sold) throw new SalesDomainError("VALIDATION_ERROR", "Returned product is not part of this invoice.", 400);
      const reqScale4 = toScale4(reqLine.returnBaseQty);
      const alreadyRet = prevReturnedByProd.get(reqLine.productId) ?? BI_ZERO;
      const newRet = (returnByProd.get(reqLine.productId) ?? BI_ZERO) + reqScale4;
      if (alreadyRet + newRet > sold.ordScale4) {
        throw new SalesDomainError("VALIDATION_ERROR", `Return quantity exceeds remaining sold balance (${fromScale4(sold.ordScale4 - alreadyRet)} base max).`, 400);
      }
      returnByProd.set(reqLine.productId, newRet);
      returnedLineNetCents += roundDivHalfUp(sold.lineNetCents * reqScale4, sold.ordScale4);
    }

    const origNetCents = toCents(inv.netPayableAmount);
    const alreadyAdjCents = toCents(inv.creditNoteAdjustedAmount);
    const remainingInvCents = origNetCents > alreadyAdjCents ? origNetCents - alreadyAdjCents : BI_ZERO;
    const rawRefundCents = totalLineNetCents > BI_ZERO ? roundDivHalfUp(origNetCents * returnedLineNetCents, totalLineNetCents) : BI_ZERO;
    const refundCents = rawRefundCents > remainingInvCents ? remainingInvCents : rawRefundCents;
    if (refundCents <= BI_ZERO) {
      throw new SalesDomainError("VALIDATION_ERROR", "Invoice has no refundable value remaining.", 400);
    }

    let restoredCogsCents = BI_ZERO;
    const pendingRestock = new Map(returnByProd);
    for (const s of consumedSlices) {
      const rem = pendingRestock.get(s.productId) ?? BI_ZERO;
      if (rem <= BI_ZERO) continue;
      const take = rem < toScale4(s.qty) ? rem : toScale4(s.qty);
      pendingRestock.set(s.productId, rem - take);
      restoredCogsCents += roundDivHalfUp(toCents(s.landedCost) * take, BI_SCALE4);
      await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: s.whId, productId: s.productId, batchId: s.batchId, bucket: v.restockBucket, deltaScale4: take });
    }
    for (const [prodId, rem] of pendingRestock.entries()) {
      if (rem <= BI_ZERO) continue;
      const batchId = lineByProd.get(prodId)?.fallbackBatchId;
      if (!batchId) continue;
      const unitCost = fallbackCostMap.get(batchId) ?? "0.00";
      restoredCogsCents += roundDivHalfUp(toCents(unitCost) * rem, BI_SCALE4);
      await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: order.warehouseId, productId: prodId, batchId, bucket: v.restockBucket, deltaScale4: rem });
    }

    const oldDueCents = toCents(inv.balanceDueOnKhata);
    const khataDueReduction = v.refundMode === "KHATA_CREDIT_NOTE" ? (oldDueCents > refundCents ? refundCents : oldDueCents) : BI_ZERO;
    const nextDueStr = fromCents(oldDueCents - khataDueReduction);
    const nextAdjStr = fromCents(alreadyAdjCents + refundCents);
    const refundStr = fromCents(refundCents);

    await tx
      .update(salesInvoices)
      .set({ creditNoteAdjustedAmount: nextAdjStr, balanceDueOnKhata: nextDueStr })
      .where(eq(salesInvoices.id, inv.id));

    if (v.refundMode === "CASH") {
      const [activeShift] = await tx
        .select({ id: posShiftSessions.id })
        .from(posShiftSessions)
        .where(and(eq(posShiftSessions.tenantId, session.activeTenantId), eq(posShiftSessions.cashierUserId, session.userId), eq(posShiftSessions.isClosed, false)))
        .limit(1);
      if (activeShift) {
        await tx
          .update(posShiftSessions)
          .set({ systemExpectedCash: sql`(${posShiftSessions.systemExpectedCash} - ${refundStr}::numeric(14,2))` })
          .where(and(eq(posShiftSessions.id, activeShift.id), eq(posShiftSessions.tenantId, session.activeTenantId)));
      }
    } else {
      await tx
        .update(customers)
        .set({ currentOutstandingBalance: sql`(${customers.currentOutstandingBalance} - ${refundStr}::numeric(14,2))` })
        .where(and(eq(customers.id, inv.customerId), eq(customers.tenantId, session.activeTenantId)));
    }

    const glLines: GlJournalLineInput[] = [
      { accountCode: SYSTEM_GL_CODES.SALES_RETURNS, debitCents: refundCents },
      v.refundMode === "CASH"
        ? { accountCode: SYSTEM_GL_CODES.CASH_ON_HAND, creditCents: refundCents }
        : { accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, creditCents: refundCents, partyCustomerId: inv.customerId },
      ...(restoredCogsCents > BI_ZERO
        ? [
            { accountCode: SYSTEM_GL_CODES.INVENTORY_OWN, debitCents: restoredCogsCents },
            { accountCode: SYSTEM_GL_CODES.COGS_DISTRIBUTOR, creditCents: restoredCogsCents },
          ]
        : []),
    ];

    const creditNoteNumber = makeSalesCode("SRN");
    await postBalancedJournalEntryInTx(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      entryDate: new Date().toISOString().slice(0, 10),
      sourceType: "POS_COUNTER_RETURN_REFUND",
      sourceDocumentId: inv.id,
      narration: `Sales Return ${creditNoteNumber} on ${inv.invoiceNumber} (${v.refundMode}) · ${custName}`,
      roznamchaCashOutCents: v.refundMode === "CASH" ? refundCents : BI_ZERO,
      lines: glLines,
    });

    const refundedByProduct: Record<string, string> = {};
    for (const [pid, qtyScale4] of returnByProd.entries()) refundedByProduct[pid] = fromScale4(qtyScale4);

    await writeSalesAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "COUNTER_RETURN_REFUND",
      entityTable: "sales_invoices",
      entityId: inv.id,
      oldValues: { creditNoteAdjustedAmount: inv.creditNoteAdjustedAmount, balanceDueOnKhata: inv.balanceDueOnKhata },
      newValues: { creditNoteNumber, refundMode: v.refundMode, restockBucket: v.restockBucket, refundAmountRs: refundStr, refundedByProduct },
      reason: v.reason,
      meta,
    });

    return { invoiceId: inv.id, creditNoteNumber, refundAmountRs: refundStr, remainingKhataDueRs: nextDueStr };
  });
}
