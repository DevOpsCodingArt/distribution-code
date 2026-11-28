import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { customers, routeBeats } from "@/db/schema/06-customer-schemes-sales";
import { paymentCollections, postDatedChequeVault, salesmanEodHandovers } from "@/db/schema/08-finance-roznamcha-gl";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { type GlJournalLineInput, postBalancedJournalEntryInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { fromCents, toCents } from "@/lib/core-engine/money";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import { emitEodHandoverNotification, emitPdcTransitionNotifications } from "@/lib/notifications/emit-inventory-finance";
import { eodHandoverSchema, manualJournalSchema, pdcTransitionSchema, recordExpenseSchema, validateFinanceSchema } from "./finance-schemas";
import { type AuditMetaInput, type ExpenseCategoryKey, FinanceDomainError, type PdcChequeStatus } from "./finance-types";
import { assertFinanceWrite, makeFinanceCode, writeFinanceAudit } from "./finance-route-helpers";
import { allocateCollectionFifoInTx } from "./khata-mutations";

const BI_ZERO = BigInt(0);
const PKR_DENOMS = [5000, 1000, 500, 100, 50, 20, 10, 1] as const;

const EXPENSE_GL_MAP: Record<ExpenseCategoryKey, string> = {
  FUEL_ROUTE: SYSTEM_GL_CODES.EXPENSE_FUEL_ROUTE,
  PETTY_LABOR: SYSTEM_GL_CODES.EXPENSE_PETTY_LABOR,
  RENT_UTILITIES: SYSTEM_GL_CODES.EXPENSE_RENT_UTILITIES,
};

export async function recordOperationalExpense(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ journalEntryId: string }> {
  assertFinanceWrite(session);
  const parsed = validateFinanceSchema(recordExpenseSchema, body);
  if (!parsed.ok) throw new FinanceDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;
  const amtCents = toCents(v.amountRs);

  return withTenantContext(session.activeTenantId, async (tx) => {
    const debitAccount = EXPENSE_GL_MAP[v.expenseCategory];
    const creditAccount = v.paidFrom === "CASH" ? SYSTEM_GL_CODES.CASH_ON_HAND : SYSTEM_GL_CODES.BANK_MAIN;
    const journalEntryId = await postBalancedJournalEntryInTx(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId, entryDate: v.entryDate,
      sourceType: "ROUTE_OR_PETTY_EXPENSE", sourceDocumentId: v.staffUserId ?? session.userId,
      narration: `${v.narration} (${v.paidFrom})`, roznamchaCashOutCents: amtCents,
      lines: [{ accountCode: debitAccount, debitCents: amtCents, partyStaffUserId: v.staffUserId }, { accountCode: creditAccount, creditCents: amtCents }],
    });

    await writeFinanceAudit(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "RECORD_OPERATIONAL_EXPENSE",
      entityTable: "journal_entries", entityId: journalEntryId,
      newValues: { expenseCategory: v.expenseCategory, paidFrom: v.paidFrom, amountRs: v.amountRs, narration: v.narration }, meta,
    });
    return { journalEntryId };
  });
}

export async function transitionPdcCheque(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ chequeId: string; status: PdcChequeStatus }> {
  assertFinanceWrite(session);
  const parsed = validateFinanceSchema(pdcTransitionSchema, body);
  if (!parsed.ok) throw new FinanceDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const [cheque] = await tx.select().from(postDatedChequeVault)
      .where(and(eq(postDatedChequeVault.id, v.chequeId), eq(postDatedChequeVault.tenantId, session.activeTenantId))).limit(1);
    if (!cheque) throw new FinanceDomainError("NOT_FOUND", "Cheque not found.", 404);
    if (cheque.status === "CLEARED" || cheque.status === "BOUNCED_DISHONORED" || cheque.status === "RETURNED_TO_CUSTOMER") {
      throw new FinanceDomainError("VALIDATION_ERROR", `Cheque #${cheque.chequeNumber} is already finalized (${cheque.status}).`, 400);
    }

    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${session.activeTenantId}|PDC|${cheque.id}`}))`);
    const [[cust], [colRow]] = await Promise.all([
      tx.select().from(customers).where(and(eq(customers.id, cheque.customerId), eq(customers.tenantId, session.activeTenantId))).limit(1),
      tx.select({ collectedByUserId: paymentCollections.collectedByUserId }).from(paymentCollections).where(eq(paymentCollections.id, cheque.collectionId)).limit(1),
    ]);
    if (!cust) throw new FinanceDomainError("NOT_FOUND", "Linked customer not found.", 404);
    const [beatRow] = cust.assignedRouteBeatId
      ? await tx.select({ orderTaker: routeBeats.assignedOrderTakerUserId }).from(routeBeats).where(eq(routeBeats.id, cust.assignedRouteBeatId)).limit(1)
      : [];

    let nextStatus: PdcChequeStatus = cheque.status;
    if (v.action === "RECEIVE_IN_SAFE") {
      nextStatus = "IN_CASHIER_SAFE";
      await tx.update(postDatedChequeVault).set({ status: nextStatus }).where(eq(postDatedChequeVault.id, cheque.id));
    } else if (v.action === "DEPOSIT_IN_BANK") {
      nextStatus = "DEPOSITED_IN_BANK";
      await tx.update(postDatedChequeVault).set({ status: nextStatus }).where(eq(postDatedChequeVault.id, cheque.id));
    } else if (v.action === "RETURN_TO_CUSTOMER") {
      nextStatus = "RETURNED_TO_CUSTOMER";
      await tx.update(postDatedChequeVault).set({ status: nextStatus }).where(eq(postDatedChequeVault.id, cheque.id));
      await tx.update(paymentCollections).set({ verificationStatus: "BOUNCED_REVERSED" }).where(eq(paymentCollections.id, cheque.collectionId));
    } else if (v.action === "MARK_CLEARED") {
      nextStatus = "CLEARED";
      const amtCents = toCents(cheque.chequeAmount);
      const amtStr = fromCents(amtCents);
      await tx.update(postDatedChequeVault).set({ status: nextStatus }).where(eq(postDatedChequeVault.id, cheque.id));
      await tx.update(paymentCollections).set({ verificationStatus: "VERIFIED_IN_CASHIER_SAFE" }).where(eq(paymentCollections.id, cheque.collectionId));
      await allocateCollectionFifoInTx(tx, session.activeTenantId, cheque.collectionId, cust.id, amtCents);
      await tx.update(customers).set({ currentOutstandingBalance: sql`(${customers.currentOutstandingBalance} - ${amtStr}::numeric(14,2))` })
        .where(and(eq(customers.id, cust.id), eq(customers.tenantId, session.activeTenantId)));

      await postBalancedJournalEntryInTx(tx, {
        tenantId: session.activeTenantId, actorUserId: session.userId, entryDate: new Date().toISOString().slice(0, 10),
        sourceType: "CUSTOMER_PAYMENT_COLLECTION", sourceDocumentId: cheque.id,
        narration: `PDC Cheque #${cheque.chequeNumber} (${cheque.bankName}) cleared for ${cust.shopOrBuyerName}`,
        roznamchaCashInCents: amtCents,
        lines: [{ accountCode: SYSTEM_GL_CODES.BANK_MAIN, debitCents: amtCents }, { accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, creditCents: amtCents, partyCustomerId: cust.id }],
      });
    } else if (v.action === "MARK_BOUNCED") {
      nextStatus = "BOUNCED_DISHONORED";
      const penaltyCents = toCents(v.bouncePenaltyRs);
      const penStr = fromCents(penaltyCents);
      await tx.update(postDatedChequeVault).set({ status: nextStatus, bounceReason: v.bounceReason, bouncePenaltyChargedRs: v.bouncePenaltyRs, bouncedAt: new Date() })
        .where(eq(postDatedChequeVault.id, cheque.id));
      await tx.update(paymentCollections).set({ verificationStatus: "BOUNCED_REVERSED" }).where(eq(paymentCollections.id, cheque.collectionId));
      await tx.update(customers).set({ hasChequeBounceLock: true, currentOutstandingBalance: sql`(${customers.currentOutstandingBalance} + ${penStr}::numeric(14,2))` })
        .where(and(eq(customers.id, cust.id), eq(customers.tenantId, session.activeTenantId)));

      if (penaltyCents > BI_ZERO) {
        await postBalancedJournalEntryInTx(tx, {
          tenantId: session.activeTenantId, actorUserId: session.userId, entryDate: new Date().toISOString().slice(0, 10),
          sourceType: "PDC_CHEQUE_BOUNCE_REVERSAL", sourceDocumentId: cheque.id,
          narration: `Cheque #${cheque.chequeNumber} dishonored penalty — ${cust.shopOrBuyerName}: ${v.bounceReason}`,
          lines: [{ accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, debitCents: penaltyCents, partyCustomerId: cust.id }, { accountCode: SYSTEM_GL_CODES.CHEQUE_BOUNCE_FEE_INCOME, creditCents: penaltyCents }],
        });
      }
    }

    await writeFinanceAudit(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId, actionType: `PDC_${v.action}`,
      entityTable: "post_dated_cheque_vault", entityId: cheque.id,
      oldValues: { status: cheque.status }, newValues: { status: nextStatus, bounceReason: v.bounceReason, bouncePenaltyRs: v.bouncePenaltyRs }, meta,
    });
    return {
      result: { chequeId: cheque.id, status: nextStatus },
      notif: {
        tenantId: session.activeTenantId, actorUserId: session.userId, chequeId: cheque.id,
        chequeNumber: cheque.chequeNumber, chequeAmount: cheque.chequeAmount,
        customerId: cust.id, customerName: cust.shopOrBuyerName,
        collectedByUserId: colRow?.collectedByUserId ?? null, beatOrderTakerUserId: beatRow?.orderTaker ?? null,
        action: v.action, bounceReason: v.bounceReason, bouncePenaltyRs: v.bouncePenaltyRs,
      },
    };
  });

  if (v.action === "MARK_BOUNCED" || v.action === "MARK_CLEARED") {
    scheduleNotificationsAfter(() => emitPdcTransitionNotifications(txOut.notif));
  }
  return txOut.result;
}

export async function submitEodCashHandover(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ handoverId: string; handoverNumber: string; shortageRs: string }> {
  assertFinanceWrite(session);
  const parsed = validateFinanceSchema(eodHandoverSchema, body);
  if (!parsed.ok) throw new FinanceDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  let physicalCents = BI_ZERO;
  const cleanDenoms: Record<string, number> = {};
  for (const denom of PKR_DENOMS) {
    const count = Math.max(0, Math.trunc(v.denominations[String(denom)] ?? 0));
    cleanDenoms[String(denom)] = count;
    physicalCents += BigInt(count) * BigInt(denom) * BigInt(100);
  }

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${session.activeTenantId}|EOD|${v.fieldStaffUserId}`}))`);
    const pendingCash = await tx.select().from(paymentCollections).where(and(
      eq(paymentCollections.tenantId, session.activeTenantId), eq(paymentCollections.collectedByUserId, v.fieldStaffUserId),
      eq(paymentCollections.paymentMode, "CASH"), eq(paymentCollections.verificationStatus, "PROVISIONAL_COLLECTED_IN_FIELD"),
      isNull(paymentCollections.eodHandoverId)
    ));
    if (pendingCash.length === 0) {
      throw new FinanceDomainError("VALIDATION_ERROR", "No unverified field cash collections pending for this staff member.", 400);
    }

    const expectedCents = pendingCash.reduce((acc, r) => acc + toCents(r.amountCollected), BI_ZERO);
    const shortageCents = expectedCents > physicalCents ? expectedCents - physicalCents : BI_ZERO;
    const excessCents = physicalCents > expectedCents ? physicalCents - expectedCents : BI_ZERO;
    const handoverNumber = makeFinanceCode("EOD");
    const physicalRs = fromCents(physicalCents);
    const shortageRs = fromCents(shortageCents);

    const [handover] = await tx.insert(salesmanEodHandovers).values({
      tenantId: session.activeTenantId, fieldStaffUserId: v.fieldStaffUserId, verifiedByCashierUserId: session.userId,
      handoverNumber, routeDate: v.routeDate, systemExpectedCash: fromCents(expectedCents),
      physicalCashHandedOver: physicalRs, currencyDenominationBreakdown: cleanDenoms, shortagePostedToStaffLedger: shortageRs,
    }).returning({ id: salesmanEodHandovers.id });

    await tx.update(paymentCollections).set({ eodHandoverId: handover.id, verificationStatus: "VERIFIED_IN_CASHIER_SAFE" })
      .where(inArray(paymentCollections.id, pendingCash.map((p) => p.id)));

    const creditByCustomer = new Map<string, bigint>();
    const collectionsByCustomer = new Map<string, typeof pendingCash>();
    for (const col of pendingCash) {
      const amt = toCents(col.amountCollected);
      creditByCustomer.set(col.customerId, (creditByCustomer.get(col.customerId) ?? BI_ZERO) + amt);
      const list = collectionsByCustomer.get(col.customerId) ?? [];
      list.push(col);
      collectionsByCustomer.set(col.customerId, list);
    }

    await Promise.all(
      [...collectionsByCustomer.entries()].map(([, cols]) =>
        cols.reduce<Promise<void>>(
          (chain, col) => chain.then(() => allocateCollectionFifoInTx(tx, session.activeTenantId, col.id, col.customerId, toCents(col.amountCollected))),
          Promise.resolve()
        )
      )
    );
    await Promise.all(
      [...creditByCustomer.entries()].map(([custId, totalCollected]) => {
        const colStr = fromCents(totalCollected);
        return tx.update(customers).set({ currentOutstandingBalance: sql`(${customers.currentOutstandingBalance} - ${colStr}::numeric(14,2))` })
          .where(and(eq(customers.id, custId), eq(customers.tenantId, session.activeTenantId)));
      })
    );

    const lines: GlJournalLineInput[] = [];
    if (physicalCents > BI_ZERO) lines.push({ accountCode: SYSTEM_GL_CODES.CASH_ON_HAND, debitCents: physicalCents });
    if (shortageCents > BI_ZERO) lines.push({ accountCode: SYSTEM_GL_CODES.STAFF_CASH_SHORTAGE_AR, debitCents: shortageCents, partyStaffUserId: v.fieldStaffUserId });
    for (const [custId, custCents] of creditByCustomer.entries()) {
      lines.push({ accountCode: SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE, creditCents: custCents, partyCustomerId: custId });
    }
    if (excessCents > BI_ZERO) lines.push({ accountCode: SYSTEM_GL_CODES.CHEQUE_BOUNCE_FEE_INCOME, creditCents: excessCents, narration: "EOD cash count overage" });

    await postBalancedJournalEntryInTx(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId, entryDate: v.routeDate,
      sourceType: shortageCents > BI_ZERO ? "SALESMAN_EOD_CASH_SHORTAGE" : "CUSTOMER_PAYMENT_COLLECTION",
      sourceDocumentId: handover.id, narration: `EOD Handover ${handoverNumber} (${pendingCash.length} receipts · Shortage Rs. ${shortageRs})`,
      roznamchaCashInCents: physicalCents, lines,
    });

    await writeFinanceAudit(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "SUBMIT_EOD_CASH_HANDOVER",
      entityTable: "salesman_eod_handovers", entityId: handover.id,
      newValues: { handoverNumber, expectedRs: fromCents(expectedCents), physicalRs, shortageRs }, meta,
    });
    return { handoverId: handover.id, handoverNumber, physicalRs, shortageRs };
  });

  scheduleNotificationsAfter(() =>
    emitEodHandoverNotification({
      tenantId: session.activeTenantId, actorUserId: session.userId, actorName: session.fullName,
      handoverId: txOut.handoverId, handoverNumber: txOut.handoverNumber,
      fieldStaffUserId: v.fieldStaffUserId, physicalRs: txOut.physicalRs, shortageRs: txOut.shortageRs,
    })
  );
  return { handoverId: txOut.handoverId, handoverNumber: txOut.handoverNumber, shortageRs: txOut.shortageRs };
}

export async function postManualJournalVoucher(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ journalEntryId: string }> {
  const canGl = session.permissions.includes("finance.manual_journal") || session.permissions.includes("pricing.view_cost") || session.permissions.includes("rbac.manage_users");
  if (!canGl) throw new AuthError("FORBIDDEN", 403, "Requires finance.manual_journal or admin permission to post manual GL vouchers.");
  const parsed = validateFinanceSchema(manualJournalSchema, body);
  if (!parsed.ok) throw new FinanceDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const journalEntryId = await postBalancedJournalEntryInTx(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId, entryDate: v.entryDate,
      sourceType: "MANUAL_ADJUSTMENT_VOUCHER", sourceDocumentId: session.userId, narration: v.narration,
      lines: v.lines.map((l) => ({ accountCode: l.accountCode, debitCents: toCents(l.debitRs), creditCents: toCents(l.creditRs), narration: l.narration ?? v.narration })),
    });
    await writeFinanceAudit(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId, actionType: "POST_MANUAL_JOURNAL",
      entityTable: "journal_entries", entityId: journalEntryId, newValues: { narration: v.narration, lineCount: v.lines.length }, meta,
    });
    return { journalEntryId };
  });
}
