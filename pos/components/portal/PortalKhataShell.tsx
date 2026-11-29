"use client";

import { useState, type ReactElement } from "react";
import { MobileKpiGrid } from "@/components/ui/MobileKpiGrid";
import { ScrollableTabStrip } from "@/components/ui/ScrollableTabStrip";
import type { PortalKhataPayload } from "@/lib/portal/portal-types";
import { toast } from "@/lib/ui/toast";
import { formatRs, formatShortDate, portalApi } from "./portal-api";

type KhataTab = "STATEMENT" | "UNPAID" | "PDC";

export function PortalKhataShell({
  initialData,
}: {
  initialData: PortalKhataPayload;
}): ReactElement {
  const [data, setData] = useState<PortalKhataPayload>(initialData);
  const [tab, setTab] = useState<KhataTab>("STATEMENT");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [busy, setBusy] = useState(false);

  async function applyDateFilter(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setBusy(true);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
      const next = await portalApi<PortalKhataPayload>(`/api/portal/khata?${qs.toString()}`);
      setData(next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to filter statement.");
    } finally {
      setBusy(false);
    }
  }

  const c = data.customer;
  const barTone =
    data.creditUtilizationPct >= 90
      ? "bg-destructive"
      : data.creditUtilizationPct >= 70
        ? "bg-warning"
        : "bg-success";

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
          My Khata &amp; Credit Statement
        </h1>
        <p className="text-xs text-muted-foreground">
          Read-only view of your credit utilization, unpaid bills, PDC cheques, and ledger.
        </p>
      </div>

      <MobileKpiGrid
        items={[
          { id: "bal", label: "Outstanding", value: formatRs(c.currentOutstandingBalance), sub: `${data.openInvoicesCount} open bills`, valueClass: "text-destructive" },
          { id: "lim", label: "Credit Limit", value: formatRs(c.creditLimitAmount), sub: `Available ${formatRs(c.availableCreditAmount)}` },
          { id: "pdc", label: "Pending PDCs", value: formatRs(data.pendingPdcTotal), sub: `${data.pdcCheques.length} cheque(s)`, valueClass: "text-primary" },
          { id: "ovd", label: "Overdue Bills", value: String(data.overdueInvoicesCount), sub: c.hasChequeBounceLock ? "Bounce lock active" : "Account status", valueClass: data.overdueInvoicesCount > 0 ? "text-warning" : "text-success" },
        ]}
      />

      <div className="hidden md:grid md:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Outstanding Khata</p>
          <p className="mt-1 font-mono text-xl font-bold text-destructive">{formatRs(c.currentOutstandingBalance)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{data.openInvoicesCount} open invoice(s)</p>
        </div>
        <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Credit Limit</p>
          <p className="mt-1 font-mono text-xl font-bold text-foreground">{formatRs(c.creditLimitAmount)}</p>
          <p className="mt-0.5 text-xs text-success">Available: {formatRs(c.availableCreditAmount)}</p>
        </div>
        <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Pending PDC Vault</p>
          <p className="mt-1 font-mono text-xl font-bold text-primary">{formatRs(data.pendingPdcTotal)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{data.pdcCheques.length} total cheque(s)</p>
        </div>
        <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Overdue Aging</p>
          <p className={`mt-1 font-mono text-xl font-bold ${data.overdueInvoicesCount > 0 ? "text-warning" : "text-success"}`}>
            {data.overdueInvoicesCount} Bills
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {c.hasChequeBounceLock ? "Cheque Bounce Hold Active" : "Credit Standing Active"}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-foreground">Credit Limit Utilization</span>
          <span className="font-mono text-foreground">{data.creditUtilizationPct}%</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
          <div className={`h-full rounded-full ${barTone}`} style={{ width: `${data.creditUtilizationPct}%` }} />
        </div>
      </div>

      <ScrollableTabStrip
        ariaLabel="Khata views"
        activeId={tab}
        onSelect={setTab}
        tabs={[
          { id: "STATEMENT", label: "Ledger Statement", count: data.statement.length },
          { id: "UNPAID", label: "Unpaid Invoices", count: data.unpaidInvoices.length },
          { id: "PDC", label: "PDC Cheques", count: data.pdcCheques.length },
        ]}
      />

      {tab === "STATEMENT" && (
        <div className="space-y-3">
          <form onSubmit={(e) => void applyDateFilter(e)} className="flex flex-wrap items-end gap-2 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs">
            <div className="flex-1 min-w-[130px]">
              <label htmlFor="kh-from" className="mb-1 block font-semibold text-muted-foreground">From</label>
              <input id="kh-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-foreground" />
            </div>
            <div className="flex-1 min-w-[130px]">
              <label htmlFor="kh-to" className="mb-1 block font-semibold text-muted-foreground">To</label>
              <input id="kh-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-foreground" />
            </div>
            <button type="submit" disabled={busy} className="min-h-11 md:min-h-9 rounded-xl bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50">
              {busy ? "Filtering..." : "Filter"}
            </button>
          </form>

          {data.statement.length === 0 ? (
            <div className="rounded-2xl border border-border-subtle bg-card p-8 text-center text-xs text-muted-foreground">
              No ledger entries in this period.
            </div>
          ) : (
            <>
              <div className="space-y-2 md:hidden">
                {data.statement.map((row) => (
                  <div key={row.id} className="rounded-2xl border border-border-subtle bg-card p-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-primary">{row.referenceNumber}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">{formatShortDate(row.entryDate)}</span>
                    </div>
                    <p className="text-foreground">{row.description}</p>
                    <div className="flex items-center justify-between border-t border-border-subtle pt-1.5 font-mono">
                      <span className={Number(row.debitAmount) > 0 ? "font-bold text-destructive" : "font-bold text-success"}>
                        {Number(row.debitAmount) > 0 ? `+DR ${formatRs(row.debitAmount)}` : `-CR ${formatRs(row.creditAmount)}`}
                      </span>
                      <span className="font-semibold text-foreground">Bal: {formatRs(row.runningBalance)}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-card-subtle text-[11px] font-semibold uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Reference</th>
                      <th className="px-4 py-2.5">Description</th>
                      <th className="px-4 py-2.5 text-right">Debit</th>
                      <th className="px-4 py-2.5 text-right">Credit</th>
                      <th className="px-4 py-2.5 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.statement.map((row) => (
                      <tr key={row.id} className="border-t border-border-subtle">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-muted-foreground">{formatShortDate(row.entryDate)}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-primary">{row.referenceNumber}</td>
                        <td className="px-4 py-2.5 text-foreground">{row.description}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-destructive">
                          {Number(row.debitAmount) > 0 ? formatRs(row.debitAmount) : "-"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-success">
                          {Number(row.creditAmount) > 0 ? formatRs(row.creditAmount) : "-"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold text-foreground">
                          {formatRs(row.runningBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {tab === "UNPAID" && (
        <div className="space-y-2.5">
          {data.unpaidInvoices.length === 0 ? (
            <div className="rounded-2xl border border-border-subtle bg-card p-8 text-center text-xs text-muted-foreground">
              No unpaid invoices. Your Khata is clear.
            </div>
          ) : (
            data.unpaidInvoices.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-card p-4 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-foreground">{inv.invoiceNumber}</span>
                    {inv.isOverdue && (
                      <span className="rounded-full border border-destructive-border bg-destructive-subtle px-2 py-0.5 text-[10px] font-bold text-destructive">
                        Overdue ({inv.daysOld}d)
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-muted-foreground">
                    Dated {formatShortDate(inv.invoiceDate)} · Bill Total {formatRs(inv.netPayableAmount)}
                  </p>
                </div>
                <p className="font-mono text-base font-bold text-destructive">
                  Due {formatRs(inv.balanceDueOnKhata)}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "PDC" && (
        <div className="space-y-2.5">
          {data.pdcCheques.length === 0 ? (
            <div className="rounded-2xl border border-border-subtle bg-card p-8 text-center text-xs text-muted-foreground">
              No post-dated cheques recorded for your account.
            </div>
          ) : (
            data.pdcCheques.map((chq) => (
              <div key={chq.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-card p-4 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-foreground">#{chq.chequeNumber}</span>
                    <span className="rounded-full border border-border bg-card-subtle px-2 py-0.5 text-[10px] font-semibold text-foreground">
                      {chq.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  <p className="mt-0.5 text-muted-foreground">
                    {chq.bankName} · Maturity {formatShortDate(chq.chequeMaturityDate)}
                  </p>
                  {chq.bounceReason && <p className="mt-0.5 font-semibold text-destructive">Bounce: {chq.bounceReason}</p>}
                </div>
                <p className="font-mono text-base font-bold text-foreground">{formatRs(chq.chequeAmount)}</p>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
