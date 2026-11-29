import { randomBytes } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DatabaseTransaction } from "@/db";
import type { journalSourceTypeEnum } from "@/db/schema/00-enums";
import { chartOfAccounts, journalEntries, journalLines } from "@/db/schema/08-finance-roznamcha-gl";
import { fromCents } from "./money";

const BI_ZERO = BigInt(0);

type JournalSourceType = (typeof journalSourceTypeEnum.enumValues)[number];
type AccountCategory = "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "COST_OF_GOODS_SOLD" | "EXPENSE";

export const SYSTEM_GL_CODES = {
  CASH_ON_HAND: "1001",
  BANK_MAIN: "1010",
  ACCOUNTS_RECEIVABLE: "1200",
  PDC_CHEQUES_IN_HAND: "1210",
  STAFF_CASH_SHORTAGE_AR: "1250",
  INVENTORY_OWN: "1300",
  SUPPLIER_AP: "2001",
  ACCRUED_INBOUND_FREIGHT: "2010",
  OPENING_EQUITY: "3001",
  SALES_REVENUE: "4000",
  SALES_RETURNS: "4050",
  CHEQUE_BOUNCE_FEE_INCOME: "4100",
  COGS_DISTRIBUTOR: "5000",
  EXPENSE_FUEL_ROUTE: "5200",
  EXPENSE_PETTY_LABOR: "5210",
  EXPENSE_RENT_UTILITIES: "5220",
  STOCK_WRITE_OFF_EXPENSE: "5300",
} as const;

const SYSTEM_ACCOUNT_DEFS: Record<string, { name: string; category: AccountCategory }> = {
  "1001": { name: "Cash on Hand", category: "ASSET" },
  "1010": { name: "Bank Main Account", category: "ASSET" },
  "1200": { name: "Accounts Receivable (Customers)", category: "ASSET" },
  "1210": { name: "PDC Cheques in Hand (Undeposited)", category: "ASSET" },
  "1250": { name: "Staff Cash Shortage Receivable", category: "ASSET" },
  "1300": { name: "Inventory (Distributor Own)", category: "ASSET" },
  "2001": { name: "Accounts Payable (Suppliers)", category: "LIABILITY" },
  "2010": { name: "Accrued Inbound Freight & Labor Payable", category: "LIABILITY" },
  "3001": { name: "Opening Balance Equity", category: "EQUITY" },
  "4000": { name: "Sales Revenue (POS & Distribution)", category: "REVENUE" },
  "4050": { name: "Sales Returns & Allowances", category: "REVENUE" },
  "4100": { name: "Cheque Bounce & Misc Fee Income", category: "REVENUE" },
  "5000": { name: "Cost of Goods Sold (Distributor Own)", category: "COST_OF_GOODS_SOLD" },
  "5200": { name: "Fuel & Route Transport Expense", category: "EXPENSE" },
  "5210": { name: "Loading, Tea & Petty Expense", category: "EXPENSE" },
  "5220": { name: "Rent, Utilities & Office Expense", category: "EXPENSE" },
  "5300": { name: "Stock Shrinkage & Write-Off Expense", category: "EXPENSE" },
};

export interface GlJournalLineInput {
  accountCode: string;
  debitCents?: bigint;
  creditCents?: bigint;
  partyCustomerId?: string | null;
  partySupplierId?: string | null;
  partyStaffUserId?: string | null;
  narration?: string;
}

function formatSignedCents(delta: bigint): string {
  if (delta < BI_ZERO) {
    return `-${fromCents(-delta)}`;
  }
  return fromCents(delta);
}

export async function ensureSystemControlAccountsInTx(
  tx: DatabaseTransaction,
  tenantId: string,
  codes: readonly string[]
): Promise<Map<string, { id: string; category: AccountCategory; currentBalance: string }>> {
  const uniqueCodes = Array.from(new Set(codes));
  const existing = await tx
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.tenantId, tenantId), inArray(chartOfAccounts.accountCode, uniqueCodes)));

  const byCode = new Map(
    existing.map((a) => [a.accountCode, { id: a.id, category: a.accountCategory, currentBalance: a.currentBalance }])
  );

  const missingCodes = uniqueCodes.filter((code) => !byCode.has(code));
  if (missingCodes.length > 0) {
    const rowsToCreate = missingCodes.map((code) => {
      const def = SYSTEM_ACCOUNT_DEFS[code];
      if (!def) throw new Error(`Unknown system GL account code: ${code}`);
      return {
        tenantId,
        accountCode: code,
        accountName: def.name,
        accountCategory: def.category,
        isSystemControlAccount: true,
        currentBalance: "0.00",
        isActive: true,
      };
    });
    const inserted = await tx
      .insert(chartOfAccounts)
      .values(rowsToCreate)
      .onConflictDoNothing()
      .returning();
    for (const created of inserted) {
      byCode.set(created.accountCode, {
        id: created.id,
        category: created.accountCategory,
        currentBalance: created.currentBalance,
      });
    }
    if (inserted.length < missingCodes.length) {
      const reloaded = await tx
        .select()
        .from(chartOfAccounts)
        .where(and(eq(chartOfAccounts.tenantId, tenantId), inArray(chartOfAccounts.accountCode, missingCodes)));
      for (const row of reloaded) {
        byCode.set(row.accountCode, {
          id: row.id,
          category: row.accountCategory,
          currentBalance: row.currentBalance,
        });
      }
    }
  }

  return byCode;
}

export async function postBalancedJournalEntryInTx(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    actorUserId: string;
    entryDate: string;
    sourceType: JournalSourceType;
    sourceDocumentId: string;
    narration: string;
    roznamchaCashInCents?: bigint;
    roznamchaCashOutCents?: bigint;
    lines: GlJournalLineInput[];
  }
): Promise<string> {
  const nonZeroLines = params.lines.filter(
    (l) => (l.debitCents ?? BI_ZERO) > BI_ZERO || (l.creditCents ?? BI_ZERO) > BI_ZERO
  );
  if (nonZeroLines.length < 2) {
    throw new Error("Journal entry must have at least 2 non-zero lines.");
  }

  const totalDebit = nonZeroLines.reduce((acc, l) => acc + (l.debitCents ?? BI_ZERO), BI_ZERO);
  const totalCredit = nonZeroLines.reduce((acc, l) => acc + (l.creditCents ?? BI_ZERO), BI_ZERO);
  if (totalDebit <= BI_ZERO || totalDebit !== totalCredit) {
    throw new Error(`Unbalanced GL journal: debit=${fromCents(totalDebit)} credit=${fromCents(totalCredit)}`);
  }

  const coaMap = await ensureSystemControlAccountsInTx(
    tx,
    params.tenantId,
    nonZeroLines.map((l) => l.accountCode)
  );

  const voucherNumber = `JV-${randomBytes(5).toString("hex").toUpperCase()}`;
  const [entry] = await tx
    .insert(journalEntries)
    .values({
      tenantId: params.tenantId,
      voucherNumber,
      entryDate: params.entryDate,
      sourceType: params.sourceType,
      sourceDocumentId: params.sourceDocumentId,
      roznamchaSummaryNarration: params.narration,
      roznamchaCashInRs: fromCents(params.roznamchaCashInCents ?? BI_ZERO),
      roznamchaCashOutRs: fromCents(params.roznamchaCashOutCents ?? BI_ZERO),
      isAutoGeneratedByEngine: true,
      createdByUserId: params.actorUserId,
    })
    .returning({ id: journalEntries.id });

  const balanceDeltas = new Map<string, bigint>();
  await tx.insert(journalLines).values(
    nonZeroLines.map((l) => {
      const acct = coaMap.get(l.accountCode)!;
      const dr = l.debitCents ?? BI_ZERO;
      const cr = l.creditCents ?? BI_ZERO;
      const isDebitNormal =
        acct.category === "ASSET" || acct.category === "COST_OF_GOODS_SOLD" || acct.category === "EXPENSE";
      const delta = isDebitNormal ? dr - cr : cr - dr;
      balanceDeltas.set(l.accountCode, (balanceDeltas.get(l.accountCode) ?? BI_ZERO) + delta);
      return {
        tenantId: params.tenantId,
        journalEntryId: entry.id,
        glAccountId: acct.id,
        partyCustomerId: l.partyCustomerId ?? null,
        partySupplierId: l.partySupplierId ?? null,
        partyStaffUserId: l.partyStaffUserId ?? null,
        debitAmount: fromCents(dr),
        creditAmount: fromCents(cr),
        lineNarration: l.narration ?? params.narration,
      };
    })
  );

  await Promise.all(
    Array.from(balanceDeltas.entries())
      .filter(([, delta]) => delta !== BI_ZERO)
      .map(([code, delta]) => {
        const acct = coaMap.get(code)!;
        const deltaStr = formatSignedCents(delta);
        return tx
          .update(chartOfAccounts)
          .set({ currentBalance: sql`(${chartOfAccounts.currentBalance} + ${deltaStr}::numeric(14,2))` })
          .where(and(eq(chartOfAccounts.id, acct.id), eq(chartOfAccounts.tenantId, params.tenantId)));
      })
  );

  return entry.id;
}
