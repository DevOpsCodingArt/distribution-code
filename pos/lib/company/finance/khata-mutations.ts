import { and, asc, eq, gt, sql } from "drizzle-orm";
import { type DatabaseTransaction, withTenantContext } from "@/db";
import { suppliers } from "@/db/schema/05-supplier-procurement-grn";
import { customers, routeBeats, salesInvoices } from "@/db/schema/06-customer-schemes-sales";
import {
  collectionInvoiceAllocations,
  paymentCollections,
  postDatedChequeVault,
} from "@/db/schema/08-finance-roznamcha-gl";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { postBalancedJournalEntryInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { fromCents, toCents } from "@/lib/core-engine/money";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import {
  emitBounceLockLiftedNotification,
  emitCustomerCollectionNotifications,
} from "@/lib/notifications/emit-inventory-finance";
import {
  recordCollectionSchema,
  supplierPaymentSchema,
  validateFinanceSchema,
} from "./finance-schemas";
import { type AuditMetaInput, FinanceDomainError } from "./finance-types";
import {
  assertFinanceWrite,
  assertKhataAccess,
  makeFinanceCode,
  sanitizeChequePhotoKey,
  writeFinanceAudit,
} from "./finance-route-helpers";

const BI_ZERO = BigInt(0);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function allocateCollectionFifoInTx(
  tx: DatabaseTransaction,
  tenantId: string,
  collectionId: string,
  customerId: string,
  amountCents: bigint
): Promise<void> {
  let remaining = amountCents;
  if (remaining <= BI_ZERO) return;

  const openInvoices = await tx
    .select({ id: salesInvoices.id, balanceDueOnKhata: salesInvoices.balanceDueOnKhata })
    .from(salesInvoices)
    .where(and(eq(salesInvoices.tenantId, tenantId), eq(salesInvoices.customerId, customerId), gt(salesInvoices.balanceDueOnKhata, "0.00")))
    .orderBy(asc(salesInvoices.invoiceDate), asc(salesInvoices.id));

  for (const inv of openInvoices) {
    if (remaining <= BI_ZERO) break;
    const due = toCents(inv.balanceDueOnKhata);
    const take = due < remaining ? due : remaining;
    if (take <= BI_ZERO) continue;

    await tx.insert(collectionInvoiceAllocations).values({
      tenantId,
      collectionId,
      invoiceId: inv.id,
      allocatedAmount: fromCents(take),
    });
    await tx
      .update(salesInvoices)
      .set({ balanceDueOnKhata: fromCents(due - take) })
      .where(eq(salesInvoices.id, inv.id));
    remaining -= take;
  }
}

export async function recordCustomerCollection(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ collectionId: string; receiptNumber: string; verificationStatus: string }> {
  assertKhataAccess(session);
  const parsed = validateFinanceSchema(recordCollectionSchema, body);
  if (!parsed.ok) throw new FinanceDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;
  const canVerifyOfficeCash =
    session.permissions.includes("finance.roznamcha") || session.permissions.includes("rbac.manage_users");
  const chequePhotoKey = v.paymentMode === "CHEQUE_PDC" ? sanitizeChequePhotoKey(session, v.chequePhotoUrl) : null;

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const [cust] = await tx
      .select()
      .from(customers)
      .where(and(eq(customers.id, v.customerId), eq(customers.tenantId, session.activeTenantId)))
      .limit(1);
    if (!cust) throw new FinanceDomainError("NOT_FOUND", "Customer not found.", 404);
    if (v.paymentMode === "CHEQUE_PDC" && !cust.allowChequePayment) {
      throw new FinanceDomainError("VALIDATION_ERROR", `Cheque payments are disabled for ${cust.shopOrBuyerName}.`, 400);
    }

    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${session.activeTenantId}|CUST|${cust.id}`}))`);
    const receiptNumber = makeFinanceCode("RCP");
    const isPdc = v.paymentMode === "CHEQUE_PDC";
    const postImmediately = canVerifyOfficeCash && !isPdc;
    const verificationStatus = postImmediately ? "VERIFIED_IN_CASHIER_SAFE" : "PROVISIONAL_COLLECTED_IN_FIELD";

    const [created] = await tx
      .insert(paymentCollections)
      .values({
        tenantId: session.activeTenantId,
        customerId: cust.id,
        collectedByUserId: session.userId,
        provisionalReceiptNumber: receiptNumber,
        paymentMode: v.paymentMode,
        amountCollected: v.amountCollected,
        bankReferenceOrTxnId: v.bankReferenceOrTxnId,
        verificationStatus,
      })
      .returning({ id: paymentCollections.id });

    if (isPdc) {
      await tx.insert(postDatedChequeVault).values({
        tenantId: session.activeTenantId,
        collectionId: created.id,
        customerId: cust.id,
        bankName: v.bankName!,
        branchName: v.branchName,
        chequeNumber: v.chequeNumber!,
        chequeAmount: v.amountCollected,
        chequeMaturityDate: v.chequeMaturityDate!,
        chequePhotoUrl: chequePhotoKey,
        status: canVerifyOfficeCash ? "IN_CASHIER_SAFE" : "COLLECTED_IN_FIELD",
      });
    }

    if (postImmediately) {
      const amtCents = toCents(v.amountCollected);
      const amtStr = fromCents(amtCents);
      await allocateCollectionFifoInTx(tx, session.activeTenantId, created.id, cust.id, amtCents);
      await tx
        .update(customers)
        .set({ currentOutstandingBalance: sql`(${customers.currentOutstandingBalance} - ${amtStr}::numeric(14,2))` })
        .where(and(eq(customers.id, cust.id), eq(customers.tenantId, session.activeTenantId)));

      const debitCode = v.paymentMode === "CASH" ? SYSTEM_GL_CODES.CASH_ON_HAND : SYSTEM_GL_CODES.BANK_MAIN;
      await postBalancedJournalEntryInTx(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        entryDate: new Date().toISOString().slice(0, 10),
        sourceType: "CUSTOMER_PAYMENT_COLLECTION",
        sourceDocumentId: created.id,
        narration: v.narration || `Collection ${receiptNumber} from ${cust.shopOrBuyerName} (${v.paymentMode})`,
        roznamchaCashInCents: amtCents,
        lines: [
          { accountCode: debitCode, debitCents: amtCents },
          { accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, creditCents: amtCents, partyCustomerId: cust.id },
        ],
      });
    }

    await writeFinanceAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "RECORD_CUSTOMER_COLLECTION",
      entityTable: "payment_collections",
      entityId: created.id,
      newValues: { customerId: cust.id, receiptNumber, paymentMode: v.paymentMode, amountCollected: v.amountCollected, verificationStatus },
      meta,
    });

    return {
      result: { collectionId: created.id, receiptNumber, verificationStatus },
      customerId: cust.id,
      customerName: cust.shopOrBuyerName,
    };
  });

  scheduleNotificationsAfter(() =>
    emitCustomerCollectionNotifications({
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actorName: session.fullName,
      collectionId: txOut.result.collectionId,
      receiptNumber: txOut.result.receiptNumber,
      customerId: txOut.customerId,
      customerName: txOut.customerName,
      paymentMode: v.paymentMode,
      amountCollected: v.amountCollected,
      verificationStatus: txOut.result.verificationStatus,
    })
  );
  return txOut.result;
}

export async function recordSupplierPayment(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ journalEntryId: string; newPayableBalance: string }> {
  assertFinanceWrite(session);
  const parsed = validateFinanceSchema(supplierPaymentSchema, body);
  if (!parsed.ok) throw new FinanceDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [supp] = await tx
      .select()
      .from(suppliers)
      .where(and(eq(suppliers.id, v.supplierId), eq(suppliers.tenantId, session.activeTenantId)))
      .limit(1);
    if (!supp) throw new FinanceDomainError("NOT_FOUND", "Supplier not found.", 404);

    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${session.activeTenantId}|SUPP|${supp.id}`}))`);
    const amtCents = toCents(v.amountPaid);
    const amtStr = fromCents(amtCents);
    const [updatedSupp] = await tx
      .update(suppliers)
      .set({ currentPayableBalance: sql`(${suppliers.currentPayableBalance} - ${amtStr}::numeric(14,2))` })
      .where(and(eq(suppliers.id, supp.id), eq(suppliers.tenantId, session.activeTenantId)))
      .returning({ bal: suppliers.currentPayableBalance });
    const nextPayable = updatedSupp?.bal ?? fromCents(toCents(supp.currentPayableBalance) - amtCents);

    const creditCode = v.paymentMode === "CASH" ? SYSTEM_GL_CODES.CASH_ON_HAND : SYSTEM_GL_CODES.BANK_MAIN;
    const refText = v.bankReferenceOrTxnId ? ` [Ref: ${v.bankReferenceOrTxnId}]` : "";
    const journalEntryId = await postBalancedJournalEntryInTx(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      entryDate: new Date().toISOString().slice(0, 10),
      sourceType: "SUPPLIER_PAYMENT_SETTLEMENT",
      sourceDocumentId: supp.id,
      narration: v.narration || `Supplier payment to ${supp.supplierName} (${v.paymentMode})${refText}`,
      roznamchaCashOutCents: amtCents,
      lines: [
        { accountCode: SYSTEM_GL_CODES.SUPPLIER_AP, debitCents: amtCents, partySupplierId: supp.id },
        { accountCode: creditCode, creditCents: amtCents },
      ],
    });

    await writeFinanceAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "RECORD_SUPPLIER_PAYMENT",
      entityTable: "suppliers",
      entityId: supp.id,
      oldValues: { currentPayableBalance: supp.currentPayableBalance },
      newValues: { currentPayableBalance: nextPayable, amountPaid: v.amountPaid, paymentMode: v.paymentMode },
      meta,
    });

    return { journalEntryId, newPayableBalance: nextPayable };
  });
}

export async function liftCustomerBounceLock(
  session: HydratedSessionPayload,
  customerId: string,
  meta: AuditMetaInput
): Promise<{ customerId: string }> {
  assertFinanceWrite(session);
  if (!UUID_RE.test(customerId)) throw new FinanceDomainError("VALIDATION_ERROR", "Valid customer id required.", 400);

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const [cust] = await tx.select().from(customers).where(and(eq(customers.id, customerId), eq(customers.tenantId, session.activeTenantId))).limit(1);
    if (!cust) throw new FinanceDomainError("NOT_FOUND", "Customer not found.", 404);
    const [beat] = cust.assignedRouteBeatId
      ? await tx.select({ orderTaker: routeBeats.assignedOrderTakerUserId }).from(routeBeats).where(eq(routeBeats.id, cust.assignedRouteBeatId)).limit(1)
      : [];
    await tx.update(customers).set({ hasChequeBounceLock: false }).where(eq(customers.id, cust.id));
    await writeFinanceAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "LIFT_CHEQUE_BOUNCE_LOCK",
      entityTable: "customers",
      entityId: cust.id,
      oldValues: { hasChequeBounceLock: cust.hasChequeBounceLock },
      newValues: { hasChequeBounceLock: false },
      meta,
    });
    return { customerId: cust.id, customerName: cust.shopOrBuyerName, beatOrderTakerUserId: beat?.orderTaker ?? null };
  });

  scheduleNotificationsAfter(() =>
    emitBounceLockLiftedNotification({
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actorName: session.fullName,
      customerId: txOut.customerId,
      customerName: txOut.customerName,
      beatOrderTakerUserId: txOut.beatOrderTakerUserId,
    })
  );
  return { customerId: txOut.customerId };
}
