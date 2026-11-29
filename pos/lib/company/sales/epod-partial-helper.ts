import { and, eq, sql } from "drizzle-orm";
import type { DatabaseTransaction } from "@/db";
import { customers, salesInvoices, salesOrderLines, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import { paymentCollections } from "@/db/schema/08-finance-roznamcha-gl";
import { type GlJournalLineInput, postBalancedJournalEntryInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { fromCents, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import { makeSalesCode } from "./sales-route-helpers";
import { SalesDomainError } from "./sales-types";
import { adjustStockBucketInTx } from "./stock-bucket-ops";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

export interface ConsumedSliceRow {
  productId: string;
  batchId: string;
  qty: string;
  whId: string;
  landedCost: string;
}

export async function handlePartialDeliveryEpodInTx(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    actorUserId: string;
    inv: typeof salesInvoices.$inferSelect;
    deliveredLines: Array<{ productId: string; deliveredBaseQty: string }>;
    consumedSlices: ConsumedSliceRow[];
    codCents: bigint;
    photoKey: string | null;
    deliveryOtpCode: string | null;
  }
): Promise<void> {
  const { inv, deliveredLines, consumedSlices, codCents } = params;
  if (deliveredLines.length === 0) {
    throw new SalesDomainError("VALIDATION_ERROR", "Specify delivered quantities per SKU for partial delivery.", 400);
  }

  const orderLines = await tx
    .select()
    .from(salesOrderLines)
    .where(and(eq(salesOrderLines.tenantId, params.tenantId), eq(salesOrderLines.salesOrderId, inv.salesOrderId)));

  const deliveredByProd = new Map<string, bigint>();
  for (const d of deliveredLines) {
    deliveredByProd.set(d.productId, (deliveredByProd.get(d.productId) ?? BI_ZERO) + toScale4(d.deliveredBaseQty));
  }

  let totalOrderedScale4 = BI_ZERO;
  let totalDeliveredScale4 = BI_ZERO;
  let totalReturnedScale4 = BI_ZERO;
  let totalLineNetCents = BI_ZERO;
  let returnedLineNetCents = BI_ZERO;
  const returnedByProd = new Map<string, bigint>();

  for (const ol of orderLines) {
    const ordQty = toScale4(ol.orderedBaseQty);
    const delQty = deliveredByProd.get(ol.productId) ?? ordQty;
    if (delQty < BI_ZERO || delQty > ordQty) {
      throw new SalesDomainError("VALIDATION_ERROR", "Delivered quantity must be between 0 and ordered base quantity.", 400);
    }
    const retQty = ordQty - delQty;
    totalOrderedScale4 += ordQty;
    totalDeliveredScale4 += delQty;
    totalReturnedScale4 += retQty;
    const lineNet = toCents(ol.lineNetTotal);
    totalLineNetCents += lineNet;
    if (retQty > BI_ZERO) {
      returnedByProd.set(ol.productId, (returnedByProd.get(ol.productId) ?? BI_ZERO) + retQty);
      returnedLineNetCents += roundDivHalfUp(lineNet * retQty, ordQty);
    }
  }

  if (totalOrderedScale4 <= BI_ZERO || totalReturnedScale4 <= BI_ZERO) {
    throw new SalesDomainError("VALIDATION_ERROR", "Partial delivery requires at least one returned unit; use Delivered for full drop.", 400);
  }
  if (totalDeliveredScale4 <= BI_ZERO) {
    throw new SalesDomainError("VALIDATION_ERROR", "Use Rejected at Doorstep when zero units are delivered.", 400);
  }

  let returnedCogsCents = BI_ZERO;
  const remainingReturnByProd = new Map(returnedByProd);
  for (const s of consumedSlices) {
    const q = toScale4(s.qty);
    await adjustStockBucketInTx(tx, {
      tenantId: params.tenantId,
      warehouseId: s.whId,
      productId: s.productId,
      batchId: s.batchId,
      bucket: "IN_TRANSIT_GIT",
      deltaScale4: -q,
    });

    const remRet = remainingReturnByProd.get(s.productId) ?? BI_ZERO;
    if (remRet > BI_ZERO) {
      const restore = remRet < q ? remRet : q;
      remainingReturnByProd.set(s.productId, remRet - restore);
      returnedCogsCents += roundDivHalfUp(toCents(s.landedCost) * restore, BI_SCALE4);
      await adjustStockBucketInTx(tx, {
        tenantId: params.tenantId,
        warehouseId: s.whId,
        productId: s.productId,
        batchId: s.batchId,
        bucket: "SALEABLE",
        deltaScale4: restore,
      });
    }
  }

  const origNetCents = toCents(inv.netPayableAmount);
  const returnedNetCents = totalLineNetCents > BI_ZERO
    ? roundDivHalfUp(origNetCents * returnedLineNetCents, totalLineNetCents)
    : BI_ZERO;
  const nextNetCents = origNetCents > returnedNetCents ? origNetCents - returnedNetCents : BI_ZERO;
  if (codCents > nextNetCents) {
    throw new SalesDomainError("VALIDATION_ERROR", `COD collected (Rs. ${fromCents(codCents)}) exceeds delivered invoice net (Rs. ${fromCents(nextNetCents)}).`, 400);
  }

  const origDueCents = toCents(inv.balanceDueOnKhata);
  const nextDueCents = origDueCents > returnedNetCents ? origDueCents - returnedNetCents : BI_ZERO;

  await tx
    .update(salesInvoices)
    .set({
      epodStatus: "PARTIAL_DELIVERY_EXCEPTION",
      netPayableAmount: fromCents(nextNetCents),
      balanceDueOnKhata: fromCents(nextDueCents),
      epodSignatureOrPhotoUrl: params.photoKey,
      ...(params.deliveryOtpCode ? { deliveryOtpCode: params.deliveryOtpCode } : {}),
      deliveredAt: new Date(),
    })
    .where(eq(salesInvoices.id, inv.id));

  await tx.update(salesOrders).set({ fulfillmentStatus: "DELIVERED_PARTIAL" }).where(eq(salesOrders.id, inv.salesOrderId));

  if (returnedNetCents > BI_ZERO) {
    const arRevStr = fromCents(returnedNetCents);
    await tx
      .update(customers)
      .set({ currentOutstandingBalance: sql`(${customers.currentOutstandingBalance} - ${arRevStr}::numeric(14,2))` })
      .where(and(eq(customers.id, inv.customerId), eq(customers.tenantId, params.tenantId)));
  }

  const revLines: GlJournalLineInput[] = [
    ...(returnedNetCents > BI_ZERO
      ? [
          { accountCode: SYSTEM_GL_CODES.SALES_REVENUE, debitCents: returnedNetCents },
          { accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, creditCents: returnedNetCents, partyCustomerId: inv.customerId },
        ]
      : []),
    ...(returnedCogsCents > BI_ZERO
      ? [
          { accountCode: SYSTEM_GL_CODES.INVENTORY_OWN, debitCents: returnedCogsCents },
          { accountCode: SYSTEM_GL_CODES.COGS_DISTRIBUTOR, creditCents: returnedCogsCents },
        ]
      : []),
  ];
  if (revLines.length >= 2) {
    await postBalancedJournalEntryInTx(tx, {
      tenantId: params.tenantId,
      actorUserId: params.actorUserId,
      entryDate: new Date().toISOString().slice(0, 10),
      sourceType: "ROUTE_DELIVERY_INVOICE",
      sourceDocumentId: inv.id,
      narration: `Partial Delivery Return ${inv.invoiceNumber} (-Rs. ${fromCents(returnedNetCents)})`,
      lines: revLines,
    });
  }

  if (codCents > BI_ZERO) {
    await tx.insert(paymentCollections).values({
      tenantId: params.tenantId,
      customerId: inv.customerId,
      collectedByUserId: params.actorUserId,
      provisionalReceiptNumber: makeSalesCode("COD"),
      paymentMode: "CASH",
      amountCollected: fromCents(codCents),
      verificationStatus: "PROVISIONAL_COLLECTED_IN_FIELD",
    });
  }
}
