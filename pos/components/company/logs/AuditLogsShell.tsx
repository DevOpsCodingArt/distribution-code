"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import type { AuditLogRowDto, AuditLogsWorkspacePayload } from "@/lib/company/admin/admin-types";
import { adminApi, runAdminAction } from "../admin/admin-format";
import { ActiveSessionsTable } from "./ActiveSessionsTable";
import { AuditDiffDrawer } from "./AuditDiffDrawer";
import { AuditLogsTable } from "./AuditLogsTable";

type LogTab = "AUDIT" | "SESSIONS";
type RangeFilter = "TODAY" | "7D" | "30D" | "ALL";

interface FilterQuery {
  range: RangeFilter;
  module: string;
  actorId: string;
  entityId: string;
  highRiskOnly: boolean;
  q: string;
  page: number;
}

function buildLogsUrl(f: FilterQuery, format?: "csv"): string {
  const sp = new URLSearchParams();
  if (f.range !== "ALL") sp.set("range", f.range);
  if (f.module !== "ALL") sp.set("module", f.module);
  if (f.actorId !== "ALL") sp.set("actorId", f.actorId);
  if (f.entityId.trim()) sp.set("entityId", f.entityId.trim());
  if (f.highRiskOnly) sp.set("risk", "HIGH");
  if (f.q.trim()) sp.set("q", f.q.trim());
  if (format === "csv") {
    sp.set("format", "csv");
  } else if (f.page > 1) {
    sp.set("page", String(f.page));
  }
  const qs = sp.toString();
  return qs ? `/api/company/logs?${qs}` : "/api/company/logs";
}

async function loadLogsPayload(url: string, signal: AbortSignal): Promise<AuditLogsWorkspacePayload | null> {
  const res = await fetch(url, { signal, cache: "no-store" });
  if (!res.ok) return null;
  const json = (await res.json()) as { success?: boolean; data?: AuditLogsWorkspacePayload };
  return json.success && json.data ? json.data : null;
}

export function AuditLogsShell({
  initialData,
  initialEntityId = "",
}: {
  initialData: AuditLogsWorkspacePayload;
  initialEntityId?: string;
}): ReactElement {
  const { data, setData } = useWorkspaceQuery({
    apiUrl: initialEntityId
      ? `/api/company/logs?entityId=${encodeURIComponent(initialEntityId)}`
      : ROUTE_API_PREFETCH_MAP["/company/logs"],
    initialData,
  });
  const [activeTab, setActiveTab] = useState<LogTab>("AUDIT");
  const [query, setQuery] = useState<FilterQuery>(() => ({
    range: "ALL",
    module: "ALL",
    actorId: "ALL",
    entityId: initialEntityId,
    highRiskOnly: false,
    q: "",
    page: initialData.pagination.page,
  }));
  const [selectedLog, setSelectedLog] = useState<AuditLogRowDto | null>(null);
  const [busy, setBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<number | null>(null);
  const sessionsLoadedRef = useRef<boolean>(initialData.sessions.length > 0);

  function ensureSessionsLoaded(): void {
    if (sessionsLoadedRef.current) return;
    sessionsLoadedRef.current = true;
    void adminApi<AuditLogsWorkspacePayload>("/api/company/logs?tab=SESSIONS")
      .then((s) => setData((prev) => ({ ...prev, kpis: s.kpis, sessions: s.sessions })))
      .catch(() => { sessionsLoadedRef.current = false; });
  }

  function handleSelectLog(row: AuditLogRowDto): void {
    setSelectedLog(row);
    if (row.oldValues === null && row.newValues === null) {
      void adminApi<{ oldValues: Record<string, unknown> | null; newValues: Record<string, unknown> | null }>(
        `/api/company/logs?diffLogId=${encodeURIComponent(row.id)}`
      )
        .then((diff) => {
          setSelectedLog((cur) => (cur?.id === row.id ? { ...cur, ...diff } : cur));
        })
        .catch(() => {});
    }
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, []);

  function runFilterQuery(next: FilterQuery, delayMs = 0): void {
    setQuery(next);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const url = buildLogsUrl(next);
    const exec = (): void => {
      void loadLogsPayload(url, ctrl.signal)
        .then((payload) => {
          if (payload) setData(payload);
        })
        .catch(() => {});
    };
    if (delayMs > 0) debounceRef.current = window.setTimeout(exec, delayMs);
    else exec();
  }

  async function refresh(): Promise<void> {
    setData(await adminApi<AuditLogsWorkspacePayload>(buildLogsUrl(query)));
  }

  function handleRevoke(payload: { sessionId?: string; revokeAllForUserId?: string }): void {
    void runAdminAction(setBusy, async () => {
      const res = await adminApi<{ revokedCount: number }>("/api/company/logs", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      await refresh();
      return `Revoked ${res.revokedCount} session(s) and cleared cache.`;
    });
  }

  const qLower = query.q.trim().toLowerCase();
  const filteredSessions = data.sessions.filter((s) =>
    !qLower ? true : s.userName.toLowerCase().includes(qLower) || s.userPhone.toLowerCase().includes(qLower) || (s.ipAddress?.toLowerCase().includes(qLower) ?? false)
  );
  const csvDownloadUrl = buildLogsUrl(query, "csv");

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h1 className="typo-h1 text-foreground">Audit Trail & Sessions</h1>
          <p className="text-xs text-muted-foreground">Server-indexed tamper-evident activity log with risk tagging, diffs, and live session control.</p>
        </div>

        <div className="relative w-full max-w-xl flex-1">
          <input
            ref={searchRef}
            aria-label="Search audit action, table, entity ID, IP, or reason"
            value={query.q}
            onChange={(e) => runFilterQuery({ ...query, q: e.target.value, page: 1 }, 250)}
            placeholder="Search action, table, entity ID, IP address, or reason..."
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
              onClick={() => runFilterQuery({ ...query, range: r, page: 1 })}
              className={`rounded-full px-2.5 py-1 transition-colors ${query.range === r ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:text-foreground"}`}
            >
              {r === "TODAY" ? "Today" : r === "7D" ? "7d" : r === "30D" ? "30d" : "All"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Matched Events</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{data.pagination.totalMatchedCount}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Page {data.pagination.page} of {data.pagination.totalPages} · {data.kpis.sensitiveEventsCount} sensitive
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setActiveTab("AUDIT");
            runFilterQuery({ ...query, highRiskOnly: !query.highRiskOnly, page: 1 });
          }}
          className={`rounded-2xl border p-4 text-left shadow-sm transition-shadow hover:shadow-md ${
            query.highRiskOnly ? "border-destructive-border bg-destructive-subtle" : "border-border-subtle bg-card"
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-destructive">High-Risk Events</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{data.kpis.highRiskCount}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {query.highRiskOnly ? "Showing high-risk only (click to reset)" : "RBAC, PIN overrides, revokes, failed logins"}
          </p>
        </button>
        <button
          type="button"
          onMouseEnter={ensureSessionsLoaded}
          onClick={() => { ensureSessionsLoaded(); setActiveTab("SESSIONS"); }}
          className="rounded-2xl border border-warning-border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md"
        >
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
            Immutable Audit Trail ({data.pagination.totalMatchedCount})
          </button>
          <button
            type="button"
            onMouseEnter={ensureSessionsLoaded}
            onClick={() => { ensureSessionsLoaded(); setActiveTab("SESSIONS"); }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${activeTab === "SESSIONS" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-card-subtle hover:text-foreground"}`}
          >
            Active Sessions ({data.sessions.length || data.kpis.activeSessionsCount})
          </button>
        </div>

        {activeTab === "AUDIT" && (
          <div className="flex flex-wrap items-center gap-2">
            {query.entityId && (
              <button
                type="button"
                onClick={() => runFilterQuery({ ...query, entityId: "", page: 1 })}
                className="rounded-full border border-primary bg-primary-subtle px-3 py-1.5 font-mono text-xs font-semibold text-primary"
              >
                Entity: {query.entityId.slice(0, 8)} ×
              </button>
            )}
            <button
              type="button"
              onClick={() => runFilterQuery({ ...query, highRiskOnly: !query.highRiskOnly, page: 1 })}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                query.highRiskOnly
                  ? "border-destructive-border bg-destructive-subtle text-destructive"
                  : "border-input bg-card text-foreground hover:bg-card-subtle"
              }`}
            >
              High-Risk Only
            </button>
            <select
              aria-label="Filter by module"
              value={query.module}
              onChange={(e) => runFilterQuery({ ...query, module: e.target.value, page: 1 })}
              className="rounded-full border border-input bg-card px-3 py-1.5 text-xs font-semibold text-foreground"
            >
              <option value="ALL">All Modules</option>
              {data.modules.map((m) => (
                <option key={m} value={m}>
                  {m.toUpperCase()}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by actor"
              value={query.actorId}
              onChange={(e) => runFilterQuery({ ...query, actorId: e.target.value, page: 1 })}
              className="rounded-full border border-input bg-card px-3 py-1.5 text-xs font-semibold text-foreground"
            >
              <option value="ALL">All Staff Actors</option>
              {data.actors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.fullName}
                </option>
              ))}
            </select>
            {data.permissions.canExportLogs && (
              <a
                href={csvDownloadUrl}
                download
                className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle"
              >
                Export CSV
              </a>
            )}
          </div>
        )}
      </div>

      {activeTab === "AUDIT" ? (
        <AuditLogsTable
          logs={data.logs}
          page={data.pagination.page}
          totalPages={data.pagination.totalPages}
          totalMatchedCount={data.pagination.totalMatchedCount}
          onSelectLog={handleSelectLog}
          onPageChange={(nextPage) => runFilterQuery({ ...query, page: nextPage })}
        />
      ) : (
        <ActiveSessionsTable
          sessions={filteredSessions}
          canRevokeAny={data.permissions.canRevokeAnySession}
          busy={busy}
          onRevokeSession={(sessionId) => handleRevoke({ sessionId })}
          onRevokeAllForUser={(revokeAllForUserId) => handleRevoke({ revokeAllForUserId })}
        />
      )}

      <AuditDiffDrawer
        entry={selectedLog}
        onClose={() => setSelectedLog(null)}
        onFilterEntity={(entityId) => {
          setActiveTab("AUDIT");
          runFilterQuery({ ...query, entityId, page: 1 });
        }}
      />
    </section>
  );
}
