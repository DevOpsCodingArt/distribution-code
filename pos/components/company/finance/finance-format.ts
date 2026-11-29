import type {
  ExpenseCategoryKey,
  GlAccountCategory,
  JournalSourceType,
  PaymentMode,
  PdcChequeStatus,
} from "@/lib/company/finance/finance-types";
import { refreshBellNow } from "@/lib/notifications/bell-store";
import { toast } from "@/lib/ui/toast";

export const PKR_DENOMS = [5000, 1000, 500, 100, 50, 20, 10, 1] as const;

export const PAYMENT_MODE_OPTIONS: Array<{ value: PaymentMode; label: string }> = [
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER_QR", label: "Bank Transfer / QR" },
  { value: "MOBILE_WALLET", label: "Mobile Wallet (JazzCash / EasyPaisa)" },
  { value: "CARD_POS", label: "Card POS" },
  { value: "CHEQUE_PDC", label: "Post-Dated Cheque (PDC)" },
];

export const EXPENSE_CATEGORY_OPTIONS: Array<{ value: ExpenseCategoryKey; label: string; glCode: string }> = [
  { value: "FUEL_ROUTE", label: "Fuel & Van Route", glCode: "5200" },
  { value: "PETTY_LABOR", label: "Loading & Petty Labor", glCode: "5210" },
  { value: "RENT_UTILITIES", label: "Warehouse Rent & Utilities", glCode: "5220" },
];

export const PDC_STATUS_META: Record<PdcChequeStatus, { label: string; tone: string }> = {
  COLLECTED_IN_FIELD: { label: "In Field", tone: "bg-warning-subtle text-warning border-warning-border" },
  IN_CASHIER_SAFE: { label: "In Safe", tone: "bg-primary-subtle text-primary border-primary/30" },
  DEPOSITED_IN_BANK: { label: "Deposited", tone: "bg-accent text-accent-foreground border-border" },
  CLEARED: { label: "Cleared", tone: "bg-success-subtle text-success border-success-border" },
  BOUNCED_DISHONORED: { label: "Bounced", tone: "bg-destructive-subtle text-destructive border-destructive-border" },
  RETURNED_TO_CUSTOMER: { label: "Returned", tone: "bg-muted text-muted-foreground border-border" },
};

export const SOURCE_TYPE_LABELS: Record<JournalSourceType, string> = {
  POS_COUNTER_INVOICE: "POS Sale",
  POS_COUNTER_RETURN_REFUND: "POS Return",
  ROUTE_DELIVERY_INVOICE: "Route Invoice",
  VAN_SALES_INVOICE: "Van Sale",
  SUPPLIER_GRN_PURCHASE: "Supplier GRN",
  SUPPLIER_PAYMENT_SETTLEMENT: "Supplier Payout",
  COMPANY_DEPOT_CONVERSION: "Depot Conv.",
  CUSTOMER_PAYMENT_COLLECTION: "Customer Receipt",
  SALESMAN_EOD_CASH_SHORTAGE: "EOD Handover",
  PDC_CHEQUE_BOUNCE_REVERSAL: "Bounce Reversal",
  CUSTOMER_CLAIM_CREDIT_NOTE: "Customer Claim",
  SUPPLIER_CLAIM_DEBIT_NOTE: "Supplier Claim",
  ROUTE_OR_PETTY_EXPENSE: "Expense",
  EXPENSE_VOID_REVERSAL: "Expense Void",
  MANUAL_ADJUSTMENT_VOUCHER: "Manual JV",
};

export const COA_CATEGORY_LABELS: Record<GlAccountCategory, string> = {
  ASSET: "Assets",
  LIABILITY: "Liabilities",
  EQUITY: "Equity",
  REVENUE: "Revenue",
  COST_OF_GOODS_SOLD: "Cost of Goods Sold",
  EXPENSE: "Operating Expenses",
};

export function formatRs(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "Rs. 0.00";
  const n = Number(value);
  if (!Number.isFinite(n)) return "Rs. 0.00";
  const prefix = n < 0 ? "-Rs. " : "Rs. ";
  return `${prefix}${Math.abs(n).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatShortDate(iso: string): string {
  if (!iso) return "-";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-PK", { day: "2-digit", month: "short", year: "numeric" });
}

export function computeCreditPct(balance: string, limit: string): number {
  const lim = Number(limit);
  if (!Number.isFinite(lim) || lim <= 0) return 0;
  const bal = Number(balance);
  if (!Number.isFinite(bal) || bal <= 0) return 0;
  return Math.min(100, Math.round((bal / lim) * 100));
}

export async function financeApi<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const errJson = (await res.json().catch(() => null)) as { error?: { message?: string } | null } | null;
    throw new Error(errJson?.error?.message ?? `Request failed (${res.status}).`);
  }
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    error?: { message?: string } | null;
  } | null;
  if (!json?.success || json.data === undefined) {
    throw new Error(json?.error?.message ?? `Request failed (${res.status}).`);
  }
  return json.data;
}

export async function runFinanceAction(
  setBusy: (v: boolean) => void,
  action: () => Promise<string>
): Promise<{ ok: boolean; error?: string }> {
  setBusy(true);
  let out: { ok: boolean; error?: string } = { ok: false };
  try {
    const message = await action();
    toast.success(message);
    if (typeof window !== "undefined") window.setTimeout(() => refreshBellNow(), 400);
    out = { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Operation failed.";
    toast.error(msg);
    out = { ok: false, error: msg };
  }
  setBusy(false);
  return out;
}
