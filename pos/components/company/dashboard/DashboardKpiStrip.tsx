"use client";

import Link from "next/link";
import type { ReactElement } from "react";
import type {
  DashboardKpisDto,
  DashboardPermissionsDto,
  DashboardRange,
} from "@/lib/company/dashboard/dashboard-types";

function formatCompactRs(val: string | null): string {
  if (val === null) return "Restricted";
  const n = Number(val);
  if (!Number.isFinite(n)) return "Rs. 0";
  return `Rs. ${n.toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

type KpiAccent = "success" | "primary" | "warning" | "destructive" | "info";

interface KpiCardSpec {
  id: string;
  label: string;
  value: string;
  sub: string;
  href: string;
  accent: KpiAccent;
  toneClass?: string;
  deltaPct?: number | null;
}

const ACCENT_STYLES: Record<KpiAccent, { stripe: string; badge: string }> = {
  success: { stripe: "bg-success", badge: "bg-success-subtle text-success border-success-border" },
  primary: { stripe: "bg-primary", badge: "bg-primary-subtle text-primary border-primary/25" },
  warning: { stripe: "bg-warning", badge: "bg-warning-subtle text-warning border-warning-border" },
  destructive: {
    stripe: "bg-destructive",
    badge: "bg-destructive-subtle text-destructive border-destructive-border",
  },
  info: { stripe: "bg-info", badge: "bg-info-subtle text-info border-info-border" },
};

function KpiIcon({ id }: { id: string }): ReactElement {
  const cls = "h-3.5 w-3.5";
  if (id === "sales") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={cls} aria-hidden="true">
        <path d="M3 17l6-6 4 4 8-8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M17 7h4v4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === "cash") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={cls} aria-hidden="true">
        <rect x="2" y="6" width="20" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.5" />
      </svg>
    );
  }
  if (id === "khata") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={cls} aria-hidden="true">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" strokeLinecap="round" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
      </svg>
    );
  }
  if (id === "stock") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={cls} aria-hidden="true">
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      </svg>
    );
  }
  if (id === "pipeline") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={cls} aria-hidden="true">
        <rect x="1" y="5" width="15" height="11" rx="1.5" />
        <path d="M16 9h4l3 3v4h-7V9z" />
        <circle cx="6" cy="18" r="2" />
        <circle cx="19" cy="18" r="2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={cls} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4l2.5 2.5" strokeLinecap="round" />
    </svg>
  );
}

function RangeLabel(range: DashboardRange): string {
  if (range === "TODAY") return "Today";
  if (range === "30D") return "30 Days";
  if (range === "MTD") return "Month to Date";
  return "Last 7 Days";
}

function buildKpiCards(
  kpis: DashboardKpisDto,
  permissions: DashboardPermissionsDto,
  range: DashboardRange
): KpiCardSpec[] {
  const actionCount =
    kpis.pendingApprovalsCount + kpis.heldOrdersCount + kpis.pendingFieldCashCount;
  const hasKhataRisk =
    (kpis.bounceLockedCount ?? 0) > 0 || Number(kpis.overdueReceivablesRs ?? 0) > 0;
  const hasStockRisk = kpis.expiredBlockedLotsCount > 0 || kpis.outOfStockSkusCount > 0;

  return [
    {
      id: "sales",
      label: `Billed Sales (${RangeLabel(range)})`,
      value: formatCompactRs(kpis.periodSalesRs),
      sub:
        permissions.canViewCost && kpis.estimatedMarginPct !== null
          ? `${kpis.periodInvoiceCount} bills · ~${kpis.estimatedMarginPct}% GM`
          : `${kpis.periodInvoiceCount} invoices · Disc ${formatCompactRs(kpis.periodDiscountRs)}`,
      href: "/company/sales",
      accent: "success",
      toneClass: "text-foreground",
      deltaPct: kpis.salesDeltaPct,
    },
    {
      id: "cash",
      label: "Safe & Bank Liquid",
      value: permissions.canViewFinance
        ? formatCompactRs(
            String(Number(kpis.cashInSafeRs ?? 0) + Number(kpis.bankBalanceRs ?? 0))
          )
        : "Restricted",
      sub: permissions.canViewFinance
        ? `Safe ${formatCompactRs(kpis.cashInSafeRs)} · Bank ${formatCompactRs(kpis.bankBalanceRs)}`
        : "Requires finance.roznamcha",
      href: "/company/finance",
      accent: "success",
      toneClass: permissions.canViewFinance ? "text-success" : "text-muted-foreground",
    },
    {
      id: "khata",
      label: "Market Receivables",
      value: permissions.canViewKhata ? formatCompactRs(kpis.totalReceivablesRs) : "Restricted",
      sub: permissions.canViewKhata
        ? `Overdue ${formatCompactRs(kpis.overdueReceivablesRs)} · ${kpis.bounceLockedCount ?? 0} locked`
        : "Requires khata.manage_ledgers",
      href: "/company/khata",
      accent: hasKhataRisk ? "warning" : "primary",
      toneClass: hasKhataRisk ? "text-warning" : "text-foreground",
    },
    {
      id: "stock",
      label: permissions.canViewCost ? "Saleable Stock Value" : "Catalog Availability",
      value: permissions.canViewCost
        ? formatCompactRs(kpis.saleableStockValueRs)
        : `${kpis.activeSkusCount - kpis.outOfStockSkusCount} / ${kpis.activeSkusCount} SKUs`,
      sub: `${kpis.outOfStockSkusCount} out of stock · ${kpis.shortExpiryLotsCount} short-exp`,
      href: "/company/inventory",
      accent: kpis.expiredBlockedLotsCount > 0 ? "destructive" : hasStockRisk ? "warning" : "primary",
      toneClass: hasStockRisk ? "text-warning" : "text-foreground",
    },
    {
      id: "pipeline",
      label: "Orders & Fleet GIT",
      value: `${kpis.openOrdersCount} Open / ${kpis.inTransitLoadSheetsCount} Vans`,
      sub: `${kpis.activeSoftLocksCount} active stock locks · ${kpis.fillRatePct}% fill`,
      href: "/company/sales?view=orders",
      accent: "info",
      toneClass: "text-info",
    },
    {
      id: "actions",
      label: "Pending Action Queue",
      value: `${actionCount} Items`,
      sub: `${kpis.pendingApprovalsCount} approvals · ${kpis.heldOrdersCount} holds · ${kpis.pendingFieldCashCount} EOD`,
      href: kpis.heldOrdersCount > 0 ? "/company/sales?view=orders" : "/company/rbac",
      accent: actionCount > 0 ? "destructive" : "success",
      toneClass: actionCount > 0 ? "text-destructive" : "text-success",
    },
  ];
}

export function DashboardKpiStrip({
  kpis,
  permissions,
  range,
}: {
  kpis: DashboardKpisDto;
  permissions: DashboardPermissionsDto;
  range: DashboardRange;
}): ReactElement {
  const cards = buildKpiCards(kpis, permissions, range);

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3 xl:grid-cols-6">
      {cards.map((c) => {
        const style = ACCENT_STYLES[c.accent];
        return (
          <Link
            key={c.id}
            href={c.href}
            className="group relative overflow-hidden rounded-2xl nexa-card p-3 sm:p-4 transition-all hover:border-border-strong hover:shadow-elevated"
          >
            <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${style.stripe}`} />
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${style.badge}`}
              >
                <KpiIcon id={c.id} />
              </span>
              {c.deltaPct !== undefined && c.deltaPct !== null ? (
                <span
                  className={`shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    c.deltaPct >= 0
                      ? "border-success-border bg-success-subtle text-success"
                      : "border-destructive-border bg-destructive-subtle text-destructive"
                  }`}
                >
                  {c.deltaPct >= 0 ? `+${c.deltaPct}%` : `${c.deltaPct}%`}
                </span>
              ) : null}
            </div>
            <p className="mt-2.5 truncate text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {c.label}
            </p>
            <p
              className={`mt-1 truncate font-mono text-base sm:text-xl font-bold tracking-tight tabular-nums ${
                c.toneClass ?? "text-foreground"
              }`}
            >
              {c.value}
            </p>
            <p className="mt-1 truncate text-[10px] sm:text-[11px] text-ink-secondary group-hover:text-foreground">
              {c.sub}
            </p>
          </Link>
        );
      })}
    </div>
  );
}
