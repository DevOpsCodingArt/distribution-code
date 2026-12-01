"use client";

import { useState, type ReactElement } from "react";
import type {
  DashboardMixSliceDto,
  DashboardTrendPointDto,
} from "@/lib/company/dashboard/dashboard-types";

function fmtRs(val: string | number): string {
  return `Rs. ${Number(val).toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function fmtAxisTick(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
  return String(Math.round(val));
}

const SLICE_TONES = [
  "bg-primary",
  "bg-success",
  "bg-info",
  "bg-warning",
  "bg-tier-custom",
] as const;

function MixBarsPanel({
  title,
  items,
  emptyLabel,
}: {
  title: string;
  items: DashboardMixSliceDto[];
  emptyLabel: string;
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
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>
        <span className="font-mono text-[10px] font-semibold text-muted-foreground">
          Top {Math.min(5, items.length)}
        </span>
      </div>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-recessed">
        {items.slice(0, 5).map((item, idx) => (
          <div
            key={`seg-${item.key}`}
            className={`h-full ${SLICE_TONES[idx % SLICE_TONES.length]}`}
            style={{ width: `${Math.max(3, Math.min(100, item.sharePct))}%` }}
            title={`${item.label}: ${item.sharePct}%`}
          />
        ))}
      </div>
      <div className="space-y-2.5">
        {items.slice(0, 5).map((item, idx) => {
          const tone = SLICE_TONES[idx % SLICE_TONES.length];
          return (
            <div key={item.key} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-foreground">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${tone}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-ink-secondary">
                  {fmtRs(item.amountRs)} · {item.sharePct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-recessed">
                <div
                  className={`h-full rounded-full ${tone}`}
                  style={{ width: `${Math.max(4, Math.min(100, item.sharePct))}%` }}
                />
              </div>
            </div>
          );
        })}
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
  const activeIdx =
    hoverIdx !== null && trend[hoverIdx] ? hoverIdx : trend.length > 0 ? trend.length - 1 : -1;
  const activePoint = activeIdx >= 0 ? trend[activeIdx] : null;

  let maxVal = 1;
  for (const pt of trend) {
    const s = Number(pt.salesRs);
    const c = canViewFinance ? Number(pt.collectedRs) : 0;
    if (s > maxVal) maxVal = s;
    if (c > maxVal) maxVal = c;
  }

  const width = 660;
  const height = 205;
  const padL = 44;
  const padT = 12;
  const padB = 24;
  const plotW = width - padL - 8;
  const plotH = height - padT - padB;
  const slotW = trend.length > 0 ? plotW / trend.length : plotW;
  const barW = Math.max(7, Math.min(22, slotW * 0.34));
  const ticks = [0, 0.33, 0.66, 1];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="rounded-2xl nexa-card overflow-hidden xl:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-header px-4 py-3">
          <div>
            <h2 className="text-sm font-bold text-foreground">Sales vs Collections Velocity</h2>
            <p className="text-xs text-muted-foreground">
              Daily invoiced billing vs verified &amp; field collections
            </p>
          </div>
          {activePoint ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-3 py-1.5 text-xs shadow-card">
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

        <div className="p-4">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label="Daily sales and collections bar chart"
            className="h-48 sm:h-52 w-full"
          >
            <defs>
              <linearGradient id="nexaSalesBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity="1" />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.65" />
              </linearGradient>
              <linearGradient id="nexaCollectBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--success)" stopOpacity="1" />
                <stop offset="100%" stopColor="var(--success)" stopOpacity="0.65" />
              </linearGradient>
            </defs>

            {ticks.map((ratio) => {
              const y = padT + plotH * (1 - ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={width - 8}
                    y2={y}
                    className={ratio === 0 ? "stroke-border-strong" : "stroke-border"}
                    strokeDasharray={ratio === 0 ? undefined : "3 4"}
                    strokeWidth={1}
                  />
                  <text
                    x={padL - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-muted-foreground text-[9px] font-mono"
                  >
                    {fmtAxisTick(maxVal * ratio)}
                  </text>
                </g>
              );
            })}

            {trend.map((pt, idx) => {
              const xStart = padL + idx * slotW;
              const xCenter = xStart + slotW / 2;
              const sH = Math.max(3, (Number(pt.salesRs) / maxVal) * plotH);
              const cH = canViewFinance ? Math.max(3, (Number(pt.collectedRs) / maxVal) * plotH) : 0;
              const isFocused = idx === activeIdx;
              const showLabel =
                trend.length <= 10 || idx === 0 || idx === trend.length - 1 || idx % 4 === 0;
              return (
                <g
                  key={pt.dayIso}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  onClick={() => setHoverIdx(idx)}
                  className="cursor-pointer"
                >
                  <rect
                    x={xStart + 2}
                    y={padT}
                    width={Math.max(4, slotW - 4)}
                    height={plotH}
                    rx={6}
                    className={isFocused ? "fill-primary/8" : "fill-transparent"}
                  />
                  <rect
                    x={canViewFinance ? xCenter - barW - 1.5 : xCenter - barW / 2}
                    y={padT + plotH - sH}
                    width={barW}
                    height={sH}
                    rx={4}
                    fill="url(#nexaSalesBarGrad)"
                  />
                  {canViewFinance ? (
                    <rect
                      x={xCenter + 1.5}
                      y={padT + plotH - cH}
                      width={barW}
                      height={cH}
                      rx={4}
                      fill="url(#nexaCollectBarGrad)"
                    />
                  ) : null}
                  {showLabel ? (
                    <text
                      x={xCenter}
                      y={height - 6}
                      textAnchor="middle"
                      className={`text-[9px] font-mono ${isFocused ? "fill-foreground font-bold" : "fill-muted-foreground"}`}
                    >
                      {pt.label}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-[11px] text-ink-secondary">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
                Invoiced Sales
              </span>
              {canViewFinance ? (
                <span className="inline-flex items-center gap-1.5 font-medium">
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
      </div>

      <div className="rounded-2xl nexa-card p-4 space-y-5 xl:col-span-4">
        <MixBarsPanel
          title="Channel Mix"
          items={channels}
          emptyLabel="No orders booked in this period."
        />
        <div className="border-t border-border pt-4">
          <MixBarsPanel
            title="Buyer Tier Split"
            items={buyerTiers}
            emptyLabel="No tier volume recorded yet."
          />
        </div>
      </div>
    </div>
  );
}
