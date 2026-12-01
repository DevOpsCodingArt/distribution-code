"use client";

import Link from "next/link";
import type { ReactElement } from "react";
import { MobileKpiGrid } from "@/components/ui/MobileKpiGrid";
import type { AdminOverviewPayload } from "@/lib/admin/admin-types";
import { formatDate, formatRs, TENANT_STATUS_TONES } from "./admin-api";

export function AdminOverviewShell({
  initialData,
}: {
  initialData: AdminOverviewPayload;
}): ReactElement {
  const k = initialData.kpis;
  const healthy = k.syncFailedCount === 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
            SaaS Platform Overview
          </h1>
          <p className="text-xs text-muted-foreground">
            Cross-tenant distributor metrics, 30-day billing volume, and live infrastructure health.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/tenants"
            className="min-h-11 md:min-h-9 inline-flex items-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            + Onboard Distributor
          </Link>
          <Link
            href="/admin/plans"
            className="min-h-11 md:min-h-9 inline-flex items-center rounded-xl border border-border bg-card px-4 text-xs font-semibold text-foreground hover:bg-card-subtle"
          >
            Plans &amp; Broadcasts
          </Link>
        </div>
      </div>

      <MobileKpiGrid
        items={[
          { id: "tnt", label: "Tenants", value: String(k.totalTenants), sub: `${k.activeTenants} active · ${k.suspendedTenants} susp` },
          { id: "usr", label: "Active Users", value: String(k.activeGlobalUsers), sub: `${k.activeRefreshSessions} live sessions`, valueClass: "text-primary" },
          { id: "gmv", label: "30d Volume", value: formatRs(k.invoices30dGmvRs), sub: `${k.invoices30dCount} invoices`, valueClass: "text-success" },
          { id: "hlt", label: "System Health", value: `${k.dbLatencyMs}ms`, sub: healthy ? "Postgres OK" : `${k.syncFailedCount} sync err`, valueClass: healthy ? "text-success" : "text-warning" },
        ]}
      />

      <div className="hidden md:grid md:grid-cols-4 gap-3.5">
        <div className="relative overflow-hidden rounded-2xl nexa-card p-4">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-primary" />
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Distributor Tenants</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-foreground">{k.totalTenants}</p>
          <p className="mt-1 text-xs text-ink-secondary">
            {k.activeTenants} Active · {k.trialTenants} Trial · {k.suspendedTenants} Suspended
          </p>
        </div>
        <div className="relative overflow-hidden rounded-2xl nexa-card p-4">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-info" />
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Global Users &amp; Sessions</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-primary">{k.activeGlobalUsers}</p>
          <p className="mt-1 text-xs text-ink-secondary">{k.activeRefreshSessions} active login tokens</p>
        </div>
        <div className="relative overflow-hidden rounded-2xl nexa-card p-4">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-success" />
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">30-Day Invoice Volume</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-success">{formatRs(k.invoices30dGmvRs)}</p>
          <p className="mt-1 text-xs text-ink-secondary">{k.invoices30dCount} posted invoices</p>
        </div>
        <div className="relative overflow-hidden rounded-2xl nexa-card p-4">
          <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${healthy ? "bg-success" : "bg-warning"}`} />
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">DB &amp; Sync Queue Health</p>
          <p className={`mt-1 font-mono text-2xl font-bold tracking-tight ${healthy ? "text-success" : "text-warning"}`}>
            {k.dbLatencyMs} ms
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {k.syncPendingCount} pending · {k.syncFailedCount} failed sync items
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl nexa-card p-4 lg:col-span-4 space-y-3">
          <h2 className="text-sm font-bold text-foreground">Subscription Mix</h2>
          <div className="space-y-2">
            {initialData.planBreakdown.map((p) => (
              <div key={p.plan} className="flex items-center justify-between rounded-xl border border-border-subtle bg-card-subtle px-3 py-2.5 text-xs">
                <span className="font-semibold text-foreground">{p.plan.replaceAll("_", " ")}</span>
                <span className="font-mono font-bold text-primary">{p.count}</span>
              </div>
            ))}
          </div>
          <Link
            href="/admin/audit"
            className="inline-flex min-h-11 md:min-h-9 w-full items-center justify-center rounded-xl border border-border bg-background text-xs font-semibold text-foreground hover:bg-card-subtle"
          >
            Inspect Sessions &amp; Audit Trail
          </Link>
        </div>

        <div className="rounded-2xl nexa-card p-4 lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">Recent Distributor Workspaces</h2>
            <Link href="/admin/tenants" className="text-xs font-semibold text-primary hover:underline">
              Manage All →
            </Link>
          </div>
          <div className="divide-y divide-border-subtle">
            {initialData.recentTenants.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-foreground">{t.tradeName}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">/{t.slug}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {t.subscriptionPlan.replaceAll("_", " ")} · {t.usersCount} active members · Onboarded {formatDate(t.createdAt)}
                  </p>
                </div>
                <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${TENANT_STATUS_TONES[t.status]}`}>
                  {t.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
