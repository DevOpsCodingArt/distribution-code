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
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm xl:flex-row xl:items-center xl:justify-between">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="typo-h1 text-foreground">Executive Command Center</h1>
            <kbd className="rounded-md border border-kbd-border bg-kbd-bg px-1.5 py-0.5 font-mono text-[11px] font-semibold text-kbd-foreground">
              F1
            </kbd>
          </div>
          <p className="text-xs text-muted-foreground">
            Window: <span className="font-mono text-foreground">{data.rangeStartIso}</span> to{" "}
            <span className="font-mono text-foreground">{data.todayIso}</span>
            {loadingRange || isFetching ? " · Updating..." : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-border-subtle bg-card-subtle/60 p-1">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => switchRange(r.id)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  selectedRange === r.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <Link
            href="/company/sales"
            className="rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover"
          >
            + POS Desk (F2)
          </Link>
          <Link
            href="/company/inventory"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-card-subtle"
          >
            Inventory
          </Link>
          <Link
            href="/company/khata"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-card-subtle"
          >
            Khata
          </Link>
          <Link
            href="/company/finance"
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-card-subtle"
          >
            Finance
          </Link>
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
