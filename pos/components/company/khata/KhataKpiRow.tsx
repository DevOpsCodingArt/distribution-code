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
      <div className="relative overflow-hidden rounded-2xl nexa-card p-4">
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-primary" />
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Total Receivables (Khata)</p>
        <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
          {formatRs(data.kpis.totalReceivablesRs)}
        </p>
        <p className="mt-1 text-xs text-ink-secondary">{data.customers.length} active customer ledgers</p>
      </div>
      <div className="relative overflow-hidden rounded-2xl nexa-card p-4">
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-info" />
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Total Payables (AP)</p>
        <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
          {data.kpis.totalPayablesRs !== null ? formatRs(data.kpis.totalPayablesRs) : "Restricted"}
        </p>
        <p className="mt-1 text-xs text-ink-secondary">
          {data.permissions.canViewPayables ? `${data.suppliers.length} suppliers` : "Office finance access only"}
        </p>
      </div>
      <button
        type="button"
        onClick={onFilterOverdue}
        className="relative overflow-hidden rounded-2xl nexa-card p-4 text-left transition-all hover:border-destructive-border hover:shadow-elevated cursor-pointer"
      >
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-destructive" />
        <p className="text-[11px] font-semibold uppercase tracking-wide text-destructive">Overdue &amp; Bounce Locked</p>
        <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-destructive">
          {formatRs(data.kpis.overdueOrLockedRs)}
        </p>
        <p className="mt-1 text-xs text-ink-secondary">{data.kpis.overdueOrLockedCount} shops require follow-up</p>
      </button>
      <button
        type="button"
        onClick={onOpenPending}
        className="relative overflow-hidden rounded-2xl nexa-card p-4 text-left transition-all hover:border-warning-border hover:shadow-elevated cursor-pointer"
      >
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-warning" />
        <p className="text-[11px] font-semibold uppercase tracking-wide text-warning">Pending Field Receipts</p>
        <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
          {formatRs(data.kpis.pendingFieldCollectionsRs)}
        </p>
        <p className="mt-1 text-xs text-ink-secondary">{data.kpis.pendingFieldCollectionsCount} waiting for EOD handover</p>
      </button>
    </div>
  );
}
