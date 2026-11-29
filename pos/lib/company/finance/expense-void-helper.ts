import { and, eq, sql } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { chartOfAccounts, journalEntries, journalLines } from "@/db/schema/08-finance-roznamcha-gl";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { type GlJournalLineInput, postBalancedJournalEntryInTx } from "@/lib/core-engine/gl-engine";
import { toCents } from "@/lib/core-engine/money";
import { assertFinanceWrite, writeFinanceAudit } from "./finance-route-helpers";
import { validateFinanceSchema, voidExpenseSchema } from "./finance-schemas";
import { type AuditMetaInput, FinanceDomainError } from "./finance-types";

export async function voidOperationalExpense(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ reversalJournalEntryId: string }> {
  assertFinanceWrite(session);
  const parsed = validateFinanceSchema(voidExpenseSchema, body);
  if (!parsed.ok) throw new FinanceDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${session.activeTenantId}|EXP_VOID|${v.journalEntryId}`}))`);
    const [orig] = await tx
      .select()
      .from(journalEntries)
      .where(and(eq(journalEntries.id, v.journalEntryId), eq(journalEntries.tenantId, session.activeTenantId)))
      .limit(1);
    if (!orig) throw new FinanceDomainError("NOT_FOUND", "Expense voucher not found.", 404);
    if (orig.sourceType !== "ROUTE_OR_PETTY_EXPENSE") {
      throw new FinanceDomainError("VALIDATION_ERROR", "Only operational expense vouchers can be voided via Expense Void.", 400);
    }

    const [alreadyVoid] = await tx
      .select({ id: journalEntries.id })
      .from(journalEntries)
      .where(and(eq(journalEntries.tenantId, session.activeTenantId), eq(journalEntries.sourceType, "EXPENSE_VOID_REVERSAL"), eq(journalEntries.sourceDocumentId, orig.id)))
      .limit(1);
    if (alreadyVoid) {
      throw new FinanceDomainError("ALREADY_VOIDED", `Expense ${orig.voucherNumber} has already been voided.`, 400);
    }

    const origLines = await tx
      .select({
        accountCode: chartOfAccounts.accountCode,
        debitAmount: journalLines.debitAmount,
        creditAmount: journalLines.creditAmount,
        partyStaffUserId: journalLines.partyStaffUserId,
      })
      .from(journalLines)
      .innerJoin(chartOfAccounts, eq(journalLines.glAccountId, chartOfAccounts.id))
      .where(eq(journalLines.journalEntryId, orig.id));

    const reversalLines: GlJournalLineInput[] = origLines.map((l) => ({
      accountCode: l.accountCode,
      debitCents: toCents(l.creditAmount),
      creditCents: toCents(l.debitAmount),
      partyStaffUserId: l.partyStaffUserId,
      narration: `Void reversal of ${orig.voucherNumber}`,
    }));

    const reversalJournalEntryId = await postBalancedJournalEntryInTx(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      entryDate: new Date().toISOString().slice(0, 10),
      sourceType: "EXPENSE_VOID_REVERSAL",
      sourceDocumentId: orig.id,
      narration: `VOID ${orig.voucherNumber}: ${orig.roznamchaSummaryNarration}${v.reason ? ` · ${v.reason}` : ""}`,
      roznamchaCashInCents: toCents(orig.roznamchaCashOutRs),
      lines: reversalLines,
    });

    await writeFinanceAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "VOID_OPERATIONAL_EXPENSE",
      entityTable: "journal_entries",
      entityId: orig.id,
      oldValues: { voucherNumber: orig.voucherNumber, cashOutRs: orig.roznamchaCashOutRs },
      newValues: { reversalJournalEntryId, reason: v.reason },
      meta,
    });
    return { reversalJournalEntryId };
  });
}
