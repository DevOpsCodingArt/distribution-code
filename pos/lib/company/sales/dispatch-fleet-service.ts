import { and, eq, inArray, sql } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { inventoryBatches, stockBalances, stockReservations } from "@/db/schema/04-warehouse-fefo-depot";
import { customers, dispatchLoadSheets, salesInvoices, salesOrderLines, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import { paymentCollections } from "@/db/schema/08-finance-roznamcha-gl";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { type GlJournalLineInput, postBalancedJournalEntryInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { fromCents, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import { type DispatchOrShiftEvent, emitDispatchAndShiftNotifications } from "@/lib/notifications/emit-dispatch-shift";
import { buildSalesPermissions, makeSalesCode, sanitizeEpodPhotoKey, writeSalesAudit } from "./sales-route-helpers";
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

  const out = await withTenantContext(session.activeTenantId, async (tx) => {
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
        tenantId: session.activeTenantId, warehouseId: v.warehouseId, routeBeatId: v.routeBeatId,
        driverUserId: v.driverUserId, loadSheetNumber, vehiclePlateNumber: v.vehiclePlateNumber,
        dispatchDate: v.dispatchDate, totalInvoicesCount: ordRows.length, isDispatchedFromGate: false,
      })
      .returning();

    const custIds = [...new Set(ordRows.map((o) => o.customerId))];
    const [custRows, allRes, allLines] = await Promise.all([
      tx.select({ id: customers.id, shopOrBuyerName: customers.shopOrBuyerName }).from(customers)
        .where(and(eq(customers.tenantId, session.activeTenantId), inArray(customers.id, custIds))),
      tx.select({
        id: stockReservations.id, salesOrderId: stockReservations.salesOrderId, productId: stockReservations.productId,
        batchId: stockReservations.batchId, qty: stockReservations.reservedBaseQty, warehouseId: stockBalances.warehouseId,
      }).from(stockReservations).innerJoin(stockBalances, eq(stockReservations.stockBalanceId, stockBalances.id))
        .where(and(eq(stockReservations.tenantId, session.activeTenantId), inArray(stockReservations.salesOrderId, v.orderIds), eq(stockReservations.status, "ACTIVE_LOCK"))),
      tx.select({ allocatedBatchId: salesOrderLines.allocatedBatchId }).from(salesOrderLines)
        .where(and(eq(salesOrderLines.tenantId, session.activeTenantId), inArray(salesOrderLines.salesOrderId, v.orderIds))),
    ]);

    const batchIds = [...new Set([...allRes.map((r) => r.batchId), ...allLines.map((l) => l.allocatedBatchId).filter((x): x is string => Boolean(x))])];
    const batchRows = batchIds.length
      ? await tx.select({ id: inventoryBatches.id, cost: inventoryBatches.landedUnitCost }).from(inventoryBatches)
          .where(and(eq(inventoryBatches.tenantId, session.activeTenantId), inArray(inventoryBatches.id, batchIds)))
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
            tenantId: session.activeTenantId, salesOrderId: ord.id, customerId: ord.customerId,
            dispatchLoadSheetId: sheet.id, invoiceNumber, invoiceDate: v.dispatchDate,
            grossAmount: ord.grossTotalAmount,
            totalDiscountAmount: fromCents(toCents(ord.bargainDiscountTotal) + toCents(ord.schemeDiscountTotal)),
            totalTaxAmount: ord.taxTotalAmount, netPayableAmount: ord.netPayableAmount,
            balanceDueOnKhata: ord.netPayableAmount, epodStatus: "IN_TRANSIT",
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
          tenantId: session.activeTenantId, actorUserId: session.userId, entryDate: v.dispatchDate,
          sourceType: "ROUTE_DELIVERY_INVOICE", sourceDocumentId: inv.id,
          narration: `Route Dispatch ${invoiceNumber} (${loadSheetNumber}) · ${custMap.get(ord.customerId)?.shopOrBuyerName ?? "Shop"}`,
          lines: glLines,
        });
      })
    );

    await Promise.all(
      [...arDeltaByCust.entries()].map(([custId, delta]) => {
        const deltaStr = fromCents(delta);
        return tx.update(customers)
          .set({ currentOutstandingBalance: sql`(${customers.currentOutstandingBalance} + ${deltaStr}::numeric(14,2))`, lastOrderDate: v.dispatchDate })
          .where(and(eq(customers.id, custId), eq(customers.tenantId, session.activeTenantId)));
      })
    );

    await writeSalesAudit(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "CREATE_DISPATCH_LOAD_SHEET",
      entityTable: "dispatch_load_sheets", entityId: sheet.id,
      newValues: { loadSheetNumber, driverUserId: v.driverUserId, orderCount: ordRows.length }, meta,
    });
    return { loadSheetId: sheet.id, loadSheetNumber, invoicesCount: ordRows.length };
  });

  scheduleNotificationsAfter(() =>
    emitDispatchAndShiftNotifications({
      kind: "LOAD_SHEET_CREATED", tenantId: session.activeTenantId, actorUserId: session.userId,
      loadSheetId: out.loadSheetId, loadSheetNumber: out.loadSheetNumber,
      driverUserId: v.driverUserId, vehiclePlateNumber: v.vehiclePlateNumber, invoicesCount: out.invoicesCount,
    })
  );
  return out;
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

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    if (v.action === "GATE_DISPATCH") {
      if (!perms.canManageAllFleet) throw new AuthError("FORBIDDEN", 403, "Only fleet/warehouse managers can release load sheets from gate.");
      if (!v.loadSheetId) throw new SalesDomainError("VALIDATION_ERROR", "loadSheetId required.", 400);
      const [sheet] = await tx.select().from(dispatchLoadSheets).where(and(eq(dispatchLoadSheets.id, v.loadSheetId), eq(dispatchLoadSheets.tenantId, session.activeTenantId))).limit(1);
      if (!sheet) throw new SalesDomainError("NOT_FOUND", "Load sheet not found.", 404);

      await tx.update(dispatchLoadSheets).set({ isDispatchedFromGate: true }).where(eq(dispatchLoadSheets.id, sheet.id));
      const stops = await tx
        .select({
          orderId: salesOrders.id, orderNumber: salesOrders.orderNumber, customerId: salesOrders.customerId,
          bookedByUserId: salesOrders.bookedByUserId, netPayableAmount: salesOrders.netPayableAmount,
        })
        .from(salesInvoices)
        .innerJoin(salesOrders, eq(salesInvoices.salesOrderId, salesOrders.id))
        .where(and(eq(salesInvoices.tenantId, session.activeTenantId), eq(salesInvoices.dispatchLoadSheetId, sheet.id)));
      if (stops.length > 0) {
        await tx.update(salesOrders).set({ fulfillmentStatus: "INVOICED_DISPATCHED" })
          .where(and(eq(salesOrders.tenantId, session.activeTenantId), inArray(salesOrders.id, stops.map((i) => i.orderId))));
      }
      await writeSalesAudit(tx, {
        tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "GATE_DISPATCH_LOAD_SHEET",
        entityTable: "dispatch_load_sheets", entityId: sheet.id,
        newValues: { loadSheetNumber: sheet.loadSheetNumber, isDispatchedFromGate: true }, meta,
      });
      const event: DispatchOrShiftEvent = {
        kind: "GATE_DISPATCHED", tenantId: session.activeTenantId, actorUserId: session.userId,
        loadSheetId: sheet.id, loadSheetNumber: sheet.loadSheetNumber, driverUserId: sheet.driverUserId, stops,
      };
      return { status: "IN_TRANSIT", event };
    }

    if (!v.invoiceId) throw new SalesDomainError("VALIDATION_ERROR", "invoiceId required.", 400);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${session.activeTenantId}|EPOD|${v.invoiceId}`}))`);
    const [invRow] = await tx
      .select({
        inv: salesInvoices,
        orderNumber: salesOrders.orderNumber,
        bookedByUserId: salesOrders.bookedByUserId,
        customerName: customers.shopOrBuyerName,
      })
      .from(salesInvoices)
      .innerJoin(salesOrders, eq(salesInvoices.salesOrderId, salesOrders.id))
      .innerJoin(customers, eq(salesInvoices.customerId, customers.id))
      .where(and(eq(salesInvoices.id, v.invoiceId), eq(salesInvoices.tenantId, session.activeTenantId)))
      .limit(1);
    if (!invRow) throw new SalesDomainError("NOT_FOUND", "Invoice not found.", 404);
    const { inv } = invRow;
    if (inv.epodStatus !== "IN_TRANSIT") {
      throw new SalesDomainError("VALIDATION_ERROR", `Delivery stop for ${inv.invoiceNumber} is already finalized (${inv.epodStatus}).`, 400);
    }

    if (inv.dispatchLoadSheetId && !perms.canManageAllFleet) {
      const [sheet] = await tx.select({ driver: dispatchLoadSheets.driverUserId }).from(dispatchLoadSheets)
        .where(and(eq(dispatchLoadSheets.id, inv.dispatchLoadSheetId), eq(dispatchLoadSheets.tenantId, session.activeTenantId))).limit(1);
      if (sheet && sheet.driver !== session.userId) {
        throw new AuthError("FORBIDDEN", 403, "You can only confirm e-POD stops assigned to your own load sheet.");
      }
    }

    const photoKey = sanitizeEpodPhotoKey(session, v.epodPhotoKey);
    const consumedSlices = await tx
      .select({
        productId: stockReservations.productId, batchId: stockReservations.batchId,
        qty: stockReservations.reservedBaseQty, whId: stockBalances.warehouseId, landedCost: inventoryBatches.landedUnitCost,
      })
      .from(stockReservations)
      .innerJoin(stockBalances, eq(stockReservations.stockBalanceId, stockBalances.id))
      .innerJoin(inventoryBatches, eq(stockReservations.batchId, inventoryBatches.id))
      .where(and(eq(stockReservations.tenantId, session.activeTenantId), eq(stockReservations.salesOrderId, inv.salesOrderId), eq(stockReservations.status, "CONSUMED_BY_INVOICE")));

    let reversedCogsCents = BI_ZERO;
    await Promise.all(
      consumedSlices.map(async (s) => {
        const q = toScale4(s.qty);
        reversedCogsCents += roundDivHalfUp(toCents(s.landedCost) * q, BI_SCALE4);
        await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: s.whId, productId: s.productId, batchId: s.batchId, bucket: "IN_TRANSIT_GIT", deltaScale4: -q });
        if (v.epodMode === "REJECTED_AT_DOORSTEP") {
          await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: s.whId, productId: s.productId, batchId: s.batchId, bucket: "SALEABLE", deltaScale4: q });
        }
      })
    );

    const isRejected = v.epodMode === "REJECTED_AT_DOORSTEP";
    await tx.update(salesInvoices).set({
      epodStatus: v.epodMode, deliveryOtpCode: v.deliveryOtpCode,
      epodSignatureOrPhotoUrl: photoKey, deliveredAt: new Date(),
      ...(isRejected ? { balanceDueOnKhata: "0.00" } : {}),
    }).where(eq(salesInvoices.id, inv.id));

    await tx.update(salesOrders).set({ fulfillmentStatus: isRejected ? "CANCELLED_OR_REJECTED" : "DELIVERED_FULL" }).where(eq(salesOrders.id, inv.salesOrderId));

    if (isRejected) {
      const dueCents = toCents(inv.balanceDueOnKhata);
      if (dueCents > BI_ZERO) {
        const dueStr = fromCents(dueCents);
        await tx.update(customers).set({ currentOutstandingBalance: sql`(${customers.currentOutstandingBalance} - ${dueStr}::numeric(14,2))` })
          .where(and(eq(customers.id, inv.customerId), eq(customers.tenantId, session.activeTenantId)));
      }
      const netCents = toCents(inv.netPayableAmount);
      const revLines: GlJournalLineInput[] = [
        ...(netCents > BI_ZERO ? [{ accountCode: SYSTEM_GL_CODES.SALES_REVENUE, debitCents: netCents }, { accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, creditCents: netCents, partyCustomerId: inv.customerId }] : []),
        ...(reversedCogsCents > BI_ZERO ? [{ accountCode: SYSTEM_GL_CODES.INVENTORY_OWN, debitCents: reversedCogsCents }, { accountCode: SYSTEM_GL_CODES.COGS_DISTRIBUTOR, creditCents: reversedCogsCents }] : []),
      ];
      if (revLines.length >= 2) {
        await postBalancedJournalEntryInTx(tx, {
          tenantId: session.activeTenantId, actorUserId: session.userId,
          entryDate: new Date().toISOString().slice(0, 10), sourceType: "ROUTE_DELIVERY_INVOICE",
          sourceDocumentId: inv.id, narration: `Doorstep Rejection Reversal ${inv.invoiceNumber}`, lines: revLines,
        });
      }
    } else {
      const codCents = toCents(v.codCollectedRs);
      if (codCents > BI_ZERO) {
        await tx.insert(paymentCollections).values({
          tenantId: session.activeTenantId, customerId: inv.customerId, collectedByUserId: session.userId,
          provisionalReceiptNumber: makeSalesCode("COD"), paymentMode: "CASH",
          amountCollected: fromCents(codCents), verificationStatus: "PROVISIONAL_COLLECTED_IN_FIELD",
        });
      }
    }

    await writeSalesAudit(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "CONFIRM_EPOD_STOP",
      entityTable: "sales_invoices", entityId: inv.id,
      newValues: { invoiceNumber: inv.invoiceNumber, epodStatus: v.epodMode, codCollectedRs: v.codCollectedRs }, meta,
    });
    const event: DispatchOrShiftEvent = {
      kind: "EPOD_STOP", tenantId: session.activeTenantId, actorUserId: session.userId, actorName: session.fullName,
      invoiceId: inv.id, invoiceNumber: inv.invoiceNumber, orderNumber: invRow.orderNumber,
      customerId: inv.customerId, customerName: invRow.customerName, bookedByUserId: invRow.bookedByUserId,
      isRejected, codCollectedRs: v.codCollectedRs,
    };
    return { status: v.epodMode, event };
  });

  scheduleNotificationsAfter(() => emitDispatchAndShiftNotifications(txOut.event));
  return { status: txOut.status };
}
