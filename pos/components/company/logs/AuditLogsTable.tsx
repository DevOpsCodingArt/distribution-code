"use client";

import type { ReactElement } from "react";
import type { AuditLogRowDto, AuditRiskLevel } from "@/lib/company/admin/admin-types";
import { formatDateTime } from "../admin/admin-format";
import { AuditLogsMobileCards } from "./AuditAndSessionMobileCards";

const AUDIT_COLUMNS = [
  { label: "Timestamp", right: false },
  { label: "Actor", right: false },
  { label: "Risk & Module", right: false },
  { label: "Action & Entity", right: false },
  { label: "IP", right: false },
  { label: "Diff", right: true },
] as const;

const RISK_BADGE: Record<AuditRiskLevel, string> = {
  HIGH: "border-destructive-border bg-destructive-subtle text-destructive",
  MEDIUM: "border-warning-border bg-warning-subtle text-warning",
  INFO: "border-border bg-muted text-muted-foreground",
};

export function AuditLogsTable({
  logs,
  page,
  totalPages,
  totalMatchedCount,
  onSelectLog,
  onPageChange,
}: {
  logs: AuditLogRowDto[];
  page: number;
  totalPages: number;
  totalMatchedCount: number;
  onSelectLog: (log: AuditLogRowDto) => void;
  onPageChange: (nextPage: number) => void;
}): ReactElement {
  if (logs.length === 0) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center shadow-sm">
        <p className="text-sm font-bold text-foreground">No audit events match your filters</p>
        <p className="mt-1 text-xs text-muted-foreground">Adjust date range, module, risk filter, or search text.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <AuditLogsMobileCards logs={logs} onSelectLog={onSelectLog} />
      <div className="hidden md:block overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-sm">
        <table className="w-full text-left">
          <thead className="bg-card-subtle text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <tr>
              {AUDIT_COLUMNS.map((col) => (
                <th key={col.label} className={`px-4 py-2.5${col.right ? " text-right" : ""}`}>
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-t border-border-subtle transition-colors hover:bg-card-subtle">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">{formatDateTime(l.createdAt)}</td>
                <td className="px-4 py-3">
                  <p className="text-xs font-semibold text-foreground">{l.actorName}</p>
                  {l.actorRole && <p className="font-mono text-[10px] text-muted-foreground">{l.actorRole.replace(/_/g, " ")}</p>}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${RISK_BADGE[l.riskLevel]}`}>
                      {l.riskLevel}
                    </span>
                    <span className="rounded-full border border-border bg-card-subtle px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-foreground">
                      {l.moduleName}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <p className="font-mono text-xs font-semibold text-foreground">{l.actionType}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {l.entityTable} · {l.entityId.slice(0, 8)}
                  </p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">{l.ipAddress ?? "—"}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onSelectLog(l)}
                    className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-primary hover:bg-card-subtle"
                  >
                    Inspect Diff
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-border-subtle bg-card px-4 py-2.5 text-xs">
        <span className="text-muted-foreground">
          Page <span className="font-mono font-semibold text-foreground">{page}</span> of{" "}
          <span className="font-mono font-semibold text-foreground">{totalPages}</span> ({totalMatchedCount} matched)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="min-h-11 md:min-h-0 rounded-xl md:rounded-full border border-border bg-background px-3.5 py-1 font-semibold text-foreground hover:bg-card-subtle disabled:opacity-40"
          >
            Prev
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            className="min-h-11 md:min-h-0 rounded-xl md:rounded-full border border-border bg-background px-3.5 py-1 font-semibold text-foreground hover:bg-card-subtle disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
