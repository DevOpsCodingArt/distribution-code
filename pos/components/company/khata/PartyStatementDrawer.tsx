"use client";

import { useEffect, useState, type ReactElement } from "react";
import type { PartyStatementPayload } from "@/lib/company/finance/finance-types";
import {
  computeCreditPct,
  financeApi,
  formatRs,
  formatShortDate,
  PDC_STATUS_META,
  SOURCE_TYPE_LABELS,
} from "../finance/finance-format";

interface PartyStatementDrawerProps {
  target: { partyType: "CUSTOMER" | "SUPPLIER"; partyId: string } | null;
  canLiftBounceLock: boolean;
  busy: boolean;
  onClose: () => void;
  onLiftBounceLock: (customerId: string) => Promise<{ ok: boolean }>;
  onCollectCustomer: (customerId: string) => void;
}

function StatementLedgerTable({ statement }: { statement: PartyStatementPayload }): ReactElement {
  if (statement.lines.length === 0) {
    return (
      <div className="rounded-xl border border-border-subtle bg-card-subtle p-6 text-center text-xs text-muted-foreground">
        No posted ledger entries for this party yet.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-border-subtle">
      <table className="w-full text-left text-xs">
        <thead className="bg-card-subtle text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Date</th>
            <th className="px-3 py-2">Voucher / Narration</th>
            <th className="px-3 py-2 text-right">Debit</th>
            <th className="px-3 py-2 text-right">Credit</th>
            <th className="px-3 py-2 text-right">Running</th>
          </tr>
        </thead>
        <tbody>
          {statement.lines.map((l) => (
            <tr key={l.lineId} className="border-t border-border-subtle">
              <td className="whitespace-nowrap px-3 py-2 font-mono text-muted-foreground">{formatShortDate(l.entryDate)}</td>
              <td className="px-3 py-2">
                <p className="font-mono font-semibold text-foreground">{l.voucherNumber}</p>
                <p className="text-muted-foreground">
                  {SOURCE_TYPE_LABELS[l.sourceType]} · {l.narration}
                </p>
              </td>
              <td className="px-3 py-2 text-right font-mono text-foreground">{Number(l.debitRs) > 0 ? formatRs(l.debitRs) : "-"}</td>
              <td className="px-3 py-2 text-right font-mono text-success">{Number(l.creditRs) > 0 ? formatRs(l.creditRs) : "-"}</td>
              <td className="px-3 py-2 text-right font-mono font-bold text-foreground">{formatRs(l.runningBalanceRs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatementSubSections({ statement }: { statement: PartyStatementPayload }): ReactElement {
  return (
    <div className="space-y-4">
      {statement.openInvoices.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Open Unpaid Invoices</h3>
          <div className="space-y-1.5">
            {statement.openInvoices.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between rounded-xl border border-border-subtle bg-card-subtle px-3 py-2 text-xs">
                <div>
                  <span className="font-mono font-semibold text-foreground">{inv.invoiceNumber}</span>
                  <span className="ml-2 text-muted-foreground">{formatShortDate(inv.invoiceDate)}</span>
                </div>
                <span className="font-mono font-bold text-foreground">Due {formatRs(inv.balanceDueOnKhata)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {statement.activeCheques.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">PDC Cheques</h3>
          <div className="space-y-1.5">
            {statement.activeCheques.map((chq) => {
              const meta = PDC_STATUS_META[chq.status];
              return (
                <div key={chq.id} className="flex items-center justify-between rounded-xl border border-border-subtle bg-card-subtle px-3 py-2 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-foreground">#{chq.chequeNumber}</span>
                    <span className="ml-2 text-muted-foreground">{chq.bankName} · Due {formatShortDate(chq.chequeMaturityDate)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.tone}`}>{meta.label}</span>
                    <span className="font-mono font-bold text-foreground">{formatRs(chq.chequeAmount)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function PartyStatementDrawer({
  target,
  canLiftBounceLock,
  busy,
  onClose,
  onLiftBounceLock,
  onCollectCustomer,
}: PartyStatementDrawerProps): ReactElement | null {
  const [statement, setStatement] = useState<PartyStatementPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    let active = true;
    const url = `/api/company/khata?partyType=${encodeURIComponent(target.partyType)}&partyId=${encodeURIComponent(target.partyId)}`;
    void financeApi<PartyStatementPayload>(url)
      .then((res) => {
        if (!active) return;
        setStatement(res);
        setErrorMsg(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setStatement(null);
        setErrorMsg(err instanceof Error ? err.message : "Failed to load statement.");
      });
    return () => {
      active = false;
    };
  }, [target]);

  if (!target) return null;
  const pct = statement ? computeCreditPct(statement.currentBalanceRs, statement.creditLimitRs) : 0;

  async function handleLift(): Promise<void> {
    if (!statement) return;
    const res = await onLiftBounceLock(statement.partyId);
    if (res.ok) setStatement({ ...statement, hasChequeBounceLock: false });
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close statement drawer"
        onClick={onClose}
        className="fixed inset-0 bg-foreground/25"
      />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {target.partyType === "CUSTOMER" ? "Customer Khata Statement" : "Supplier Ledger Statement"}
            </p>
            <h2 className="text-base font-bold text-foreground">{statement?.partyName ?? ""}</h2>
            {statement && (
              <p className="font-mono text-xs text-muted-foreground">
                {statement.partyCode} {statement.phone ? `· ${statement.phone}` : ""}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle"
            >
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle"
            >
              Close
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {errorMsg && (
            <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-3 text-xs font-medium text-destructive">
              {errorMsg}
            </div>
          )}

          {statement && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border-subtle bg-card-subtle p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Current Balance</p>
                  <p className="mt-1 font-mono text-xl font-bold text-foreground">{formatRs(statement.currentBalanceRs)}</p>
                </div>
                <div className="rounded-xl border border-border-subtle bg-card-subtle p-3.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <span>Credit Limit</span>
                    <span className="font-mono text-foreground">{pct}%</span>
                  </div>
                  <p className="mt-1 font-mono text-base font-bold text-foreground">{formatRs(statement.creditLimitRs)}</p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>

              {statement.hasChequeBounceLock && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-3">
                  <div>
                    <p className="text-xs font-bold text-destructive">Gate-Stop Freeze Active (Cheque Bounce)</p>
                    <p className="text-xs text-destructive">New credit orders and dispatches are blocked until office override.</p>
                  </div>
                  {canLiftBounceLock && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleLift()}
                      className="rounded-full bg-destructive px-3.5 py-1.5 text-xs font-semibold text-destructive-foreground disabled:opacity-50"
                    >
                      Lift Bounce Lock
                    </button>
                  )}
                </div>
              )}

              {statement.partyType === "CUSTOMER" && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onCollectCustomer(statement.partyId)}
                    className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
                  >
                    + Record Collection
                  </button>
                </div>
              )}

              <StatementSubSections statement={statement} />

              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Running Khata Ledger</h3>
                <StatementLedgerTable statement={statement} />
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
