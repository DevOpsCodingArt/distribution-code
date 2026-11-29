"use client";

import type { ReactElement } from "react";
import type { KhataWorkspacePayload } from "@/lib/company/finance/finance-types";
import { formatRs } from "../finance/finance-format";

export function KhataKpiRow({
  data,
  onFilterOverdue,
  onOpenPending,
}: {
  data: KhataWorkspacePayload;
  onFilterOverdue: () => void;
  onOpenPending: () => void;
}): ReactElement {
  return (
    <div className="hidden md:grid md:grid-cols-2 xl:grid-cols-4 gap-4">
      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Total Receivables (Khata)</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{formatRs(data.kpis.totalReceivablesRs)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{data.customers.length} active customer ledgers</p>
      </div>
      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Total Payables (AP)</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-foreground">
          {data.kpis.totalPayablesRs !== null ? formatRs(data.kpis.totalPayablesRs) : "Restricted"}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {data.permissions.canViewPayables ? `${data.suppliers.length} suppliers` : "Office finance access only"}
        </p>
      </div>
      <button
        type="button"
        onClick={onFilterOverdue}
        className="rounded-2xl border border-destructive-border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wide text-destructive">Overdue &amp; Bounce Locked</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-destructive">{formatRs(data.kpis.overdueOrLockedRs)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{data.kpis.overdueOrLockedCount} shops require follow-up</p>
      </button>
      <button
        type="button"
        onClick={onOpenPending}
        className="rounded-2xl border border-warning-border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wide text-warning">Pending Field Receipts</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{formatRs(data.kpis.pendingFieldCollectionsRs)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{data.kpis.pendingFieldCollectionsCount} waiting for EOD handover</p>
      </button>
    </div>
  );
}
