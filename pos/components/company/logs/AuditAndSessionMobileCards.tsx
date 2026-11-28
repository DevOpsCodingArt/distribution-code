"use client";

import type { ReactElement } from "react";
import type { ActiveSessionRowDto, AuditLogRowDto, AuditRiskLevel } from "@/lib/company/admin/admin-types";
import { formatDateTime } from "../admin/admin-format";

const RISK_BADGE: Record<AuditRiskLevel, string> = {
  HIGH: "border-destructive-border bg-destructive-subtle text-destructive",
  MEDIUM: "border-warning-border bg-warning-subtle text-warning",
  INFO: "border-border bg-muted text-muted-foreground",
};

export function AuditLogsMobileCards({
  logs,
  onSelectLog,
}: {
  logs: AuditLogRowDto[];
  onSelectLog: (log: AuditLogRowDto) => void;
}): ReactElement {
  return (
    <div className="space-y-2.5 md:hidden">
      {logs.map((l) => (
        <div key={l.id} className="space-y-2.5 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${RISK_BADGE[l.riskLevel]}`}>
                {l.riskLevel}
              </span>
              <span className="rounded-full border border-border bg-card-subtle px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-foreground">
                {l.moduleName}
              </span>
            </div>
            <span className="font-mono text-[10px] text-muted-foreground">
              {formatDateTime(l.createdAt)}
            </span>
          </div>

          <div>
            <p className="font-mono text-xs font-bold text-foreground">{l.actionType}</p>
            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              {l.entityTable} · {l.entityId.slice(0, 8)}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-2">
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{l.actorName}</p>
              <p className="truncate font-mono text-[10px] text-muted-foreground">
                {l.ipAddress ?? "—"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectLog(l)}
              className="min-h-11 shrink-0 rounded-xl border border-border bg-background px-3.5 text-xs font-semibold text-primary active:bg-card-subtle"
            >
              Inspect Diff
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ActiveSessionsMobileCards({
  sessions,
  canRevokeAny,
  busy,
  onRevokeSession,
  onRevokeAllForUser,
}: {
  sessions: ActiveSessionRowDto[];
  canRevokeAny: boolean;
  busy: boolean;
  onRevokeSession: (sessionId: string) => void;
  onRevokeAllForUser?: (userId: string) => void;
}): ReactElement {
  return (
    <div className="space-y-2.5 md:hidden">
      {sessions.map((s) => {
        const canAct = !s.isRevoked && (canRevokeAny || s.isCurrentUser);
        return (
          <div key={s.id} className="space-y-2.5 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">
                  {s.userName}
                  {s.isCurrentUser && (
                    <span className="ml-1.5 rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-bold text-primary">
                      You
                    </span>
                  )}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {s.userPhone}{s.roleType ? ` · ${s.roleType.replace(/_/g, " ")}` : ""}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  s.isRevoked
                    ? "border-destructive-border bg-destructive-subtle text-destructive"
                    : "border-success-border bg-success-subtle text-success"
                }`}
              >
                {s.isRevoked ? "Revoked" : "Active"}
              </span>
            </div>

            <div className="rounded-xl bg-card-subtle/60 px-3 py-2 text-[11px]">
              <p className="truncate font-medium text-foreground">{s.deviceName ?? "Browser / POS Terminal"}</p>
              <p className="font-mono text-muted-foreground">
                IP {s.ipAddress ?? "—"} · Signed in {formatDateTime(s.createdAt)}
              </p>
            </div>

            {canAct ? (
              <div className="flex items-center gap-2 border-t border-border-subtle pt-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRevokeSession(s.id)}
                  className="min-h-11 flex-1 rounded-xl border border-destructive-border bg-destructive-subtle px-3 text-xs font-semibold text-destructive disabled:opacity-50"
                >
                  Revoke Device
                </button>
                {canRevokeAny && onRevokeAllForUser ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRevokeAllForUser(s.userId)}
                    className="min-h-11 flex-1 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground disabled:opacity-50"
                  >
                    Revoke All
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
