import { and, eq, inArray } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { inventoryBatches, stockBalances, stockReservations } from "@/db/schema/04-warehouse-fefo-depot";
import {
  customers,
  dispatchLoadSheets,
  salesInvoices,
  salesOrderLines,
  salesOrders,
} from "@/db/schema/06-customer-schemes-sales";
import { paymentCollections } from "@/db/schema/08-finance-roznamcha-gl";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { type GlJournalLineInput, postBalancedJournalEntryInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { fromCents, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import {
  buildSalesPermissions,
  makeSalesCode,
  sanitizeEpodPhotoKey,
  writeSalesAudit,
} from "./sales-route-helpers";
import { createLoadSheetSchema, dispatchActionSchema, validateSalesSchema } from "./sales-schemas";
import { type SalesAuditMeta, SalesDomainError } from "./sales-types";
import { adjustStockBucketInTx } from "./stock-bucket-ops";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

export async function createDispatchLoadSheet(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: SalesAuditMeta
): Promise<{ loadSheetId: string; loadSheetNumber: string; invoicesCount: number }> {
  const perms = buildSalesPermissions(session);
  if (!perms.canManageAllFleet) {
    throw new AuthError("FORBIDDEN", 403, "Requires warehouse or fleet manager permission to create load sheets.");
  }
  const parsed = validateSalesSchema(createLoadSheetSchema, body);
  if (!parsed.ok) throw new SalesDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const ordRows = await tx
      .select()
      .from(salesOrders)
      .where(and(eq(salesOrders.tenantId, session.activeTenantId), inArray(salesOrders.id, v.orderIds)));
    if (ordRows.length === 0) throw new SalesDomainError("NOT_FOUND", "No valid orders selected.", 404);

    for (const o of ordRows) {
      if (o.creditGateStatus.startsWith("HELD_")) {
        throw new SalesDomainError("CREDIT_GATE_BLOCKED", `Order ${o.orderNumber} is on credit hold. Approve it first.`, 403);
      }
      if (o.fulfillmentStatus !== "SOFT_LOCKED_PENDING" && o.fulfillmentStatus !== "APPROVED_FOR_PICKING") {
        throw new SalesDomainError("VALIDATION_ERROR", `Order ${o.orderNumber} is not eligible for load sheet (${o.fulfillmentStatus}).`, 400);
      }
    }

    const loadSheetNumber = makeSalesCode("LS");
    const [sheet] = await tx
      .insert(dispatchLoadSheets)
      .values({
        tenantId: session.activeTenantId,
        warehouseId: v.warehouseId,
        routeBeatId: v.routeBeatId,
        driverUserId: v.driverUserId,
        loadSheetNumber,
        vehiclePlateNumber: v.vehiclePlateNumber,
        dispatchDate: v.dispatchDate,
        totalInvoicesCount: ordRows.length,
        isDispatchedFromGate: false,
      })
      .returning();

    const custIds = [...new Set(ordRows.map((o) => o.customerId))];
    const [custRows, allRes, allLines] = await Promise.all([
      tx.select().from(customers).where(inArray(customers.id, custIds)),
      tx
        .select({
          id: stockReservations.id,
          salesOrderId: stockReservations.salesOrderId,
          productId: stockReservations.productId,
          batchId: stockReservations.batchId,
          qty: stockReservations.reservedBaseQty,
          warehouseId: stockBalances.warehouseId,
        })
        .from(stockReservations)
        .innerJoin(stockBalances, eq(stockReservations.stockBalanceId, stockBalances.id))
        .where(and(inArray(stockReservations.salesOrderId, v.orderIds), eq(stockReservations.status, "ACTIVE_LOCK"))),
      tx.select().from(salesOrderLines).where(inArray(salesOrderLines.salesOrderId, v.orderIds)),
    ]);

    const batchIds = [...new Set([...allRes.map((r) => r.batchId), ...allLines.map((l) => l.allocatedBatchId).filter((x): x is string => Boolean(x))])];
    const batchRows = batchIds.length
      ? await tx.select({ id: inventoryBatches.id, cost: inventoryBatches.landedUnitCost }).from(inventoryBatches).where(inArray(inventoryBatches.id, batchIds))
      : [];
    const costMap = new Map(batchRows.map((b) => [b.id, b.cost]));
    const custMap = new Map(custRows.map((c) => [c.id, c]));
    const resByOrd = new Map<string, typeof allRes>();
    for (const r of allRes) {
      const list = resByOrd.get(r.salesOrderId) ?? [];
      list.push(r);
      resByOrd.set(r.salesOrderId, list);
    }

    const arDeltaByCust = new Map<string, bigint>();
    await Promise.all(
      ordRows.map(async (ord) => {
        const ordRes = resByOrd.get(ord.id) ?? [];
        let cogsCents = BI_ZERO;
        await Promise.all(
          ordRes.map(async (r) => {
            const q = toScale4(r.qty);
            cogsCents += roundDivHalfUp(toCents(costMap.get(r.batchId) ?? "0.00") * q, BI_SCALE4);
            await tx.update(stockReservations).set({ status: "CONSUMED_BY_INVOICE" }).where(eq(stockReservations.id, r.id));
            await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: r.warehouseId, productId: r.productId, batchId: r.batchId, bucket: "SOFT_LOCKED_RESERVED", deltaScale4: -q });
            await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: r.warehouseId, productId: r.productId, batchId: r.batchId, bucket: "IN_TRANSIT_GIT", deltaScale4: q });
          })
        );

        const invoiceNumber = makeSalesCode("INV");
        const netCents = toCents(ord.netPayableAmount);
        arDeltaByCust.set(ord.customerId, (arDeltaByCust.get(ord.customerId) ?? BI_ZERO) + netCents);

        const [inv] = await tx
          .insert(salesInvoices)
          .values({
            tenantId: session.activeTenantId,
            salesOrderId: ord.id,
            customerId: ord.customerId,
            dispatchLoadSheetId: sheet.id,
            invoiceNumber,
            invoiceDate: v.dispatchDate,
            grossAmount: ord.grossTotalAmount,
            totalDiscountAmount: fromCents(toCents(ord.bargainDiscountTotal) + toCents(ord.schemeDiscountTotal)),
            totalTaxAmount: ord.taxTotalAmount,
            netPayableAmount: ord.netPayableAmount,
            balanceDueOnKhata: ord.netPayableAmount,
            epodStatus: "IN_TRANSIT",
          })
          .returning({ id: salesInvoices.id });

        await tx.update(salesOrders).set({ fulfillmentStatus: "PACKED_ON_LOAD_SHEET" }).where(eq(salesOrders.id, ord.id));

        const glLines: GlJournalLineInput[] = [
          { accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, debitCents: netCents, partyCustomerId: ord.customerId },
          { accountCode: SYSTEM_GL_CODES.SALES_REVENUE, creditCents: netCents },
        ];
        if (cogsCents > BI_ZERO) {
          glLines.push({ accountCode: SYSTEM_GL_CODES.COGS_DISTRIBUTOR, debitCents: cogsCents });
          glLines.push({ accountCode: SYSTEM_GL_CODES.INVENTORY_OWN, creditCents: cogsCents });
        }
        await postBalancedJournalEntryInTx(tx, {
          tenantId: session.activeTenantId,
          actorUserId: session.userId,
          entryDate: v.dispatchDate,
          sourceType: "ROUTE_DELIVERY_INVOICE",
          sourceDocumentId: inv.id,
          narration: `Route Dispatch ${invoiceNumber} (${loadSheetNumber}) · ${custMap.get(ord.customerId)?.shopOrBuyerName ?? "Shop"}`,
          lines: glLines,
        });
      })
    );

    await Promise.all(
      [...arDeltaByCust.entries()].map(([custId, delta]) => {
        const cur = custMap.get(custId);
        if (!cur) return Promise.resolve();
        return tx
          .update(customers)
          .set({ currentOutstandingBalance: fromCents(toCents(cur.currentOutstandingBalance) + delta), lastOrderDate: v.dispatchDate })
          .where(eq(customers.id, custId));
      })
    );

    await writeSalesAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "CREATE_DISPATCH_LOAD_SHEET",
      entityTable: "dispatch_load_sheets",
      entityId: sheet.id,
      newValues: { loadSheetNumber, driverUserId: v.driverUserId, orderCount: ordRows.length },
      meta,
    });
    return { loadSheetId: sheet.id, loadSheetNumber, invoicesCount: ordRows.length };
  });
}

export async function handleDispatchAction(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: SalesAuditMeta
): Promise<{ status: string }> {
  const perms = buildSalesPermissions(session);
  if (!perms.canDispatchFleet) throw new AuthError("FORBIDDEN", 403, "Requires dispatch.manage_epod permission.");
  const parsed = validateSalesSchema(dispatchActionSchema, body);
  if (!parsed.ok) throw new SalesDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    if (v.action === "GATE_DISPATCH") {
      if (!perms.canManageAllFleet) throw new AuthError("FORBIDDEN", 403, "Only fleet/warehouse managers can release load sheets from gate.");
      if (!v.loadSheetId) throw new SalesDomainError("VALIDATION_ERROR", "loadSheetId required.", 400);
      const [sheet] = await tx.select().from(dispatchLoadSheets).where(and(eq(dispatchLoadSheets.id, v.loadSheetId), eq(dispatchLoadSheets.tenantId, session.activeTenantId))).limit(1);
      if (!sheet) throw new SalesDomainError("NOT_FOUND", "Load sheet not found.", 404);

      await tx.update(dispatchLoadSheets).set({ isDispatchedFromGate: true }).where(eq(dispatchLoadSheets.id, sheet.id));
      const invs = await tx.select({ orderId: salesInvoices.salesOrderId }).from(salesInvoices).where(eq(salesInvoices.dispatchLoadSheetId, sheet.id));
      if (invs.length > 0) {
        await tx.update(salesOrders).set({ fulfillmentStatus: "INVOICED_DISPATCHED" }).where(inArray(salesOrders.id, invs.map((i) => i.orderId)));
      }
      await writeSalesAudit(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "GATE_DISPATCH_LOAD_SHEET",
        entityTable: "dispatch_load_sheets",
        entityId: sheet.id,
        newValues: { loadSheetNumber: sheet.loadSheetNumber, isDispatchedFromGate: true },
        meta,
      });
      return { status: "IN_TRANSIT" };
    }

    if (!v.invoiceId) throw new SalesDomainError("VALIDATION_ERROR", "invoiceId required.", 400);
    const [inv] = await tx.select().from(salesInvoices).where(and(eq(salesInvoices.id, v.invoiceId), eq(salesInvoices.tenantId, session.activeTenantId))).limit(1);
    if (!inv) throw new SalesDomainError("NOT_FOUND", "Invoice not found.", 404);

    if (inv.dispatchLoadSheetId && !perms.canManageAllFleet) {
      const [sheet] = await tx.select({ driver: dispatchLoadSheets.driverUserId }).from(dispatchLoadSheets).where(eq(dispatchLoadSheets.id, inv.dispatchLoadSheetId)).limit(1);
      if (sheet && sheet.driver !== session.userId) {
        throw new AuthError("FORBIDDEN", 403, "You can only confirm e-POD stops assigned to your own load sheet.");
      }
    }

    const photoKey = sanitizeEpodPhotoKey(session, v.epodPhotoKey);
    const ordLines = await tx
      .select({ productId: salesOrderLines.productId, batchId: salesOrderLines.allocatedBatchId, baseQty: salesOrderLines.orderedBaseQty, whId: salesOrders.warehouseId })
      .from(salesOrderLines)
      .innerJoin(salesOrders, eq(salesOrderLines.salesOrderId, salesOrders.id))
      .where(eq(salesOrderLines.salesOrderId, inv.salesOrderId));

    await Promise.all(
      ordLines.map(async (l) => {
        if (!l.batchId) return;
        const q = toScale4(l.baseQty);
        await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: l.whId, productId: l.productId, batchId: l.batchId, bucket: "IN_TRANSIT_GIT", deltaScale4: -q }).catch(() => undefined);
        if (v.epodMode === "REJECTED_AT_DOORSTEP") {
          await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: l.whId, productId: l.productId, batchId: l.batchId, bucket: "SALEABLE", deltaScale4: q });
        }
      })
    );

    await tx
      .update(salesInvoices)
      .set({ epodStatus: v.epodMode, deliveryOtpCode: v.deliveryOtpCode, epodSignatureOrPhotoUrl: photoKey, deliveredAt: new Date() })
      .where(eq(salesInvoices.id, inv.id));

    await tx
      .update(salesOrders)
      .set({ fulfillmentStatus: v.epodMode === "REJECTED_AT_DOORSTEP" ? "CANCELLED_OR_REJECTED" : "DELIVERED_FULL" })
      .where(eq(salesOrders.id, inv.salesOrderId));

    const codCents = toCents(v.codCollectedRs);
    if (codCents > BI_ZERO && v.epodMode !== "REJECTED_AT_DOORSTEP") {
      await tx.insert(paymentCollections).values({
        tenantId: session.activeTenantId,
        customerId: inv.customerId,
        collectedByUserId: session.userId,
        provisionalReceiptNumber: makeSalesCode("COD"),
        paymentMode: "CASH",
        amountCollected: fromCents(codCents),
        verificationStatus: "PROVISIONAL_COLLECTED_IN_FIELD",
      });
    }

    await writeSalesAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "CONFIRM_EPOD_STOP",
      entityTable: "sales_invoices",
      entityId: inv.id,
      newValues: { invoiceNumber: inv.invoiceNumber, epodStatus: v.epodMode, codCollectedRs: v.codCollectedRs },
      meta,
    });
    return { status: v.epodMode };
  });
}
