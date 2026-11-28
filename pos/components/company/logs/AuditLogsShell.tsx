"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import { MobileFilterBar } from "@/components/ui/MobileFilterSheet";
import { ScrollableTabStrip } from "@/components/ui/ScrollableTabStrip";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import type { AuditLogRowDto, AuditLogsWorkspacePayload } from "@/lib/company/admin/admin-types";
import { adminApi, runAdminAction } from "../admin/admin-format";
import { ActiveSessionsTable } from "./ActiveSessionsTable";
import { AuditDiffDrawer } from "./AuditDiffDrawer";
import {
  AuditKpiPanels,
  DesktopAuditFilters,
  type FilterQuery,
  MobileAuditFilters,
} from "./AuditLogsFilterPanels";
import { AuditLogsTable } from "./AuditLogsTable";

type LogTab = "AUDIT" | "SESSIONS";

function buildLogsUrl(f: FilterQuery, format?: "csv"): string {
  const sp = new URLSearchParams();
  if (f.range !== "ALL") sp.set("range", f.range);
  if (f.module !== "ALL") sp.set("module", f.module);
  if (f.actorId !== "ALL") sp.set("actorId", f.actorId);
  if (f.entityId.trim()) sp.set("entityId", f.entityId.trim());
  if (f.highRiskOnly) sp.set("risk", "HIGH");
  if (f.q.trim()) sp.set("q", f.q.trim());
  if (format === "csv") sp.set("format", "csv");
  else if (f.page > 1) sp.set("page", String(f.page));
  const qs = sp.toString();
  return qs ? `/api/company/logs?${qs}` : "/api/company/logs";
}

function countActiveLogFilters(q: FilterQuery): number {
  return (
    (q.range !== "ALL" ? 1 : 0) +
    (q.module !== "ALL" ? 1 : 0) +
    (q.actorId !== "ALL" ? 1 : 0) +
    (q.highRiskOnly ? 1 : 0)
  );
}

async function loadLogsPayload(
  url: string,
  signal: AbortSignal
): Promise<AuditLogsWorkspacePayload | null> {
  const res = await fetch(url, { signal, cache: "no-store" });
  if (!res.ok) return null;
  const json = (await res.json()) as { success?: boolean; data?: AuditLogsWorkspacePayload };
  return json.success && json.data ? json.data : null;
}

export function AuditLogsShell({
  initialData,
  initialEntityId = "",
  initialTab = "AUDIT",
}: {
  initialData: AuditLogsWorkspacePayload;
  initialEntityId?: string;
  initialTab?: LogTab;
}): ReactElement {
  const apiUrl = initialEntityId
    ? `/api/company/logs?entityId=${encodeURIComponent(initialEntityId)}`
    : initialTab === "SESSIONS"
      ? "/api/company/logs?tab=SESSIONS"
      : ROUTE_API_PREFETCH_MAP["/company/logs"];
  const { data, setData } = useWorkspaceQuery({ apiUrl, initialData });
  const [activeTab, setActiveTab] = useState<LogTab>(initialTab);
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
  const sessionsLoadedRef = useRef<boolean>(
    initialTab === "SESSIONS" || initialData.sessions.length > 0
  );

  function ensureSessionsLoaded(): void {
    if (sessionsLoadedRef.current) return;
    sessionsLoadedRef.current = true;
    void adminApi<AuditLogsWorkspacePayload>("/api/company/logs?tab=SESSIONS")
      .then((s) => setData((prev) => ({ ...prev, kpis: s.kpis, sessions: s.sessions })))
      .catch(() => {
        sessionsLoadedRef.current = false;
      });
  }

  function handleSelectLog(row: AuditLogRowDto): void {
    setSelectedLog(row);
    if (row.oldValues !== null || row.newValues !== null) return;
    void adminApi<{
      oldValues: Record<string, unknown> | null;
      newValues: Record<string, unknown> | null;
    }>(`/api/company/logs?diffLogId=${encodeURIComponent(row.id)}`)
      .then((diff) => setSelectedLog((cur) => (cur?.id === row.id ? { ...cur, ...diff } : cur)))
      .catch(() => {});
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

  function handleRevoke(payload: { sessionId?: string; revokeAllForUserId?: string }): void {
    void runAdminAction(setBusy, async () => {
      const res = await adminApi<{ revokedCount: number }>("/api/company/logs", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setData(await adminApi<AuditLogsWorkspacePayload>(buildLogsUrl(query)));
      return `Revoked ${res.revokedCount} session(s) and cleared cache.`;
    });
  }

  const qLower = query.q.trim().toLowerCase();
  const filteredSessions = qLower
    ? data.sessions.filter(
        (s) =>
          s.userName.toLowerCase().includes(qLower) ||
          s.userPhone.toLowerCase().includes(qLower) ||
          (s.ipAddress?.toLowerCase().includes(qLower) ?? false)
      )
    : data.sessions;
  const isAudit = activeTab === "AUDIT";

  return (
    <section className="space-y-3.5 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
            Audit Trail &amp; Sessions
          </h1>
          <p className="text-xs text-muted-foreground">
            Tamper-evident activity log with risk tagging, diffs, and live session control.
          </p>
        </div>
        {data.permissions.canExportLogs ? (
          <a
            href={buildLogsUrl(query, "csv")}
            download
            className="min-h-11 md:min-h-9 inline-flex items-center rounded-xl md:rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-card-subtle"
          >
            Export CSV
          </a>
        ) : null}
      </div>

      <AuditKpiPanels
        data={data}
        highRiskOnly={query.highRiskOnly}
        onToggleHighRisk={() => {
          setActiveTab("AUDIT");
          runFilterQuery({ ...query, highRiskOnly: !query.highRiskOnly, page: 1 });
        }}
        onHoverSessions={ensureSessionsLoaded}
        onOpenSessions={() => {
          ensureSessionsLoaded();
          setActiveTab("SESSIONS");
        }}
      />

      <ScrollableTabStrip
        tabs={[
          { id: "AUDIT", label: "Audit Trail", count: data.pagination.totalMatchedCount },
          {
            id: "SESSIONS",
            label: "Active Sessions",
            count: data.sessions.length || data.kpis.activeSessionsCount,
          },
        ]}
        activeId={activeTab}
        onHover={(t) => {
          if (t === "SESSIONS") ensureSessionsLoaded();
        }}
        onSelect={(t) => {
          if (t === "SESSIONS") ensureSessionsLoaded();
          setActiveTab(t);
        }}
        ariaLabel="Audit and session tabs"
      />

      <MobileFilterBar
        searchValue={query.q}
        onSearchChange={(val) => runFilterQuery({ ...query, q: val, page: 1 }, 250)}
        searchInputRef={searchRef}
        searchPlaceholder="Search action, table, entity ID, IP, or actor..."
        activeFilterCount={isAudit ? countActiveLogFilters(query) : 0}
        onResetFilters={() =>
          runFilterQuery({
            ...query,
            range: "ALL",
            module: "ALL",
            actorId: "ALL",
            entityId: "",
            highRiskOnly: false,
            page: 1,
          })
        }
        filterTitle="Filter Audit Trail"
        desktopFilters={
          isAudit ? (
            <DesktopAuditFilters
              query={query}
              modules={data.modules}
              actors={data.actors}
              onChange={runFilterQuery}
            />
          ) : null
        }
        mobileFilters={
          isAudit ? (
            <MobileAuditFilters
              query={query}
              modules={data.modules}
              actors={data.actors}
              onChange={runFilterQuery}
            />
          ) : undefined
        }
      />

      {isAudit ? (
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
