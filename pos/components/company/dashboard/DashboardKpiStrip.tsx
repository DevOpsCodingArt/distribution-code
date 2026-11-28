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

interface KpiCardSpec {
  id: string;
  label: string;
  value: string;
  sub: string;
  href: string;
  toneClass?: string;
  borderClass?: string;
  deltaPct?: number | null;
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
      toneClass: "text-primary",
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
      toneClass:
        (kpis.bounceLockedCount ?? 0) > 0 || Number(kpis.overdueReceivablesRs ?? 0) > 0
          ? "text-warning"
          : "text-foreground",
      borderClass:
        (kpis.bounceLockedCount ?? 0) > 0 ? "border-warning-border" : undefined,
    },
    {
      id: "stock",
      label: permissions.canViewCost ? "Saleable Stock Value" : "Catalog Availability",
      value: permissions.canViewCost
        ? formatCompactRs(kpis.saleableStockValueRs)
        : `${kpis.activeSkusCount - kpis.outOfStockSkusCount} / ${kpis.activeSkusCount} SKUs`,
      sub: `${kpis.outOfStockSkusCount} out of stock · ${kpis.shortExpiryLotsCount} short-exp`,
      href: "/company/inventory",
      toneClass:
        kpis.expiredBlockedLotsCount > 0 || kpis.outOfStockSkusCount > 0
          ? "text-warning"
          : "text-foreground",
      borderClass:
        kpis.expiredBlockedLotsCount > 0 ? "border-destructive-border" : undefined,
    },
    {
      id: "pipeline",
      label: "Orders & Fleet GIT",
      value: `${kpis.openOrdersCount} Open / ${kpis.inTransitLoadSheetsCount} Vans`,
      sub: `${kpis.activeSoftLocksCount} active stock locks · ${kpis.fillRatePct}% fill`,
      href: "/company/sales?view=orders",
      toneClass: "text-info",
    },
    {
      id: "actions",
      label: "Pending Action Queue",
      value: `${actionCount} Items`,
      sub: `${kpis.pendingApprovalsCount} approvals · ${kpis.heldOrdersCount} holds · ${kpis.pendingFieldCashCount} EOD`,
      href: kpis.heldOrdersCount > 0 ? "/company/sales?view=orders" : "/company/rbac",
      toneClass: actionCount > 0 ? "text-destructive" : "text-success",
      borderClass: actionCount > 0 ? "border-destructive-border" : undefined,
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
    <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 xl:grid-cols-6">
      {cards.map((c) => (
        <Link
          key={c.id}
          href={c.href}
          className={`group rounded-2xl border bg-card p-2.5 sm:p-3.5 shadow-xs sm:shadow-sm transition-shadow hover:shadow-md ${
            c.borderClass ?? "border-border-subtle"
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="truncate text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {c.label}
            </span>
            {c.deltaPct !== undefined && c.deltaPct !== null ? (
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] sm:text-[10px] font-bold tabular-nums ${
                  c.deltaPct >= 0
                    ? "bg-success-subtle text-success"
                    : "bg-destructive-subtle text-destructive"
                }`}
              >
                {c.deltaPct >= 0 ? `+${c.deltaPct}%` : `${c.deltaPct}%`}
              </span>
            ) : null}
          </div>
          <p className={`mt-1 sm:mt-1.5 truncate font-mono text-sm sm:text-lg font-bold tabular-nums ${c.toneClass ?? "text-foreground"}`}>
            {c.value}
          </p>
          <p className="mt-0.5 sm:mt-1 truncate text-[10px] sm:text-[11px] text-muted-foreground group-hover:text-foreground">
            {c.sub}
          </p>
        </Link>
      ))}
    </div>
  );
}
