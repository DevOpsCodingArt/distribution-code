"use client";

import { useState, type ReactElement } from "react";
import type {
  DashboardMixSliceDto,
  DashboardTrendPointDto,
} from "@/lib/company/dashboard/dashboard-types";

function fmtRs(val: string): string {
  return `Rs. ${Number(val).toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function MixBarsPanel({
  title,
  items,
  emptyLabel,
  barToneClass,
}: {
  title: string;
  items: DashboardMixSliceDto[];
  emptyLabel: string;
  barToneClass: string;
}): ReactElement {
  if (items.length === 0) {
    return (
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>
        <p className="mt-2 text-xs text-muted-foreground">{emptyLabel}</p>
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>
      <div className="space-y-2">
        {items.slice(0, 5).map((item) => (
          <div key={item.key} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate font-medium text-foreground">{item.label}</span>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {fmtRs(item.amountRs)} · {item.sharePct}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full ${barToneClass}`}
                style={{ width: `${Math.max(4, Math.min(100, item.sharePct))}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardChartsRow({
  trend,
  channels,
  buyerTiers,
  fillRatePct,
  canViewFinance,
}: {
  trend: DashboardTrendPointDto[];
  channels: DashboardMixSliceDto[];
  buyerTiers: DashboardMixSliceDto[];
  fillRatePct: number;
  canViewFinance: boolean;
}): ReactElement {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const activePoint =
    hoverIdx !== null && trend[hoverIdx]
      ? trend[hoverIdx]
      : trend[trend.length - 1] ?? null;

  let maxVal = 1;
  for (const pt of trend) {
    const s = Number(pt.salesRs);
    const c = canViewFinance ? Number(pt.collectedRs) : 0;
    if (s > maxVal) maxVal = s;
    if (c > maxVal) maxVal = c;
  }

  const width = 640;
  const height = 185;
  const padB = 22;
  const plotH = height - padB - 10;
  const slotW = trend.length > 0 ? width / trend.length : width;
  const barW = Math.max(6, Math.min(20, slotW * 0.32));

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm xl:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <h2 className="text-sm font-bold text-foreground">Sales vs Collections Velocity</h2>
            <p className="text-xs text-muted-foreground">
              Daily invoiced billing vs verified &amp; field collections
            </p>
          </div>
          {activePoint ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border-subtle bg-card-subtle/60 px-3 py-1.5 text-xs">
              <span className="font-semibold text-foreground">{activePoint.label}</span>
              <span className="font-mono font-bold tabular-nums text-primary">
                Billed {fmtRs(activePoint.salesRs)}
              </span>
              {canViewFinance ? (
                <span className="font-mono font-bold tabular-nums text-success">
                  Collected {fmtRs(activePoint.collectedRs)}
                </span>
              ) : null}
              <span className="font-mono text-muted-foreground tabular-nums">
                ({activePoint.invoicesCount} bills)
              </span>
            </div>
          ) : null}
        </div>

        <div className="w-full">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label="Daily sales and collections bar chart"
            className="h-44 sm:h-48 w-full"
          >
            <line x1={0} y1={plotH + 8} x2={width} y2={plotH + 8} className="stroke-border" strokeWidth={1} />
            <line x1={0} y1={plotH * 0.5 + 8} x2={width} y2={plotH * 0.5 + 8} className="stroke-border-subtle" strokeDasharray="3 3" strokeWidth={1} />
            {trend.map((pt, idx) => {
              const xCenter = idx * slotW + slotW / 2;
              const sH = Math.max(2, (Number(pt.salesRs) / maxVal) * plotH);
              const cH = canViewFinance ? Math.max(2, (Number(pt.collectedRs) / maxVal) * plotH) : 0;
              const showLabel = trend.length <= 10 || idx === 0 || idx === trend.length - 1 || idx % 4 === 0;
              return (
                <g
                  key={pt.dayIso}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  onClick={() => setHoverIdx(idx)}
                  className="cursor-pointer"
                >
                  <rect x={idx * slotW} y={0} width={slotW} height={height} fill="transparent" />
                  <rect
                    x={canViewFinance ? xCenter - barW - 1.5 : xCenter - barW / 2}
                    y={plotH + 8 - sH}
                    width={barW}
                    height={sH}
                    rx={3}
                    className="fill-primary opacity-90 hover:opacity-100"
                  />
                  {canViewFinance ? (
                    <rect
                      x={xCenter + 1.5}
                      y={plotH + 8 - cH}
                      width={barW}
                      height={cH}
                      rx={3}
                      className="fill-success opacity-85 hover:opacity-100"
                    />
                  ) : null}
                  {showLabel ? (
                    <text
                      x={xCenter}
                      y={height - 3}
                      textAnchor="middle"
                      className="fill-muted-foreground text-[9px] font-mono"
                    >
                      {pt.label}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
              Invoiced Sales
            </span>
            {canViewFinance ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-success" />
                Collections Received
              </span>
            ) : null}
          </div>
          <span className="font-mono tabular-nums">
            Order Fill Rate: <strong className="text-foreground">{fillRatePct}%</strong>
          </span>
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm xl:col-span-4">
        <MixBarsPanel
          title="Channel Mix"
          items={channels}
          emptyLabel="No orders booked in this period."
          barToneClass="bg-primary"
        />
        <div className="border-t border-border-subtle pt-3">
          <MixBarsPanel
            title="Buyer Tier Split"
            items={buyerTiers}
            emptyLabel="No tier volume recorded yet."
            barToneClass="bg-info"
          />
        </div>
      </div>
    </div>
  );
}
