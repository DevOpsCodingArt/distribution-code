"use client";

import { useRef, useState, type ReactElement } from "react";
import { manualJournalSchema, validateFinanceSchema } from "@/lib/company/finance/finance-schemas";
import type { CoaAccountDto, GlAccountCategory } from "@/lib/company/finance/finance-types";
import { COA_CATEGORY_LABELS, formatRs } from "./finance-format";

interface DraftLine {
  id: string;
  accountCode: string;
  debitRs: string;
  creditRs: string;
  narration: string;
}

const CATEGORY_ORDER: GlAccountCategory[] = [
  "ASSET",
  "LIABILITY",
  "EQUITY",
  "REVENUE",
  "COST_OF_GOODS_SOLD",
  "EXPENSE",
];

function ManualJournalDrawer({
  open,
  coa,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  coa: CoaAccountDto[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [narration, setNarration] = useState("");
  const nextLineIdRef = useRef(3);
  const [lines, setLines] = useState<DraftLine[]>([
    { id: "jv-1", accountCode: coa[0]?.accountCode ?? "1001", debitRs: "", creditRs: "", narration: "" },
    { id: "jv-2", accountCode: coa[1]?.accountCode ?? "1010", debitRs: "", creditRs: "", narration: "" },
  ]);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (!open) return null;

  const totalDr = lines.reduce((s, l) => s + (Number(l.debitRs) || 0), 0);
  const totalCr = lines.reduce((s, l) => s + (Number(l.creditRs) || 0), 0);
  const balanced = totalDr > 0 && Math.abs(totalDr - totalCr) < 0.005;

  function updateLine(lineId: string, patch: Partial<DraftLine>): void {
    setLines((prev) => prev.map((l) => (l.id === lineId ? { ...l, ...patch } : l)));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateFinanceSchema(manualJournalSchema, { entryDate, narration, lines });
    if (!check.ok) {
      setErrMsg(check.firstError);
      return;
    }
    setErrMsg(null);
    const res = await onSubmit({ kind: "MANUAL_JOURNAL", ...check.data });
    if (!res.ok) setErrMsg(res.error ?? "Failed to post manual journal.");
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close journal drawer"
        disabled={busy}
        onClick={() => !busy && onClose()}
        className="fixed inset-0 bg-foreground/25"
      />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-foreground">Post Manual Journal Voucher (JV)</h2>
            <p className="text-xs text-muted-foreground">Strict double-entry: Total Debit must equal Total Credit.</p>
          </div>
          <button type="button" disabled={busy} onClick={onClose} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold">
            Close
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {errMsg && (
              <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2 text-xs font-medium text-destructive">
                {errMsg}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="jv-date" className="block text-xs font-semibold text-foreground">Date</label>
                <input
                  id="jv-date"
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="jv-nar" className="block text-xs font-semibold text-foreground">Narration *</label>
                <input
                  id="jv-nar"
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  placeholder="Month-end bank transfer / adjustment"
                  className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground"
                />
              </div>
            </div>

            <div className="space-y-2">
              {lines.map((line, idx) => (
                <div key={line.id} className="grid grid-cols-12 gap-2 rounded-xl border border-border-subtle bg-card-subtle p-2.5">
                  <select
                    aria-label={`Line ${idx + 1} Account`}
                    value={line.accountCode}
                    onChange={(e) => updateLine(line.id, { accountCode: e.target.value })}
                    className="col-span-5 rounded-lg border border-input bg-input-background px-2 py-1.5 text-xs text-foreground"
                  >
                    {coa.map((acc) => (
                      <option key={acc.id} value={acc.accountCode}>
                        {acc.accountCode} · {acc.accountName}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label={`Line ${idx + 1} Debit`}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Debit"
                    value={line.debitRs}
                    onChange={(e) => updateLine(line.id, { debitRs: e.target.value, creditRs: e.target.value ? "" : line.creditRs })}
                    className="col-span-3 rounded-lg border border-input bg-input-background px-2 py-1.5 font-mono text-xs text-foreground"
                  />
                  <input
                    aria-label={`Line ${idx + 1} Credit`}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Credit"
                    value={line.creditRs}
                    onChange={(e) => updateLine(line.id, { creditRs: e.target.value, debitRs: e.target.value ? "" : line.debitRs })}
                    className="col-span-3 rounded-lg border border-input bg-input-background px-2 py-1.5 font-mono text-xs text-foreground"
                  />
                  <button
                    type="button"
                    aria-label={`Remove line ${idx + 1}`}
                    disabled={lines.length <= 2}
                    onClick={() => setLines((prev) => prev.filter((item) => item.id !== line.id))}
                    className="col-span-1 rounded-lg border border-border text-xs font-bold text-muted-foreground hover:text-destructive disabled:opacity-30"
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  const id = `jv-${nextLineIdRef.current}`;
                  nextLineIdRef.current += 1;
                  setLines((prev) => [...prev, { id, accountCode: coa[0]?.accountCode ?? "1001", debitRs: "", creditRs: "", narration: "" }]);
                }}
                className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:bg-card-subtle"
              >
                + Add Line
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-card-subtle px-4 py-2.5 text-xs">
              <span className="font-mono font-bold text-foreground">DR {formatRs(totalDr)} / CR {formatRs(totalCr)}</span>
              <span className={`font-semibold ${balanced ? "text-success" : "text-destructive"}`}>
                {balanced ? "Balanced" : "Unbalanced"}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3.5">
            <button type="button" disabled={busy} onClick={onClose} className="rounded-full border border-border px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !balanced}
              className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
            >
              Post Journal
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function CoaAndJournalPanel({
  coa,
  trialBalance,
  canWrite,
  busy,
  onPostManualJournal,
}: {
  coa: CoaAccountDto[];
  trialBalance: { totalDebitsRs: string; totalCreditsRs: string; isBalanced: boolean } | null;
  canWrite: boolean;
  busy: boolean;
  onPostManualJournal: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement {
  const [jvOpen, setJvOpen] = useState(false);

  async function handlePost(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    const res = await onPostManualJournal(payload);
    if (res.ok) setJvOpen(false);
    return res;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Trial Balance Debits</p>
            <p className="font-mono text-lg font-bold text-foreground">{formatRs(trialBalance?.totalDebitsRs)}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Trial Balance Credits</p>
            <p className="font-mono text-lg font-bold text-foreground">{formatRs(trialBalance?.totalCreditsRs)}</p>
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-bold ${
              trialBalance?.isBalanced
                ? "border-success-border bg-success-subtle text-success"
                : "border-destructive-border bg-destructive-subtle text-destructive"
            }`}
          >
            {trialBalance?.isBalanced ? "Balanced Double-Entry GL" : "Out of Balance"}
          </span>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={() => setJvOpen(true)}
            className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            + Manual Journal Voucher
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {CATEGORY_ORDER.map((cat) => {
          const rows = coa.filter((a) => a.accountCategory === cat);
          if (rows.length === 0) return null;
          return (
            <div key={cat} className="overflow-hidden rounded-2xl border border-border-subtle bg-card shadow-sm">
              <div className="border-b border-border-subtle bg-card-subtle px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {COA_CATEGORY_LABELS[cat]}
              </div>
              <div className="divide-y divide-border-subtle">
                {rows.map((acc) => (
                  <div key={acc.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-primary">{acc.accountCode}</span>
                      <span className="ml-2 font-medium text-foreground">{acc.accountName}</span>
                    </div>
                    <span className="font-mono font-bold text-foreground">{formatRs(acc.currentBalance)}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {jvOpen && (
        <ManualJournalDrawer
          open={jvOpen}
          coa={coa}
          busy={busy}
          onClose={() => setJvOpen(false)}
          onSubmit={handlePost}
        />
      )}
    </div>
  );
}
