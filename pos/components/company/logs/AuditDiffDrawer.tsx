"use client";

import { useState, type ReactElement } from "react";
import type { AuditLogRowDto, AuditRiskLevel } from "@/lib/company/admin/admin-types";
import { formatDateTime } from "../admin/admin-format";

interface DiffEntry {
  key: string;
  oldText: string;
  newText: string;
  status: "ADDED" | "REMOVED" | "CHANGED" | "SAME";
}

function stringifyVal(val: unknown): string {
  if (val === undefined) return "—";
  if (val === null) return "null";
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  return JSON.stringify(val);
}

function buildDiffRows(oldObj: Record<string, unknown> | null, newObj: Record<string, unknown> | null): DiffEntry[] {
  const o = oldObj ?? {};
  const n = newObj ?? {};
  const keys = [...new Set([...Object.keys(o), ...Object.keys(n)])].sort();
  return keys.map((key) => {
    const hasOld = Object.prototype.hasOwnProperty.call(o, key);
    const hasNew = Object.prototype.hasOwnProperty.call(n, key);
    const oldText = stringifyVal(o[key]);
    const newText = stringifyVal(n[key]);
    let status: DiffEntry["status"] = "SAME";
    if (!hasOld && hasNew) status = "ADDED";
    else if (hasOld && !hasNew) status = "REMOVED";
    else if (oldText !== newText) status = "CHANGED";
    return { key, oldText, newText, status };
  });
}

const STATUS_BADGE: Record<DiffEntry["status"], string> = {
  ADDED: "border-success-border bg-success-subtle text-success",
  CHANGED: "border-warning-border bg-warning-subtle text-warning",
  REMOVED: "border-destructive-border bg-destructive-subtle text-destructive",
  SAME: "border-border bg-muted text-muted-foreground",
};

const RISK_BADGE: Record<AuditRiskLevel, string> = {
  HIGH: "border-destructive-border bg-destructive-subtle text-destructive",
  MEDIUM: "border-warning-border bg-warning-subtle text-warning",
  INFO: "border-border bg-muted text-muted-foreground",
};

export function AuditDiffDrawer({
  entry,
  onClose,
  onFilterEntity,
}: {
  entry: AuditLogRowDto | null;
  onClose: () => void;
  onFilterEntity?: (entityId: string) => void;
}): ReactElement | null {
  const [rawView, setRawView] = useState(false);

  if (!entry) return null;
  const rows = buildDiffRows(entry.oldValues, entry.newValues);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close audit diff drawer"
        onClick={onClose}
        className="fixed inset-0 bg-foreground/25"
      />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border bg-card shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${RISK_BADGE[entry.riskLevel]}`}>
                {entry.riskLevel}
              </span>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {entry.moduleName} · {entry.entityTable}
              </p>
            </div>
            <h2 className="mt-1 font-mono text-base font-bold text-foreground">{entry.actionType}</h2>
            <p className="text-xs text-muted-foreground">
              {entry.actorName}
              {entry.actorRole ? ` (${entry.actorRole.replace(/_/g, " ")})` : ""} · {formatDateTime(entry.createdAt)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onFilterEntity && (
              <button
                type="button"
                onClick={() => {
                  onFilterEntity(entry.entityId);
                  onClose();
                }}
                className="rounded-full border border-primary bg-primary-subtle px-3 py-1.5 text-xs font-semibold text-primary"
              >
                Entity History
              </button>
            )}
            <button
              type="button"
              onClick={() => setRawView((v) => !v)}
              className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle"
            >
              {rawView ? "Field Diff" : "Raw JSON"}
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

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-border-subtle bg-card-subtle p-3.5 text-xs sm:grid-cols-2">
            <div>
              <span className="font-semibold text-muted-foreground">Entity ID:</span>{" "}
              <span className="font-mono text-foreground">{entry.entityId}</span>
            </div>
            <div>
              <span className="font-semibold text-muted-foreground">IP Address:</span>{" "}
              <span className="font-mono text-foreground">{entry.ipAddress ?? "—"}</span>
            </div>
            <div className="sm:col-span-2">
              <span className="font-semibold text-muted-foreground">Device / Agent:</span>{" "}
              <span className="text-foreground">{entry.deviceInfo ?? "—"}</span>
            </div>
            {entry.reason && (
              <div className="sm:col-span-2">
                <span className="font-semibold text-muted-foreground">Reason:</span>{" "}
                <span className="font-medium text-foreground">{entry.reason}</span>
              </div>
            )}
          </div>

          {rawView ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border-subtle bg-card-subtle p-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Before (oldValues)</p>
                <pre className="overflow-x-auto font-mono text-[11px] text-foreground">
                  {JSON.stringify(entry.oldValues ?? {}, null, 2)}
                </pre>
              </div>
              <div className="rounded-xl border border-border-subtle bg-card-subtle p-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">After (newValues)</p>
                <pre className="overflow-x-auto font-mono text-[11px] text-foreground">
                  {JSON.stringify(entry.newValues ?? {}, null, 2)}
                </pre>
              </div>
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-xl border border-border-subtle bg-card-subtle p-6 text-center text-xs text-muted-foreground">
              No field payload diff recorded for this event.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border-subtle">
              <table className="w-full text-left text-xs">
                <thead className="bg-card-subtle text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Field</th>
                    <th className="px-3 py-2">Before</th>
                    <th className="px-3 py-2">After</th>
                    <th className="px-3 py-2 text-right">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key} className="border-t border-border-subtle">
                      <td className="px-3 py-2 font-mono font-semibold text-foreground">{r.key}</td>
                      <td className="max-w-[180px] break-all px-3 py-2 font-mono text-muted-foreground">{r.oldText}</td>
                      <td className="max-w-[180px] break-all px-3 py-2 font-mono text-foreground">{r.newText}</td>
                      <td className="px-3 py-2 text-right">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[r.status]}`}>
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
