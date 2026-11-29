import type { CreditGateStatus } from "@/lib/company/sales/sales-types";
import { toCents } from "@/lib/core-engine/money";

const BI_ZERO = BigInt(0);

export function evaluatePortalCreditGate(params: {
  paymentMode: "KHATA_CREDIT" | "COD";
  hasChequeBounceLock: boolean;
  creditAgingLimitDays: number;
  maxOpenUnpaidBills: number;
  currentOutstandingBalance: string;
  creditLimitAmount: string;
  orderGrossCents: bigint;
  openInvoices: ReadonlyArray<{ invoiceDate: string; balanceDueOnKhata: string }>;
}): CreditGateStatus {
  if (params.paymentMode !== "KHATA_CREDIT") return "PASSED";
  const openUnpaid = params.openInvoices.filter(
    (inv) => toCents(inv.balanceDueOnKhata) > BI_ZERO
  );
  const nowMs = Date.now();
  const agingMs = params.creditAgingLimitDays * 86_400_000;
  const hasOverdue = openUnpaid.some(
    (inv) => nowMs - new Date(`${inv.invoiceDate}T00:00:00Z`).getTime() > agingMs
  );
  const projectedCents = toCents(params.currentOutstandingBalance) + params.orderGrossCents;
  const limitCents = toCents(params.creditLimitAmount);

  if (params.hasChequeBounceLock) return "HELD_CHEQUE_BOUNCE_LOCK";
  if (hasOverdue) return "HELD_OVERDUE_BILLS";
  if (openUnpaid.length >= params.maxOpenUnpaidBills) return "HELD_MAX_OPEN_BILLS";
  if (projectedCents > limitCents) return "HELD_LIMIT_EXCEEDED";
  return "PASSED";
}
