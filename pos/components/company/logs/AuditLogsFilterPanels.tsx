"use client";

import type { ReactElement } from "react";
import { MobileKpiGrid, type MobileKpiItem } from "@/components/ui/MobileKpiGrid";
import type { AuditLogsWorkspacePayload } from "@/lib/company/admin/admin-types";

export type RangeFilter = "TODAY" | "7D" | "30D" | "ALL";

export interface FilterQuery {
  range: RangeFilter;
  module: string;
  actorId: string;
  entityId: string;
  highRiskOnly: boolean;
  q: string;
  page: number;
}

const RANGE_LABELS: Record<RangeFilter, string> = {
  TODAY: "Today",
  "7D": "7d",
  "30D": "30d",
  ALL: "All",
};

export function DesktopAuditFilters({
  query,
  modules,
  actors,
  onChange,
}: {
  query: FilterQuery;
  modules: string[];
  actors: AuditLogsWorkspacePayload["actors"];
  onChange: (next: FilterQuery) => void;
}): ReactElement {
  return (
    <>
      <div className="flex items-center gap-1 rounded-full border border-border-subtle bg-card p-1 text-xs font-semibold">
        {(["TODAY", "7D", "30D", "ALL"] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => onChange({ ...query, range: r, page: 1 })}
            className={`rounded-full px-2.5 py-1 transition-colors ${query.range === r ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:text-foreground"}`}
          >
            {RANGE_LABELS[r]}
          </button>
        ))}
      </div>
      {query.entityId ? (
        <button
          type="button"
          onClick={() => onChange({ ...query, entityId: "", page: 1 })}
          className="rounded-full border border-primary bg-primary-subtle px-3 py-1.5 font-mono text-xs font-semibold text-primary"
        >
          Entity: {query.entityId.slice(0, 8)} ×
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => onChange({ ...query, highRiskOnly: !query.highRiskOnly, page: 1 })}
        className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${query.highRiskOnly ? "border-destructive-border bg-destructive-subtle text-destructive" : "border-input bg-card text-foreground hover:bg-card-subtle"}`}
      >
        High-Risk Only
      </button>
      <select
        aria-label="Filter by module"
        value={query.module}
        onChange={(e) => onChange({ ...query, module: e.target.value, page: 1 })}
        className="rounded-full border border-input bg-card px-3 py-1.5 text-xs font-semibold text-foreground"
      >
        <option value="ALL">All Modules</option>
        {modules.map((m) => (
          <option key={m} value={m}>
            {m.toUpperCase()}
          </option>
        ))}
      </select>
      <select
        aria-label="Filter by actor"
        value={query.actorId}
        onChange={(e) => onChange({ ...query, actorId: e.target.value, page: 1 })}
        className="rounded-full border border-input bg-card px-3 py-1.5 text-xs font-semibold text-foreground"
      >
        <option value="ALL">All Staff Actors</option>
        {actors.map((a) => (
          <option key={a.id} value={a.id}>
            {a.fullName}
          </option>
        ))}
      </select>
    </>
  );
}

export function MobileAuditFilters({
  query,
  modules,
  actors,
  onChange,
}: {
  query: FilterQuery;
  modules: string[];
  actors: AuditLogsWorkspacePayload["actors"];
  onChange: (next: FilterQuery) => void;
}): ReactElement {
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 text-xs font-semibold text-foreground">Date Range</p>
        <div className="grid grid-cols-4 gap-1.5">
          {(["TODAY", "7D", "30D", "ALL"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onChange({ ...query, range: r, page: 1 })}
              className={`min-h-11 rounded-xl border text-xs font-semibold ${query.range === r ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"}`}
            >
              {RANGE_LABELS[r]}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="mob-log-mod" className="mb-1.5 block text-xs font-semibold text-foreground">
          Module
        </label>
        <select
          id="mob-log-mod"
          value={query.module}
          onChange={(e) => onChange({ ...query, module: e.target.value, page: 1 })}
          className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-base"
        >
          <option value="ALL">All Modules</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {m.toUpperCase()}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="mob-log-act" className="mb-1.5 block text-xs font-semibold text-foreground">
          Staff Actor
        </label>
        <select
          id="mob-log-act"
          value={query.actorId}
          onChange={(e) => onChange({ ...query, actorId: e.target.value, page: 1 })}
          className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-base"
        >
          <option value="ALL">All Staff Actors</option>
          {actors.map((a) => (
            <option key={a.id} value={a.id}>
              {a.fullName}
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        onClick={() => onChange({ ...query, highRiskOnly: !query.highRiskOnly, page: 1 })}
        className={`min-h-11 w-full rounded-xl border px-4 text-xs font-semibold ${query.highRiskOnly ? "border-destructive bg-destructive text-destructive-foreground" : "border-destructive-border bg-destructive-subtle text-destructive"}`}
      >
        {query.highRiskOnly ? "High-Risk Filter Active" : "Show High-Risk Events Only"}
      </button>
    </div>
  );
}

export function AuditKpiPanels({
  data,
  highRiskOnly,
  onToggleHighRisk,
  onOpenSessions,
  onHoverSessions,
}: {
  data: AuditLogsWorkspacePayload;
  highRiskOnly: boolean;
  onToggleHighRisk: () => void;
  onOpenSessions: () => void;
  onHoverSessions: () => void;
}): ReactElement {
  const mobileKpis: MobileKpiItem[] = [
    {
      id: "ev",
      label: "Matched Events",
      value: String(data.pagination.totalMatchedCount),
      sub: `${data.kpis.sensitiveEventsCount} sensitive`,
    },
    {
      id: "hr",
      label: "High-Risk",
      value: String(data.kpis.highRiskCount),
      sub: highRiskOnly ? "Filtered ON" : "Tap to filter",
      valueClass: "text-destructive",
      borderClass: highRiskOnly ? "border-destructive" : "border-destructive-border",
      onClick: onToggleHighRisk,
    },
    {
      id: "ses",
      label: "Active Sessions",
      value: String(data.kpis.activeSessionsCount),
      sub: "Tap to manage",
      valueClass: "text-warning",
      borderClass: "border-warning-border",
      onClick: onOpenSessions,
    },
    {
      id: "pg",
      label: "Page",
      value: `${data.pagination.page} / ${data.pagination.totalPages}`,
      sub: "Server indexed",
    },
  ];

  return (
    <>
      <MobileKpiGrid items={mobileKpis} />
      <div className="hidden md:grid md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Matched Events
          </p>
          <p className="mt-1.5 font-mono text-xl font-bold text-foreground">
            {data.pagination.totalMatchedCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Page {data.pagination.page} of {data.pagination.totalPages} · {data.kpis.sensitiveEventsCount} sensitive
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleHighRisk}
          className={`rounded-2xl border p-4 text-left shadow-sm transition-shadow hover:shadow-md ${highRiskOnly ? "border-destructive-border bg-destructive-subtle" : "border-border-subtle bg-card"}`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-destructive">
            High-Risk Events
          </p>
          <p className="mt-1.5 font-mono text-xl font-bold text-foreground">
            {data.kpis.highRiskCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {highRiskOnly
              ? "Showing high-risk only (click to reset)"
              : "RBAC, PIN overrides, revokes, failed logins"}
          </p>
        </button>
        <button
          type="button"
          onMouseEnter={onHoverSessions}
          onClick={onOpenSessions}
          className="rounded-2xl border border-warning-border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-warning">
            Active Login Sessions
          </p>
          <p className="mt-1.5 font-mono text-xl font-bold text-foreground">
            {data.kpis.activeSessionsCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Click to inspect or revoke devices</p>
        </button>
      </div>
    </>
  );
}
