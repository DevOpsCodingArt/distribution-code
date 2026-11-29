"use client";

import Link from "next/link";
import type { ReactElement } from "react";
import type { ExecutiveDashboardPayload } from "@/lib/company/dashboard/dashboard-types";

function fmtRs(val: string | null): string {
  if (val === null) return "Restricted";
  return `Rs. ${Number(val).toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function PanelHeader({
  title,
  sub,
  href,
  linkLabel,
}: {
  title: string;
  sub: string;
  href: string;
  linkLabel: string;
}): ReactElement {
  return (
    <div className="flex items-start justify-between gap-2 border-b border-border-subtle pb-2.5">
      <div>
        <h2 className="text-sm font-bold text-foreground">{title}</h2>
        <p className="text-[11px] text-muted-foreground">{sub}</p>
      </div>
      <Link href={href} className="shrink-0 text-xs font-semibold text-primary hover:underline">
        {linkLabel} →
      </Link>
    </div>
  );
}

function CreditAndApprovalsRow({ data }: { data: ExecutiveDashboardPayload }): ReactElement {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm xl:col-span-6">
        <PanelHeader
          title="Credit Risk & Overdue Watchlist"
          sub={
            data.permissions.canViewKhata
              ? `7-Day PDC Vault: ${data.pdcMaturing7dCount} cheques (${fmtRs(data.pdcMaturing7dRs)})`
              : "Requires khata.manage_ledgers permission"
          }
          href="/company/khata"
          linkLabel="Open Khata"
        />
        {!data.permissions.canViewKhata ? (
          <p className="py-6 text-center text-xs text-muted-foreground">Receivable watchlist hidden by role policy.</p>
        ) : data.overdueParties.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">No active credit exposure.</p>
        ) : (
          <div className="mt-2.5 divide-y divide-border-subtle">
            {data.overdueParties.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-foreground">{c.shopOrBuyerName}</span>
                    {c.hasChequeBounceLock ? (
                      <span className="rounded bg-destructive-subtle px-1.5 py-0.5 text-[10px] font-bold text-destructive">LOCKED</span>
                    ) : null}
                    {c.overdueBillsCount > 0 ? (
                      <span className="rounded bg-warning-subtle px-1.5 py-0.5 font-mono text-[10px] font-bold text-warning">
                        {c.overdueBillsCount} overdue
                      </span>
                    ) : null}
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {c.customerCode} · {c.utilizationPct}% of {fmtRs(c.creditLimitRs)}
                  </p>
                </div>
                <span className="shrink-0 font-mono font-bold tabular-nums text-foreground">
                  {fmtRs(c.outstandingRs)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm xl:col-span-6">
        <PanelHeader
          title="Approvals & Field Cash Accountability"
          sub={
            data.permissions.canViewFinance
              ? `Unhanded Field Cash: ${data.kpis.pendingFieldCashCount} receipts (${fmtRs(data.kpis.pendingFieldCashRs)})`
              : "Maker-Checker & Credit-Hold Queue"
          }
          href={data.kpis.heldOrdersCount > 0 ? "/company/sales?view=orders" : "/company/rbac"}
          linkLabel="Review Queue"
        />
        {!data.permissions.canApprove ? (
          <p className="py-6 text-center text-xs text-muted-foreground">Approval queue hidden (requires rbac.approve_requests).</p>
        ) : data.pendingApprovals.length === 0 ? (
          <p className="py-6 text-center text-xs text-success font-medium">All approvals &amp; credit holds cleared.</p>
        ) : (
          <div className="mt-2.5 divide-y divide-border-subtle">
            {data.pendingApprovals.map((ap) => (
              <div key={`${ap.kind}-${ap.id}`} className="flex items-center justify-between gap-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        ap.kind === "CREDIT_HOLD"
                          ? "bg-warning-subtle text-warning"
                          : "bg-info-subtle text-info"
                      }`}
                    >
                      {ap.kind === "CREDIT_HOLD" ? "HOLD" : "APPROVAL"}
                    </span>
                    <span className="truncate font-semibold text-foreground">{ap.title}</span>
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">{ap.subtitle}</p>
                </div>
                {ap.amountRs ? (
                  <span className="shrink-0 font-mono font-bold tabular-nums text-foreground">
                    {fmtRs(ap.amountRs)}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StockAndCommercialRow({ data }: { data: ExecutiveDashboardPayload }): ReactElement {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm xl:col-span-6">
        <PanelHeader
          title="FEFO Near-Expiry & Stockout Radar"
          sub={`${data.kpis.shortExpiryLotsCount} short-expiry (<90d) · ${data.kpis.expiredBlockedLotsCount} expired blocked`}
          href="/company/inventory"
          linkLabel="Inventory"
        />
        <div className="mt-2.5 space-y-3">
          {data.expiryRadar.length === 0 ? (
            <p className="py-2 text-xs text-muted-foreground">No batches expiring within 90 days.</p>
          ) : (
            <div className="divide-y divide-border-subtle">
              {data.expiryRadar.map((b) => (
                <div key={`${b.batchId}-${b.productId}`} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{b.productName}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      Lot {b.batchLotNumber} · Exp {b.expiryDate} · {Number(b.availableBaseQty)} {b.baseUom}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        b.daysLeft < 0 ? "bg-destructive-subtle text-destructive" : "bg-warning-subtle text-warning"
                      }`}
                    >
                      {b.daysLeft < 0 ? "EXPIRED" : `${b.daysLeft}d left`}
                    </span>
                    {b.atRiskValueRs ? (
                      <p className="mt-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">{fmtRs(b.atRiskValueRs)}</p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}

          {data.outOfStockSkus.length > 0 ? (
            <div className="rounded-xl border border-border-subtle bg-card-subtle/60 p-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-destructive">
                Out of Saleable Stock ({data.kpis.outOfStockSkusCount})
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {data.outOfStockSkus.slice(0, 6).map((s) => (
                  <span key={s.id} className="rounded-md border border-border bg-card px-2 py-0.5 text-[11px] text-foreground">
                    {s.productName}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm xl:col-span-6">
        <PanelHeader
          title="Top Selling SKUs & Route Beats"
          sub="Ranked by net order value in selected window"
          href="/company/retailers"
          linkLabel="Route Beats"
        />
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Top SKUs</p>
            {data.topSkus.length === 0 ? (
              <p className="text-xs text-muted-foreground">No SKU movement in range.</p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {data.topSkus.map((s) => (
                  <div key={s.productId} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{s.productName}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        {Number(s.unitsSold)} {s.baseUom}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-bold tabular-nums text-foreground">{fmtRs(s.revenueRs)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Route Beats</p>
            {data.beatLeaders.length === 0 ? (
              <p className="text-xs text-muted-foreground">No active route beats.</p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {data.beatLeaders.map((b) => (
                  <div key={b.beatId} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{b.beatName}</p>
                      <p className="truncate text-[10px] text-muted-foreground">
                        {b.salesmanName} · {b.ordersCount} orders
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-bold tabular-nums text-foreground">{fmtRs(b.revenueRs)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function DashboardRiskPanels({ data }: { data: ExecutiveDashboardPayload }): ReactElement {
  return (
    <div className="space-y-4">
      <CreditAndApprovalsRow data={data} />
      <StockAndCommercialRow data={data} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <PanelHeader title="Active Vans in Transit" sub="Dispatched load sheets pending EOD" href="/company/sales?view=dispatch" linkLabel="Dispatch" />
          {data.opsPulse.inTransitSheets.length === 0 ? (
            <p className="pt-3 text-xs text-muted-foreground">No vehicles currently in transit.</p>
          ) : (
            <div className="mt-2 divide-y divide-border-subtle">
              {data.opsPulse.inTransitSheets.map((ls) => (
                <div key={ls.id} className="flex items-center justify-between py-1.5 text-xs">
                  <div>
                    <p className="font-mono font-semibold text-foreground">{ls.loadSheetNumber}</p>
                    <p className="text-[11px] text-muted-foreground">{ls.driverName} {ls.vehiclePlateNumber ? `· ${ls.vehiclePlateNumber}` : ""}</p>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-info">{ls.totalInvoicesCount} drops</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <PanelHeader title="Open Claims Exposure" sub="Downstream RMA & Upstream supplier claims" href="/company/rbac?tab=APPROVALS" linkLabel="Approvals" />
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-border-subtle bg-card-subtle/60 p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Customer RMAs</p>
              <p className="mt-1 font-mono text-base font-bold text-foreground">{data.opsPulse.openCustomerClaimsCount}</p>
              <p className="font-mono text-[11px] text-muted-foreground">{fmtRs(data.opsPulse.openCustomerClaimsRs)}</p>
            </div>
            <div className="rounded-xl border border-border-subtle bg-card-subtle/60 p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Supplier Dossiers</p>
              <p className="mt-1 font-mono text-base font-bold text-foreground">{data.opsPulse.openSupplierClaimsCount}</p>
              <p className="font-mono text-[11px] text-muted-foreground">{fmtRs(data.opsPulse.openSupplierClaimsRs)}</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <PanelHeader title="Recent Security & Ops Events" sub="Immutable ledger tail" href="/company/logs" linkLabel="Audit Logs" />
          {!data.permissions.canViewAudit ? (
            <p className="pt-3 text-xs text-muted-foreground">Audit feed requires audit.view_logs permission.</p>
          ) : data.opsPulse.recentAudits.length === 0 ? (
            <p className="pt-3 text-xs text-muted-foreground">No recent audit activity.</p>
          ) : (
            <div className="mt-2 divide-y divide-border-subtle">
              {data.opsPulse.recentAudits.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[11px] font-semibold text-foreground">{ev.actionType}</p>
                    <p className="truncate text-[10px] text-muted-foreground">{ev.actorName} · {ev.moduleName}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                    {ev.createdAt.slice(11, 16)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
