"use client";

import Image from "next/image";
import { useState, type ReactElement } from "react";
import type { ConsumersDirectoryPayload, DirectConsumerDto } from "@/lib/company/directory/types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { B2C_TIER_OPTIONS, directoryApiFetch, formatRs, runDirectoryWithBusy } from "./directory-client";
import { DirectConsumerFormDrawer } from "./DirectConsumerFormDrawer";

interface DirectConsumersShellProps {
  initialData: ConsumersDirectoryPayload;
}

export function DirectConsumersShell({ initialData }: DirectConsumersShellProps): ReactElement {
  const [data, setData] = useState<ConsumersDirectoryPayload>(() => initialData);
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [drawer, setDrawer] = useState<{ open: boolean; editing: DirectConsumerDto | null }>({
    open: false,
    editing: null,
  });
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);

  const q = search.trim().toLowerCase();
  const filteredConsumers = data.consumers.filter((c) => {
    if (tierFilter !== "ALL" && c.buyerTier !== tierFilter) return false;
    if (statusFilter === "ACTIVE" && !c.isVerifiedActive) return false;
    if (statusFilter === "INACTIVE" && c.isVerifiedActive) return false;
    if (!q) return true;
    return (
      c.fullName.toLowerCase().includes(q) ||
      c.customerCode.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q)
    );
  });

  const vipCount = data.consumers.filter((c) => c.buyerTier === "VIP_MEMBER").length;
  const portalCount = data.consumers.filter((c) => c.hasPortalLogin).length;
  const totalPoints = data.consumers.reduce((acc, c) => acc + c.loyaltyPointsBalance, 0);

  async function refreshData(): Promise<void> {
    const fresh = await directoryApiFetch<ConsumersDirectoryPayload>("/api/company/directory/consumers");
    setData(fresh);
  }

  async function handleSubmit(payload: Record<string, unknown>, isEdit: boolean): Promise<void> {
    const ok = await runDirectoryWithBusy(setBusy, setBanner, async () => {
      const res = await directoryApiFetch<{ consumer: DirectConsumerDto }>(
        "/api/company/directory/consumers",
        { method: isEdit ? "PATCH" : "POST", body: JSON.stringify(payload) }
      );
      await refreshData();
      return `${isEdit ? "Updated" : "Created"} consumer ${res.consumer.fullName} (${res.consumer.customerCode}).`;
    });
    if (ok) setDrawer({ open: false, editing: null });
  }

  async function toggleActive(consumer: DirectConsumerDto): Promise<void> {
    await runDirectoryWithBusy(setBusy, setBanner, async () => {
      await directoryApiFetch<{ consumer: DirectConsumerDto }>("/api/company/directory/consumers", {
        method: "PATCH",
        body: JSON.stringify({ id: consumer.id, isVerifiedActive: !consumer.isVerifiedActive }),
      });
      await refreshData();
      return `${consumer.fullName} marked ${consumer.isVerifiedActive ? "inactive" : "active"}.`;
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-semibold uppercase text-muted-foreground">Total Consumers</div>
          <div className="mt-1 text-xl font-bold text-foreground">{data.consumers.length}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-semibold uppercase text-muted-foreground">VIP Members</div>
          <div className="mt-1 text-xl font-bold text-primary">{vipCount}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-semibold uppercase text-muted-foreground">Storefront Logins</div>
          <div className="mt-1 text-xl font-bold text-info">{portalCount}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-semibold uppercase text-muted-foreground">Total Loyalty Points</div>
          <div className="mt-1 text-xl font-bold text-foreground">{totalPoints.toLocaleString()}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
        <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3">
          <div>
            <label htmlFor="con-filter-search" className="sr-only">Search consumers</label>
            <input
              id="con-filter-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search consumer name, code, phone..."
              className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="con-filter-tier" className="sr-only">Filter consumer tier</label>
            <select id="con-filter-tier" value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs">
              <option value="ALL">All Consumer Tiers</option>
              {B2C_TIER_OPTIONS.map((t) => (<option key={t.value} value={t.value}>{t.label}</option>))}
            </select>
          </div>
          <div>
            <label htmlFor="con-filter-status" className="sr-only">Filter consumer status</label>
            <select id="con-filter-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs">
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Inactive Only</option>
            </select>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawer({ open: true, editing: null })}
          className="rounded bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
        >
          + Add Direct Consumer
        </button>
      </div>

      {banner && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs font-medium ${banner.isError ? "border-destructive/30 bg-destructive/10 text-destructive" : "border-success/30 bg-success/10 text-success"
            }`}
        >
          {banner.text}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/50 text-[11px] uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Code &amp; Consumer</th>
              <th className="px-3 py-2">Contact</th>
              <th className="px-3 py-2">Tier</th>
              <th className="px-3 py-2 text-right">Credit Limit</th>
              <th className="px-3 py-2 text-right">Loyalty Points</th>
              <th className="px-3 py-2">Delivery Address</th>
              <th className="px-3 py-2">Portal / Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filteredConsumers.length === 0 ? (
              <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">No consumers match your filters.</td></tr>
            ) : (
              filteredConsumers.map((c) => {
                const thumbKey = c.photoUrl ?? c.portalAvatarUrl;
                return (
                  <tr key={c.id} className="hover:bg-muted/30">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2.5">
                        {thumbKey ? (
                          <Image
                            unoptimized
                            src={buildMediaViewUrl(thumbKey)}
                            alt={c.fullName}
                            width={32}
                            height={32}
                            className="h-8 w-8 shrink-0 rounded border border-border object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-muted text-[11px] font-bold text-muted-foreground">
                            {c.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-foreground">{c.fullName}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">{c.customerCode}</div>
                          {c.portalEmail && <div className="text-[11px] text-muted-foreground">{c.portalEmail}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2 font-mono">{c.phone}</td>
                    <td className="px-3 py-2">
                      <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${c.buyerTier === "VIP_MEMBER" ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-card-subtle text-foreground"}`}>
                        {c.buyerTier}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      <div>{c.allowCreditBilling ? formatRs(c.creditLimitAmount) : "Cash Only"}</div>
                      <div className="text-[11px] text-muted-foreground">{c.creditAgingLimitDays}d · {c.maxOpenUnpaidBills} bills</div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold">{c.loyaltyPointsBalance}</td>
                    <td className="px-3 py-2 text-muted-foreground">{c.address ?? "—"}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${c.isVerifiedActive ? "border-success/30 bg-success/10 text-success" : "border-border bg-muted text-muted-foreground"}`}>
                          {c.isVerifiedActive ? "ACTIVE" : "INACTIVE"}
                        </span>
                        {c.hasPortalLogin && <span className="rounded border border-info/30 bg-info/10 px-1.5 py-0.5 text-[10px] font-semibold text-info">PORTAL</span>}
                        {c.hasChequeBounceLock && <span className="rounded border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">BOUNCE HOLD</span>}
                        {c.documentPhotoUrl && (
                          <a
                            href={buildMediaViewUrl(c.documentPhotoUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:underline"
                          >
                            KYC DOC
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => setDrawer({ open: true, editing: c })} className="rounded border border-border bg-card-subtle px-2 py-1 text-[11px] font-semibold hover:bg-muted">Edit</button>
                        <button type="button" disabled={busy} onClick={() => void toggleActive(c)} className="rounded border border-border bg-card-subtle px-2 py-1 text-[11px] font-semibold hover:bg-muted disabled:opacity-50">
                          {c.isVerifiedActive ? "Suspend" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {drawer.open && (
        <DirectConsumerFormDrawer
          key={drawer.editing?.id ?? "new-consumer"}
          open
          editing={drawer.editing}
          busy={busy}
          onClose={() => setDrawer({ open: false, editing: null })}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}
