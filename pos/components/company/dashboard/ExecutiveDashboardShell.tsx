"use client";

import Link from "next/link";
import { useState, type ReactElement } from "react";
import { fetchApiWithAbort } from "@/lib/client/abort-registry";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import type {
  DashboardRange,
  ExecutiveDashboardPayload,
} from "@/lib/company/dashboard/dashboard-types";
import { DashboardChartsRow } from "./DashboardChartsRow";
import { DashboardKpiStrip } from "./DashboardKpiStrip";
import { DashboardRiskPanels } from "./DashboardRiskPanels";

const RANGES: Array<{ id: DashboardRange; label: string }> = [
  { id: "TODAY", label: "Today" },
  { id: "7D", label: "7 Days" },
  { id: "30D", label: "30 Days" },
  { id: "MTD", label: "This Month" },
];

export function ExecutiveDashboardShell({
  initialData,
}: {
  initialData: ExecutiveDashboardPayload;
}): ReactElement {
  const { data, setData, isFetching } = useWorkspaceQuery({
    apiUrl: ROUTE_API_PREFETCH_MAP["/company"],
    initialData,
  });
  const [selectedRange, setSelectedRange] = useState<DashboardRange>(initialData.range);
  const [loadingRange, setLoadingRange] = useState(false);

  function switchRange(nextRange: DashboardRange): void {
    setSelectedRange(nextRange);
    setLoadingRange(true);
    void fetchApiWithAbort<ExecutiveDashboardPayload>(
      `/api/company/dashboard?range=${nextRange}`,
      { scope: "dashboard-range" }
    )
      .then((next) => {
        setData(next);
      })
      .catch(() => {})
      .finally(() => {
        setLoadingRange(false);
      });
  }

  return (
    <section className="space-y-3.5 sm:space-y-4">
      <div className="flex flex-col gap-2.5 rounded-2xl border border-border-subtle bg-card p-3 sm:p-4 shadow-xs sm:shadow-sm xl:flex-row xl:items-center xl:justify-between">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">Executive Command Center</h1>
            <kbd className="hidden md:inline-block rounded-md border border-kbd-border bg-kbd-bg px-1.5 py-0.5 font-mono text-[11px] font-semibold text-kbd-foreground">
              F1
            </kbd>
          </div>
          <p className="text-xs text-muted-foreground">
            Window: <span className="font-mono text-foreground">{data.rangeStartIso}</span> to{" "}
            <span className="font-mono text-foreground">{data.todayIso}</span>
            {loadingRange || isFetching ? " · Updating..." : ""}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-border-subtle bg-card-subtle/60 p-1 no-scrollbar">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => switchRange(r.id)}
                className={`min-h-10 md:min-h-0 flex-1 sm:flex-none rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  selectedRange === r.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap no-scrollbar">
            <Link
              href="/company/sales"
              className="inline-flex min-h-11 md:min-h-0 shrink-0 items-center rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
            >
              + POS Desk
            </Link>
            <Link
              href="/company/inventory"
              className="inline-flex min-h-11 md:min-h-0 shrink-0 items-center rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-subtle"
            >
              Inventory
            </Link>
            <Link
              href="/company/khata"
              className="inline-flex min-h-11 md:min-h-0 shrink-0 items-center rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-subtle"
            >
              Khata
            </Link>
            <Link
              href="/company/finance"
              className="inline-flex min-h-11 md:min-h-0 shrink-0 items-center rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-subtle"
            >
              Finance
            </Link>
          </div>
        </div>
      </div>

      <DashboardKpiStrip kpis={data.kpis} permissions={data.permissions} range={selectedRange} />

      <DashboardChartsRow
        trend={data.trend}
        channels={data.channels}
        buyerTiers={data.buyerTiers}
        fillRatePct={data.kpis.fillRatePct}
        canViewFinance={data.permissions.canViewFinance}
      />

      <DashboardRiskPanels data={data} />
    </section>
  );
}
