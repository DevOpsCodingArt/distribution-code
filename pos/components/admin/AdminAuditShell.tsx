"use client";

import { useState, type ReactElement } from "react";
import { ScrollableTabStrip } from "@/components/ui/ScrollableTabStrip";
import type { AdminAuditPayload } from "@/lib/admin/admin-types";
import { toast } from "@/lib/ui/toast";
import { formatDate, superAdminApi } from "./admin-api";

type AuditTab = "SESSIONS" | "SYNC" | "LOGS";

export function AdminAuditShell({
  initialData,
}: {
  initialData: AdminAuditPayload;
}): ReactElement {
  const [data, setData] = useState<AdminAuditPayload>(initialData);
  const [tab, setTab] = useState<AuditTab>("SESSIONS");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function revokeSession(sessionId: string): Promise<void> {
    setBusyId(sessionId);
    try {
      await superAdminApi("/api/admin/audit", {
        method: "PATCH",
        body: JSON.stringify({ sessionId }),
      });
      setData(await superAdminApi<AdminAuditPayload>("/api/admin/audit"));
      toast.success("Session token revoked immediately.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke session.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
          Platform Audit, Sessions &amp; Sync Health
        </h1>
        <p className="text-xs text-muted-foreground">
          Monitor live login tokens across all distributors, inspect sync queues, and review audit events.
        </p>
      </div>

      <ScrollableTabStrip
        ariaLabel="Platform audit sections"
        activeId={tab}
        onSelect={setTab}
        tabs={[
          { id: "SESSIONS", label: "Active Sessions", count: data.activeSessions.length },
          { id: "SYNC", label: "Sync Outbox", count: data.syncOutbox.length },
          { id: "LOGS", label: "Audit Trail", count: data.recentAuditLogs.length },
        ]}
      />

      {tab === "SESSIONS" && (
        <div className="space-y-2.5">
          {data.activeSessions.length === 0 ? (
            <div className="rounded-2xl border border-border-subtle bg-card p-8 text-center text-xs text-muted-foreground">
              No active refresh sessions.
            </div>
          ) : (
            data.activeSessions.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-foreground">{s.userFullName}</span>
                    {s.tenantSlug && (
                      <span className="rounded-full bg-primary-subtle px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
                        /{s.tenantSlug}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                    {s.userEmail ?? "-"} · {s.ipAddress ?? "unknown IP"} · {s.deviceName ?? "Web"} · Expires {formatDate(s.expiresAt)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === s.id}
                  onClick={() => void revokeSession(s.id)}
                  className="min-h-11 md:min-h-8 rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 font-semibold text-destructive disabled:opacity-50"
                >
                  {busyId === s.id ? "Revoking..." : "Revoke"}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "SYNC" && (
        <div className="space-y-2.5">
          {data.syncOutbox.length === 0 ? (
            <div className="rounded-2xl border border-border-subtle bg-card p-8 text-center text-xs text-muted-foreground">
              Sync outbox queue is clean (0 records).
            </div>
          ) : (
            data.syncOutbox.map((row) => (
              <div key={row.id} className="rounded-2xl border border-border-subtle bg-card p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-foreground">/{row.tenantSlug} · {row.entityTable}</span>
                  <span className="rounded-full border border-border bg-card-subtle px-2 py-0.5 font-mono text-[10px] font-semibold">
                    {row.syncStatus} (retries: {row.retryCount})
                  </span>
                </div>
                {row.errorMessage && <p className="text-destructive">{row.errorMessage}</p>}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "LOGS" && (
        <div className="space-y-2">
          {data.recentAuditLogs.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-card-subtle px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
                    /{l.tenantSlug}
                  </span>
                  <span className="font-mono font-bold text-foreground">{l.actionType}</span>
                  <span className="text-muted-foreground">({l.moduleName} · {l.entityTable})</span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  By {l.actorName ?? "System"} · {l.ipAddress ?? "-"}
                </p>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">{formatDate(l.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
