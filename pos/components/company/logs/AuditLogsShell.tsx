"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import type { AuditLogRowDto, AuditLogsWorkspacePayload } from "@/lib/company/admin/admin-types";
import { adminApi, formatDateTime, runAdminAction } from "../admin/admin-format";
import { ActiveSessionsTable } from "./ActiveSessionsTable";
import { AuditDiffDrawer } from "./AuditDiffDrawer";

type LogTab = "AUDIT" | "SESSIONS";
type RangeFilter = "TODAY" | "7D" | "30D" | "ALL";

const AUDIT_COLUMNS = [
  { label: "Timestamp", right: false },
  { label: "Actor", right: false },
  { label: "Module", right: false },
  { label: "Action & Entity", right: false },
  { label: "IP", right: false },
  { label: "Diff", right: true },
] as const;

function matchesDateRange(iso: string, range: RangeFilter): boolean {
  if (range === "ALL") return true;
  const now = Date.now();
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return true;
  if (range === "TODAY") return iso.slice(0, 10) === new Date().toISOString().slice(0, 10);
  const days = range === "7D" ? 7 : 30;
  return ts >= now - days * 86_400_000;
}

export function AuditLogsShell({ initialData }: { initialData: AuditLogsWorkspacePayload }): ReactElement {
  const [data, setData] = useState<AuditLogsWorkspacePayload>(() => initialData);
  const [activeTab, setActiveTab] = useState<LogTab>("AUDIT");
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<RangeFilter>("ALL");
  const [moduleFilter, setModuleFilter] = useState("ALL");
  const [actorFilter, setActorFilter] = useState("ALL");
  const [selectedLog, setSelectedLog] = useState<AuditLogRowDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function refresh(): Promise<void> {
    setData(await adminApi<AuditLogsWorkspacePayload>("/api/company/logs"));
  }

  function handleRevoke(payload: { sessionId?: string; revokeAllForUserId?: string }): void {
    void runAdminAction(setBusy, setBanner, async () => {
      const res = await adminApi<{ revokedCount: number }>("/api/company/logs", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      await refresh();
      return `Revoked ${res.revokedCount} session(s) and cleared cache.`;
    });
  }

  const q = search.trim().toLowerCase();
  const filteredLogs = data.logs.filter((l) => {
    if (!matchesDateRange(l.createdAt, range)) return false;
    if (moduleFilter !== "ALL" && l.moduleName !== moduleFilter) return false;
    if (actorFilter !== "ALL" && l.actorUserId !== actorFilter) return false;
    if (!q) return true;
    return (
      l.actionType.toLowerCase().includes(q) ||
      l.entityTable.toLowerCase().includes(q) ||
      l.actorName.toLowerCase().includes(q) ||
      l.moduleName.toLowerCase().includes(q) ||
      (l.ipAddress?.toLowerCase().includes(q) ?? false) ||
      (l.reason?.toLowerCase().includes(q) ?? false)
    );
  });

  const filteredSessions = data.sessions.filter((s) =>
    !q ? true : s.userName.toLowerCase().includes(q) || s.userPhone.toLowerCase().includes(q) || (s.ipAddress?.toLowerCase().includes(q) ?? false)
  );

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h1 className="typo-h1 text-foreground">Audit Trail & Sessions</h1>
          <p className="text-xs text-muted-foreground">Tamper-evident activity log with field diffs and live session control.</p>
        </div>

        <div className="relative w-full max-w-xl flex-1">
          <input
            ref={searchRef}
            aria-label="Search audit action, table, actor, IP, or reason"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, table, actor, IP address, or reason..."
            className="w-full rounded-full border border-input bg-card py-2.5 pl-4 pr-14 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-kbd-border bg-kbd-bg px-1.5 py-0.5 font-mono text-[11px] font-semibold text-kbd-foreground">
            ⌘K
          </kbd>
        </div>

        <div className="flex items-center gap-1 rounded-full border border-border-subtle bg-card p-1 text-xs font-semibold">
          {(["TODAY", "7D", "30D", "ALL"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-full px-2.5 py-1 transition-colors ${range === r ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:text-foreground"}`}
            >
              {r === "TODAY" ? "Today" : r === "7D" ? "7d" : r === "30D" ? "30d" : "All"}
            </button>
          ))}
        </div>
      </div>

      {banner && (
        <div className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${banner.isError ? "border-destructive-border bg-destructive-subtle text-destructive" : "border-success-border bg-success-subtle text-success"}`}>
          {banner.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Recorded Events</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{filteredLogs.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">Immutable audit records matched</p>
        </div>
        <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Security & Finance Events</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-primary">{data.kpis.sensitiveEventsCount}</p>
          <p className="mt-1 text-xs text-muted-foreground">RBAC, staff, finance & settings writes</p>
        </div>
        <button type="button" onClick={() => setActiveTab("SESSIONS")} className="rounded-2xl border border-warning-border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-warning">Active Login Sessions</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{data.kpis.activeSessionsCount}</p>
          <p className="mt-1 text-xs text-muted-foreground">Click to inspect or revoke devices</p>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 rounded-full border border-border-subtle bg-card p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab("AUDIT")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${activeTab === "AUDIT" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-card-subtle hover:text-foreground"}`}
          >
            Immutable Audit Trail ({filteredLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("SESSIONS")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${activeTab === "SESSIONS" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-card-subtle hover:text-foreground"}`}
          >
            Active Sessions ({filteredSessions.length})
          </button>
        </div>

        {activeTab === "AUDIT" && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by module"
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="rounded-full border border-input bg-card px-3 py-1.5 text-xs font-semibold text-foreground"
            >
              <option value="ALL">All Modules</option>
              {data.modules.map((m) => (
                <option key={m} value={m}>{m.toUpperCase()}</option>
              ))}
            </select>
            <select
              aria-label="Filter by actor"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="rounded-full border border-input bg-card px-3 py-1.5 text-xs font-semibold text-foreground"
            >
              <option value="ALL">All Staff Actors</option>
              {data.actors.map((a) => (
                <option key={a.id} value={a.id}>{a.fullName}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {activeTab === "AUDIT" ? (
        filteredLogs.length === 0 ? (
          <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center shadow-sm">
            <p className="text-sm font-bold text-foreground">No audit events match your filters</p>
            <p className="mt-1 text-xs text-muted-foreground">Adjust date range, module, or search text.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-sm">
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
                {filteredLogs.map((l) => (
                  <tr key={l.id} className="border-t border-border-subtle transition-colors hover:bg-card-subtle">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">{formatDateTime(l.createdAt)}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-foreground">{l.actorName}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full border border-border bg-card-subtle px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-foreground">
                        {l.moduleName}
                      </span>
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
                        onClick={() => setSelectedLog(l)}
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
        )
      ) : (
        <ActiveSessionsTable
          sessions={filteredSessions}
          canRevokeAny={data.permissions.canRevokeAnySession}
          busy={busy}
          onRevokeSession={(sessionId) => handleRevoke({ sessionId })}
          onRevokeAllForUser={(revokeAllForUserId) => handleRevoke({ revokeAllForUserId })}
        />
      )}

      <AuditDiffDrawer entry={selectedLog} onClose={() => setSelectedLog(null)} />
    </section>
  );
}
