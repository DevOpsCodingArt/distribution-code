import { z } from "zod";
import { toCents } from "@/lib/core-engine/money";

const PAYMENT_MODES = ["CASH", "CARD_POS", "BANK_TRANSFER_QR", "CHEQUE_PDC", "MOBILE_WALLET"] as const;
const SUPPLIER_PAY_MODES = ["CASH", "BANK_TRANSFER_QR"] as const;
const EXPENSE_CATEGORIES = ["FUEL_ROUTE", "PETTY_LABOR", "RENT_UTILITIES"] as const;
const PDC_ACTIONS = ["RECEIVE_IN_SAFE", "DEPOSIT_IN_BANK", "MARK_CLEARED", "MARK_BOUNCED", "RETURN_TO_CUSTOMER"] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEC2_RE = /^\d+(\.\d{1,2})?$/;
const optAny = () => z.unknown().optional();

const reqUuid = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => UUID_RE.test(v), `Valid ${label} is required.`);

const optUuid = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
    .refine((v) => v === null || UUID_RE.test(v), `Invalid ${label}.`);

const optTrimmed = (maxLen: number, label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length <= maxLen, `${label} exceeds ${maxLen} characters.`)
    .transform((v) => (v === "" ? null : v));

const reqPositiveAmount = (label: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null ? "" : String(v).trim()))
    .refine((v) => DEC2_RE.test(v), `${label} must be a valid amount (max 2 decimals).`)
    .transform((v) => Number(v))
    .refine((n) => Number.isFinite(n) && n > 0 && n <= 999_999_999.99, `${label} must be greater than Rs. 0.`)
    .transform((n) => n.toFixed(2));

const optNonNegAmount = (label: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null || String(v).trim() === "" ? "0.00" : String(v).trim()))
    .refine((v) => DEC2_RE.test(v), `${label} must be a valid amount.`)
    .transform((v) => Number(v))
    .refine((n) => Number.isFinite(n) && n >= 0 && n <= 999_999_999.99, `${label} out of range.`)
    .transform((n) => n.toFixed(2));

const optDate = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v === "" || DATE_RE.test(v), `${label} must be YYYY-MM-DD.`)
    .transform((v) => (v === "" ? null : v));

const optMediaKey = optAny()
  .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
  .refine((v) => v === null || v.startsWith("private/") || v.startsWith("/api/media"), "Invalid cheque scan key.");

export const recordCollectionSchema = z
  .object({
    customerId: reqUuid("Customer"),
    paymentMode: z.enum(PAYMENT_MODES).default("CASH"),
    amountCollected: reqPositiveAmount("Collection Amount"),
    bankReferenceOrTxnId: optTrimmed(120, "Reference / Txn ID"),
    narration: optTrimmed(240, "Note"),
    bankName: optTrimmed(150, "Bank Name"),
    branchName: optTrimmed(150, "Branch Name"),
    chequeNumber: optTrimmed(80, "Cheque Number"),
    chequeMaturityDate: optDate("Cheque Maturity Date"),
    chequePhotoUrl: optMediaKey,
  })
  .superRefine((d, ctx) => {
    if ((d.paymentMode === "BANK_TRANSFER_QR" || d.paymentMode === "MOBILE_WALLET") && !d.bankReferenceOrTxnId) {
      ctx.addIssue({ code: "custom", path: ["bankReferenceOrTxnId"], message: "Bank / Wallet reference ID is required." });
    }
    if (d.paymentMode === "CHEQUE_PDC") {
      if (!d.bankName || d.bankName.length < 2) {
        ctx.addIssue({ code: "custom", path: ["bankName"], message: "Bank Name is required for PDC cheque." });
      }
      if (!d.chequeNumber || d.chequeNumber.length < 3) {
        ctx.addIssue({ code: "custom", path: ["chequeNumber"], message: "Cheque Number must be at least 3 characters." });
      }
      if (!d.chequeMaturityDate) {
        ctx.addIssue({ code: "custom", path: ["chequeMaturityDate"], message: "Cheque Maturity Date is required." });
      }
    }
  });

export const supplierPaymentSchema = z
  .object({
    supplierId: reqUuid("Supplier"),
    paymentMode: z.enum(SUPPLIER_PAY_MODES).default("CASH"),
    amountPaid: reqPositiveAmount("Payment Amount"),
    bankReferenceOrTxnId: optTrimmed(120, "Bank Reference"),
    narration: optTrimmed(240, "Note"),
  })
  .superRefine((d, ctx) => {
    if (d.paymentMode === "BANK_TRANSFER_QR" && !d.bankReferenceOrTxnId) {
      ctx.addIssue({ code: "custom", path: ["bankReferenceOrTxnId"], message: "Bank reference is required for bank transfers." });
    }
  });

export const recordExpenseSchema = z.object({
  expenseCategory: z.enum(EXPENSE_CATEGORIES).default("PETTY_LABOR"),
  paidFrom: z.enum(["CASH", "BANK"]).default("CASH"),
  amountRs: reqPositiveAmount("Expense Amount"),
  entryDate: optDate("Expense Date").transform((v) => v ?? new Date().toISOString().slice(0, 10)),
  staffUserId: optUuid("Staff Member"),
  narration: optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length >= 3 && v.length <= 280, "Expense description must be 3-280 characters."),
});

export const pdcTransitionSchema = z
  .object({
    chequeId: reqUuid("Cheque"),
    action: z.enum(PDC_ACTIONS),
    bounceReason: optTrimmed(240, "Bounce Reason"),
    bouncePenaltyRs: optNonNegAmount("Bounce Penalty"),
  })
  .superRefine((d, ctx) => {
    if (d.action === "MARK_BOUNCED" && (!d.bounceReason || d.bounceReason.length < 3)) {
      ctx.addIssue({ code: "custom", path: ["bounceReason"], message: "Enter bounce reason (at least 3 characters)." });
    }
  });

export const eodHandoverSchema = z.object({
  fieldStaffUserId: reqUuid("Field Staff"),
  routeDate: optDate("Route Date").transform((v) => v ?? new Date().toISOString().slice(0, 10)),
  denominations: z
    .record(z.string(), z.coerce.number().int().min(0).max(100_000))
    .default({}),
});

export const voidExpenseSchema = z.object({
  journalEntryId: reqUuid("Expense Voucher"),
  reason: optTrimmed(240, "Void Reason"),
});

export const manualJournalSchema = z
  .object({
    entryDate: optDate("Entry Date").transform((v) => v ?? new Date().toISOString().slice(0, 10)),
    narration: optAny()
      .transform((v) => (typeof v === "string" ? v.trim() : ""))
      .refine((v) => v.length >= 3 && v.length <= 280, "Voucher narration must be 3-280 characters."),
    lines: z
      .array(
        z.object({
          accountCode: z.string().trim().min(3, "Select GL account."),
          debitRs: optNonNegAmount("Debit"),
          creditRs: optNonNegAmount("Credit"),
          narration: optTrimmed(200, "Line Note"),
        })
      )
      .min(2, "At least 2 journal lines are required."),
  })
  .superRefine((d, ctx) => {
    let dr = BigInt(0);
    let cr = BigInt(0);
    for (let i = 0; i < d.lines.length; i += 1) {
      const l = d.lines[i];
      const dC = toCents(l.debitRs);
      const cC = toCents(l.creditRs);
      if (dC > BigInt(0) && cC > BigInt(0)) {
        ctx.addIssue({ code: "custom", path: [`lines.${i}`], message: "A line cannot have both Debit and Credit." });
      }
      dr += dC;
      cr += cC;
    }
    if (dr <= BigInt(0)) {
      ctx.addIssue({ code: "custom", path: ["lines"], message: "Journal total must be greater than Rs. 0.00." });
    } else if (dr !== cr) {
      ctx.addIssue({ code: "custom", path: ["lines"], message: "Journal entry is unbalanced: Total Debit must equal Total Credit." });
    }
  });

export function validateFinanceSchema<T>(
  schema: z.ZodType<T>,
  input: unknown
): { ok: true; data: T } | { ok: false; fieldErrors: Record<string, string>; firstError: string } {
  const res = schema.safeParse(input);
  if (res.success) return { ok: true, data: res.data };
  const fieldErrors: Record<string, string> = {};
  for (const issue of res.error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return {
    ok: false,
    fieldErrors,
    firstError: res.error.issues[0]?.message ?? "Please fix highlighted validation errors.",
  };
}
