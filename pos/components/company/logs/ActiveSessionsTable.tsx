"use client";

import { useState, type ReactElement } from "react";
import type { ActiveSessionRowDto } from "@/lib/company/admin/admin-types";
import { formatDateTime } from "../admin/admin-format";
import { ActiveSessionsMobileCards } from "./AuditAndSessionMobileCards";

type SessionStatusFilter = "ACTIVE" | "REVOKED" | "ALL";

const SESSION_COLUMNS = [
  { label: "User & Role", right: false },
  { label: "Device & IP", right: false },
  { label: "Signed In", right: false },
  { label: "Expires", right: false },
  { label: "Status", right: false },
  { label: "Actions", right: true },
] as const;

export function ActiveSessionsTable({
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
  const [statusFilter, setStatusFilter] = useState<SessionStatusFilter>("ACTIVE");

  const visibleSessions = sessions.filter((s) => {
    if (statusFilter === "ACTIVE") return !s.isRevoked;
    if (statusFilter === "REVOKED") return s.isRevoked;
    return true;
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-full border border-border-subtle bg-card p-1 text-xs font-semibold">
          {(["ACTIVE", "REVOKED", "ALL"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-10 md:min-h-0 rounded-full px-3 py-1 transition-colors ${
                statusFilter === st ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {st === "ACTIVE" ? "Active" : st === "REVOKED" ? "Revoked" : "All"}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">{visibleSessions.length} session(s)</span>
      </div>

      {visibleSessions.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center shadow-sm">
          <p className="text-sm font-bold text-foreground">No {statusFilter.toLowerCase()} login sessions recorded</p>
          <p className="mt-1 text-xs text-muted-foreground">Refresh token sessions appear here as staff log in across web, desktop, or mobile.</p>
        </div>
      ) : (
        <>
          <ActiveSessionsMobileCards
            sessions={visibleSessions}
            canRevokeAny={canRevokeAny}
            busy={busy}
            onRevokeSession={onRevokeSession}
            onRevokeAllForUser={onRevokeAllForUser}
          />
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-sm">
          <table className="w-full text-left">
            <thead className="bg-card-subtle text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                {SESSION_COLUMNS.map((col) => (
                  <th key={col.label} className={`px-4 py-2.5${col.right ? " text-right" : ""}`}>
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleSessions.map((s) => {
                const canAct = !s.isRevoked && (canRevokeAny || s.isCurrentUser);
                return (
                  <tr key={s.id} className="border-t border-border-subtle transition-colors hover:bg-card-subtle">
                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold text-foreground">
                        {s.userName}
                        {s.isCurrentUser && <span className="ml-2 rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-bold text-primary">You</span>}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs text-muted-foreground">{s.userPhone}</span>
                        {s.roleType && (
                          <span className="rounded-full border border-border bg-card-subtle px-2 py-0.5 font-mono text-[10px] font-semibold text-foreground">
                            {s.roleType.replace(/_/g, " ")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      <p className="max-w-xs truncate font-medium text-foreground">{s.deviceName ?? "Browser / POS Terminal"}</p>
                      <p className="font-mono">{s.ipAddress ?? "—"}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">{formatDateTime(s.createdAt)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">{formatDateTime(s.expiresAt)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          s.isRevoked
                            ? "border-destructive-border bg-destructive-subtle text-destructive"
                            : "border-success-border bg-success-subtle text-success"
                        }`}
                      >
                        {s.isRevoked ? "Revoked" : "Active"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canAct && (
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onRevokeSession(s.id)}
                            className="rounded-full border border-destructive-border bg-destructive-subtle px-3 py-1 text-xs font-semibold text-destructive disabled:opacity-50"
                          >
                            Revoke
                          </button>
                          {canRevokeAny && onRevokeAllForUser && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onRevokeAllForUser(s.userId)}
                              className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:bg-card-subtle disabled:opacity-50"
                            >
                              Revoke All
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </>
      )}
    </div>
  );
}
