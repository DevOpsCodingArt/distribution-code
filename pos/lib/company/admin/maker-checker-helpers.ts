import { and, eq, gt } from "drizzle-orm";
import type { DatabaseTransaction } from "@/db";
import { makerCheckerApprovals } from "@/db/schema/02-rbac-and-security";
import { inventoryBatches, stockBalances, stockReservations } from "@/db/schema/04-warehouse-fefo-depot";
import { customers, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import { customerClaimsRma, supplierClaimDossiers } from "@/db/schema/07-bidirectional-claims";
import { adjustStockBucketInTx } from "@/lib/company/sales/stock-bucket-ops";
import { postBalancedJournalEntryInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { fromCents, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import { AdminDomainError } from "./admin-types";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

export interface ResolvedApprovalOutcome {
  syncedStatus: string | null;
  orderNumber: string | null;
  customerId: string | null;
}

async function releaseOrderLocksSequentiallyInTx(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    orderId: string;
    actorUserId: string;
    nextStatus: "CANCELLED" | "OVERRIDDEN_BY_POS_PRIORITY";
    note: string;
  }
): Promise<void> {
  const activeLocks = await tx
    .select({
      id: stockReservations.id,
      productId: stockReservations.productId,
      batchId: stockReservations.batchId,
      qty: stockReservations.reservedBaseQty,
      warehouseId: stockBalances.warehouseId,
    })
    .from(stockReservations)
    .innerJoin(stockBalances, eq(stockReservations.stockBalanceId, stockBalances.id))
    .where(and(eq(stockReservations.salesOrderId, params.orderId), eq(stockReservations.status, "ACTIVE_LOCK")));

  for (const r of activeLocks) {
    const q = toScale4(r.qty);
    await tx
      .update(stockReservations)
      .set({ status: params.nextStatus, overriddenByUserId: params.actorUserId, overrideNotes: params.note })
      .where(eq(stockReservations.id, r.id));
    await adjustStockBucketInTx(tx, {
      tenantId: params.tenantId,
      warehouseId: r.warehouseId,
      productId: r.productId,
      batchId: r.batchId,
      bucket: "SOFT_LOCKED_RESERVED",
      deltaScale4: -q,
    });
    await adjustStockBucketInTx(tx, {
      tenantId: params.tenantId,
      warehouseId: r.warehouseId,
      productId: r.productId,
      batchId: r.batchId,
      bucket: "SALEABLE",
      deltaScale4: q,
    });
  }
}

export async function applyMakerCheckerDecisionInTx(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    actorUserId: string;
    reqRow: typeof makerCheckerApprovals.$inferSelect;
    decision: "APPROVED" | "REJECTED";
    reason: string | null;
  }
): Promise<ResolvedApprovalOutcome> {
  const { tenantId, actorUserId, reqRow, decision, reason } = params;
  const approved = decision === "APPROVED";

  if (reqRow.referenceEntityTable === "sales_orders") {
    const [ord] = await tx
      .select({
        id: salesOrders.id,
        orderNumber: salesOrders.orderNumber,
        customerId: salesOrders.customerId,
        creditGateStatus: salesOrders.creditGateStatus,
        fulfillmentStatus: salesOrders.fulfillmentStatus,
      })
      .from(salesOrders)
      .where(and(eq(salesOrders.id, reqRow.referenceEntityId), eq(salesOrders.tenantId, tenantId)))
      .limit(1);

    if (!ord) return { syncedStatus: null, orderNumber: null, customerId: null };

    if (reqRow.actionType === "CREDIT_GATE_HOLD_OVERRIDE") {
      if (approved) {
        await tx
          .update(salesOrders)
          .set({ creditGateStatus: "MANAGER_OVERRIDDEN", creditOverrideByUserId: actorUserId, fulfillmentStatus: "APPROVED_FOR_PICKING" })
          .where(eq(salesOrders.id, ord.id));
        return { syncedStatus: "APPROVED_FOR_PICKING", orderNumber: ord.orderNumber, customerId: ord.customerId };
      }
      await releaseOrderLocksSequentiallyInTx(tx, { tenantId, orderId: ord.id, actorUserId, nextStatus: "CANCELLED", note: reason ?? "Credit hold rejected" });
      await tx.update(salesOrders).set({ fulfillmentStatus: "CANCELLED_OR_REJECTED" }).where(eq(salesOrders.id, ord.id));
      return { syncedStatus: "CANCELLED_OR_REJECTED", orderNumber: ord.orderNumber, customerId: ord.customerId };
    }

    if (reqRow.actionType === "SOFT_LOCK_POS_PRIORITY_OVERRIDE") {
      if (approved) {
        await releaseOrderLocksSequentiallyInTx(tx, { tenantId, orderId: ord.id, actorUserId, nextStatus: "OVERRIDDEN_BY_POS_PRIORITY", note: reason ?? "Soft-lock preempted via Maker-Checker" });
        await tx.update(salesOrders).set({ fulfillmentStatus: "BACKORDERED_SHORT_STOCK" }).where(eq(salesOrders.id, ord.id));
        return { syncedStatus: "BACKORDERED_SHORT_STOCK", orderNumber: ord.orderNumber, customerId: ord.customerId };
      }
      return { syncedStatus: ord.fulfillmentStatus, orderNumber: ord.orderNumber, customerId: ord.customerId };
    }

    if (reqRow.actionType === "FLOOR_PRICE_BARGAIN_OVERRIDE" || reqRow.actionType === "OFFLINE_PRICE_VARIANCE_APPROVAL") {
      if (approved) {
        const nextStatus = ord.fulfillmentStatus === "SOFT_LOCKED_PENDING" && !ord.creditGateStatus.startsWith("HELD_") ? "APPROVED_FOR_PICKING" : ord.fulfillmentStatus;
        await tx.update(salesOrders).set({ creditOverrideByUserId: actorUserId, fulfillmentStatus: nextStatus }).where(eq(salesOrders.id, ord.id));
        return { syncedStatus: nextStatus, orderNumber: ord.orderNumber, customerId: ord.customerId };
      }
      if (ord.fulfillmentStatus === "SOFT_LOCKED_PENDING" || ord.fulfillmentStatus === "APPROVED_FOR_PICKING") {
        await releaseOrderLocksSequentiallyInTx(tx, { tenantId, orderId: ord.id, actorUserId, nextStatus: "CANCELLED", note: reason ?? "Price variance/floor override rejected" });
        await tx.update(salesOrders).set({ fulfillmentStatus: "CANCELLED_OR_REJECTED" }).where(eq(salesOrders.id, ord.id));
        return { syncedStatus: "CANCELLED_OR_REJECTED", orderNumber: ord.orderNumber, customerId: ord.customerId };
      }
      return { syncedStatus: ord.fulfillmentStatus, orderNumber: ord.orderNumber, customerId: ord.customerId };
    }
  }

  if (reqRow.actionType === "STOCK_VARIANCE_WRITE_OFF") {
    if (!approved) return { syncedStatus: "WRITE_OFF_REJECTED", orderNumber: null, customerId: null };
    const [bal] = await tx
      .select({
        id: stockBalances.id,
        warehouseId: stockBalances.warehouseId,
        productId: stockBalances.productId,
        batchId: stockBalances.batchId,
        bucket: stockBalances.stockBucket,
        qty: stockBalances.quantityInBaseUom,
        landedCost: inventoryBatches.landedUnitCost,
        lot: inventoryBatches.batchLotNumber,
      })
      .from(stockBalances)
      .innerJoin(inventoryBatches, eq(stockBalances.batchId, inventoryBatches.id))
      .where(
        and(
          eq(stockBalances.tenantId, tenantId),
          reqRow.referenceEntityTable === "stock_balances"
            ? eq(stockBalances.id, reqRow.referenceEntityId)
            : eq(stockBalances.batchId, reqRow.referenceEntityId),
          gt(stockBalances.quantityInBaseUom, "0")
        )
      )
      .limit(1);
    if (!bal) throw new AdminDomainError("INSUFFICIENT_STOCK", "Referenced stock balance has no remaining quantity for write-off.", 409);

    const bucket = bal.bucket === "QUARANTINE_INSPECTION" ? "QUARANTINE_INSPECTION" : "SALEABLE";
    const reqQtyScale4 = reqRow.thresholdFloorOrLimit ? toScale4(reqRow.thresholdFloorOrLimit) : toScale4(bal.qty);
    const curScale4 = toScale4(bal.qty);
    const writeOffScale4 = reqQtyScale4 > BI_ZERO && reqQtyScale4 <= curScale4 ? reqQtyScale4 : curScale4;
    await adjustStockBucketInTx(tx, { tenantId, warehouseId: bal.warehouseId, productId: bal.productId, batchId: bal.batchId, bucket, deltaScale4: -writeOffScale4 });

    const costCents = roundDivHalfUp(toCents(bal.landedCost) * writeOffScale4, BI_SCALE4);
    const glCents = costCents > BI_ZERO ? costCents : toCents(reqRow.requestedAmountOrRate ?? "0.00");
    if (glCents > BI_ZERO) {
      await postBalancedJournalEntryInTx(tx, {
        tenantId, actorUserId, entryDate: new Date().toISOString().slice(0, 10),
        sourceType: "MANUAL_ADJUSTMENT_VOUCHER", sourceDocumentId: bal.id,
        narration: `Approved Stock Write-Off Lot ${bal.lot}${reason ? ` · ${reason}` : ""}`,
        lines: [{ accountCode: SYSTEM_GL_CODES.STOCK_WRITE_OFF_EXPENSE, debitCents: glCents }, { accountCode: SYSTEM_GL_CODES.INVENTORY_OWN, creditCents: glCents }],
      });
    }
    return { syncedStatus: "WRITTEN_OFF", orderNumber: bal.lot, customerId: null };
  }

  if (reqRow.actionType === "HIGH_VALUE_CLAIM_APPROVAL") {
    if (reqRow.referenceEntityTable === "customer_claims_rma") {
      const [claim] = await tx.select().from(customerClaimsRma).where(and(eq(customerClaimsRma.id, reqRow.referenceEntityId), eq(customerClaimsRma.tenantId, tenantId))).limit(1);
      if (!claim) return { syncedStatus: null, orderNumber: null, customerId: null };
      if (!approved) {
        await tx.update(customerClaimsRma).set({ status: "REJECTED_FRAUD_OR_POLICY", approvedByManagerUserId: actorUserId, rejectionOrInspectionNotes: reason ?? "Claim rejected via Maker-Checker" }).where(eq(customerClaimsRma.id, claim.id));
        return { syncedStatus: "REJECTED_FRAUD_OR_POLICY", orderNumber: claim.rmaNumber, customerId: claim.customerId };
      }
      const amtCents = toCents(reqRow.requestedAmountOrRate ?? (Number(claim.approvedNetCreditAmount) > 0 ? claim.approvedNetCreditAmount : claim.totalClaimedGrossAmount));
      const amtStr = fromCents(amtCents);
      await tx.update(customerClaimsRma).set({ status: "SETTLED", settlementMethod: "CREDIT_NOTE_TO_KHATA", approvedNetCreditAmount: amtStr, approvedByManagerUserId: actorUserId, settledAt: new Date(), rejectionOrInspectionNotes: reason ?? "Approved high-value claim" }).where(eq(customerClaimsRma.id, claim.id));
      if (amtCents > BI_ZERO) {
        const { sql } = await import("drizzle-orm");
        await tx.update(customers).set({ currentOutstandingBalance: sql`(${customers.currentOutstandingBalance} - ${amtStr}::numeric(14,2))` }).where(and(eq(customers.id, claim.customerId), eq(customers.tenantId, tenantId)));
        await postBalancedJournalEntryInTx(tx, {
          tenantId, actorUserId, entryDate: new Date().toISOString().slice(0, 10),
          sourceType: "CUSTOMER_CLAIM_CREDIT_NOTE", sourceDocumentId: claim.id,
          narration: `High-Value Claim Credit ${claim.rmaNumber}`,
          lines: [{ accountCode: SYSTEM_GL_CODES.SALES_RETURNS, debitCents: amtCents }, { accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, creditCents: amtCents, partyCustomerId: claim.customerId }],
        });
      }
      return { syncedStatus: "SETTLED", orderNumber: claim.rmaNumber, customerId: claim.customerId };
    }
    if (reqRow.referenceEntityTable === "supplier_claim_dossiers") {
      const [dos] = await tx.select().from(supplierClaimDossiers).where(and(eq(supplierClaimDossiers.id, reqRow.referenceEntityId), eq(supplierClaimDossiers.tenantId, tenantId))).limit(1);
      if (!dos) return { syncedStatus: null, orderNumber: null, customerId: null };
      const nextStatus = approved ? "APPROVED_FULL" : "DISALLOWED_WRITTEN_OFF";
      await tx.update(supplierClaimDossiers).set({ status: nextStatus, supplierApprovedAmount: approved ? (reqRow.requestedAmountOrRate ?? dos.totalClaimedAmount) : "0.00", disallowanceReason: approved ? null : (reason ?? "Rejected via Maker-Checker") }).where(eq(supplierClaimDossiers.id, dos.id));
      return { syncedStatus: nextStatus, orderNumber: dos.dossierNumber, customerId: null };
    }
  }

  return { syncedStatus: null, orderNumber: null, customerId: null };
}
