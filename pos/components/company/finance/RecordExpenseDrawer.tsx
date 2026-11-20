"use client";

import { useState, type ReactElement } from "react";
import { recordExpenseSchema, validateFinanceSchema } from "@/lib/company/finance/finance-schemas";
import type { ExpenseCategoryKey } from "@/lib/company/finance/finance-types";
import { EXPENSE_CATEGORY_OPTIONS } from "./finance-format";

interface RecordExpenseDrawerProps {
  open: boolean;
  staffPicker: Array<{ id: string; fullName: string }>;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}

function Err({ msg }: { msg?: string }): ReactElement | null {
  return msg ? <p className="mt-1 text-xs font-medium text-destructive">{msg}</p> : null;
}

export function RecordExpenseDrawer({
  open,
  staffPicker,
  busy,
  onClose,
  onSubmit,
}: RecordExpenseDrawerProps): ReactElement | null {
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategoryKey>("PETTY_LABOR");
  const [paidFrom, setPaidFrom] = useState<"CASH" | "BANK">("CASH");
  const [amountRs, setAmountRs] = useState("");
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [staffUserId, setStaffUserId] = useState("");
  const [narration, setNarration] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateFinanceSchema(recordExpenseSchema, {
      expenseCategory,
      paidFrom,
      amountRs,
      entryDate,
      staffUserId: staffUserId || null,
      narration,
    });
    if (!check.ok) {
      setFieldErrors(check.fieldErrors);
      setBannerErr(check.firstError);
      return;
    }
    setFieldErrors({});
    setBannerErr(null);
    const res = await onSubmit(check.data);
    if (!res.ok) setBannerErr(res.error ?? "Failed to post expense.");
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close expense drawer"
        disabled={busy}
        onClick={() => !busy && onClose()}
        className="fixed inset-0 bg-foreground/25"
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-foreground">Record Operational Expense</h2>
            <p className="text-xs text-muted-foreground">Auto-posts balanced expense & cash/bank GL voucher.</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
          >
            Close
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {bannerErr && (
              <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2.5 text-xs font-medium text-destructive">
                {bannerErr}
              </div>
            )}

            <div>
              <label htmlFor="exp-cat" className="block text-xs font-semibold text-foreground">Expense Account *</label>
              <select
                id="exp-cat"
                value={expenseCategory}
                onChange={(e) => setExpenseCategory(e.target.value as ExpenseCategoryKey)}
                className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
              >
                {EXPENSE_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.glCode} · {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="exp-from" className="block text-xs font-semibold text-foreground">Paid From *</label>
                <select
                  id="exp-from"
                  value={paidFrom}
                  onChange={(e) => setPaidFrom(e.target.value as "CASH" | "BANK")}
                  className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
                >
                  <option value="CASH">Cash in Safe (1001)</option>
                  <option value="BANK">Bank Account (1010)</option>
                </select>
              </div>
              <div>
                <label htmlFor="exp-amt" className="block text-xs font-semibold text-foreground">Amount (Rs.) *</label>
                <input
                  id="exp-amt"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amountRs}
                  onChange={(e) => setAmountRs(e.target.value)}
                  placeholder="3500.00"
                  className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground"
                />
                <Err msg={fieldErrors.amountRs} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="exp-date" className="block text-xs font-semibold text-foreground">Voucher Date</label>
                <input
                  id="exp-date"
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
                />
                <Err msg={fieldErrors.entryDate} />
              </div>
              <div>
                <label htmlFor="exp-staff" className="block text-xs font-semibold text-foreground">Staff / Driver (Optional)</label>
                <select
                  id="exp-staff"
                  value={staffUserId}
                  onChange={(e) => setStaffUserId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
                >
                  <option value="">None</option>
                  {staffPicker.map((s) => (
                    <option key={s.id} value={s.id}>{s.fullName}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="exp-note" className="block text-xs font-semibold text-foreground">Expense Description *</label>
              <textarea
                id="exp-note"
                rows={3}
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="Diesel refill for Van #2 North Route"
                className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
              />
              <Err msg={fieldErrors.narration} />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3.5">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
            >
              Post Expense
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
