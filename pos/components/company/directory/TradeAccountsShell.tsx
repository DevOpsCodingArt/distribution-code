"use client";

import { useState, type ReactElement } from "react";
import type {
  RouteBeatDto,
  TradeAccountDto,
  TradeDirectoryPayload,
} from "@/lib/company/directory/types";
import {
  B2B_TIER_OPTIONS,
  directoryApiFetch,
  runDirectoryWithBusy,
} from "./directory-client";
import { RouteBeatFormModal } from "./RouteBeatFormModal";
import { TradeAccountFormDrawer } from "./TradeAccountFormDrawer";
import { RouteBeatsTable, TradeAccountsTable } from "./TradeDirectoryTables";

interface TradeAccountsShellProps {
  initialData: TradeDirectoryPayload;
}

export function TradeAccountsShell({ initialData }: TradeAccountsShellProps): ReactElement {
  const [data, setData] = useState<TradeDirectoryPayload>(() => initialData);
  const [activeTab, setActiveTab] = useState<"ACCOUNTS" | "BEATS">("ACCOUNTS");
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("ALL");
  const [beatFilter, setBeatFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE" | "FROZEN">("ALL");
  const [accountDrawer, setAccountDrawer] = useState<{ open: boolean; editing: TradeAccountDto | null }>({
    open: false,
    editing: null,
  });
  const [beatModal, setBeatModal] = useState<{ open: boolean; editing: RouteBeatDto | null }>({
    open: false,
    editing: null,
  });
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);

  const q = search.trim().toLowerCase();
  const filteredAccounts = data.accounts.filter((a) => {
    if (tierFilter !== "ALL" && a.buyerTier !== tierFilter) return false;
    if (beatFilter !== "ALL" && a.assignedRouteBeatId !== beatFilter) return false;
    if (statusFilter === "ACTIVE" && !a.isVerifiedActive) return false;
    if (statusFilter === "INACTIVE" && a.isVerifiedActive) return false;
    if (statusFilter === "FROZEN" && !a.hasChequeBounceLock) return false;
    if (!q) return true;
    return (
      a.shopOrBuyerName.toLowerCase().includes(q) ||
      a.customerCode.toLowerCase().includes(q) ||
      a.phone.toLowerCase().includes(q) ||
      (a.ownerContactName?.toLowerCase().includes(q) ?? false)
    );
  });

  const wholesalersCount = data.accounts.filter(
    (a) => a.buyerTier === "WHOLESALER" || a.buyerTier === "SUB_DISTRIBUTOR"
  ).length;
  const retailersCount = data.accounts.filter((a) => a.buyerTier === "BUSINESS_RETAILER").length;
  const frozenCount = data.accounts.filter((a) => a.hasChequeBounceLock).length;

  async function refreshData(): Promise<void> {
    const fresh = await directoryApiFetch<TradeDirectoryPayload>("/api/company/directory/trade-accounts");
    setData(fresh);
  }

  async function handleAccountSubmit(payload: Record<string, unknown>, isEdit: boolean): Promise<void> {
    const ok = await runDirectoryWithBusy(setBusy, setBanner, async () => {
      const res = await directoryApiFetch<{ account: TradeAccountDto }>(
        "/api/company/directory/trade-accounts",
        { method: isEdit ? "PATCH" : "POST", body: JSON.stringify(payload) }
      );
      await refreshData();
      return `${isEdit ? "Updated" : "Created"} trade account ${res.account.shopOrBuyerName} (${res.account.customerCode}).`;
    });
    if (ok) setAccountDrawer({ open: false, editing: null });
  }

  async function handleBeatSubmit(payload: Record<string, unknown>, isEdit: boolean): Promise<void> {
    const ok = await runDirectoryWithBusy(setBusy, setBanner, async () => {
      const res = await directoryApiFetch<{ beat: RouteBeatDto }>("/api/company/directory/beats", {
        method: isEdit ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      await refreshData();
      return `${isEdit ? "Updated" : "Created"} route beat ${res.beat.beatCode} — ${res.beat.beatName}.`;
    });
    if (ok) setBeatModal({ open: false, editing: null });
  }

  async function toggleAccountActive(acc: TradeAccountDto): Promise<void> {
    await runDirectoryWithBusy(setBusy, setBanner, async () => {
      await directoryApiFetch<{ account: TradeAccountDto }>("/api/company/directory/trade-accounts", {
        method: "PATCH",
        body: JSON.stringify({ id: acc.id, isVerifiedActive: !acc.isVerifiedActive }),
      });
      await refreshData();
      return `${acc.shopOrBuyerName} marked ${acc.isVerifiedActive ? "inactive" : "active"}.`;
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-semibold uppercase text-muted-foreground">Total Trade Accounts</div>
          <div className="mt-1 text-xl font-bold text-foreground">{data.accounts.length}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-semibold uppercase text-muted-foreground">Wholesalers &amp; Sub-Dist</div>
          <div className="mt-1 text-xl font-bold text-primary">{wholesalersCount}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-semibold uppercase text-muted-foreground">Business Retailers</div>
          <div className="mt-1 text-xl font-bold text-foreground">{retailersCount}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-semibold uppercase text-muted-foreground">Route Beats / Frozen</div>
          <div className="mt-1 text-xl font-bold text-foreground">
            {data.beats.length} <span className="text-xs font-semibold text-destructive">({frozenCount} held)</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("ACCOUNTS")}
            className={`rounded px-3 py-1.5 text-xs font-semibold ${
              activeTab === "ACCOUNTS" ? "bg-primary text-primary-foreground" : "bg-card-subtle text-foreground hover:bg-muted"
            }`}
          >
            Trade Accounts ({data.accounts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("BEATS")}
            className={`rounded px-3 py-1.5 text-xs font-semibold ${
              activeTab === "BEATS" ? "bg-primary text-primary-foreground" : "bg-card-subtle text-foreground hover:bg-muted"
            }`}
          >
            Route Beats ({data.beats.length})
          </button>
        </div>
        <div className="flex items-center gap-2">
          {activeTab === "ACCOUNTS" ? (
            <button
              type="button"
              onClick={() => setAccountDrawer({ open: true, editing: null })}
              className="rounded bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
            >
              + Add Trade Account
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setBeatModal({ open: true, editing: null })}
              className="rounded bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
            >
              + Add Route Beat
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs font-medium ${
            banner.isError ? "border-destructive/30 bg-destructive/10 text-destructive" : "border-success/30 bg-success/10 text-success"
          }`}
        >
          {banner.text}
        </div>
      )}

      {activeTab === "ACCOUNTS" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-4">
            <div>
              <label htmlFor="trd-filter-search" className="sr-only">Search trade accounts</label>
              <input
                id="trd-filter-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search business name, code, phone..."
                className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label htmlFor="trd-filter-tier" className="sr-only">Filter by tier</label>
              <select id="trd-filter-tier" value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs">
                <option value="ALL">All Tiers</option>
                {B2B_TIER_OPTIONS.map((t) => (<option key={t.value} value={t.value}>{t.label}</option>))}
              </select>
            </div>
            <div>
              <label htmlFor="trd-filter-beat" className="sr-only">Filter by route beat</label>
              <select id="trd-filter-beat" value={beatFilter} onChange={(e) => setBeatFilter(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs">
                <option value="ALL">All Route Beats</option>
                {data.beats.map((b) => (<option key={b.id} value={b.id}>{b.beatCode} — {b.beatName}</option>))}
              </select>
            </div>
            <div>
              <label htmlFor="trd-filter-status" className="sr-only">Filter by status</label>
              <select id="trd-filter-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs">
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Only</option>
                <option value="INACTIVE">Inactive Only</option>
                <option value="FROZEN">Cheque Bounce Hold</option>
              </select>
            </div>
          </div>

          <TradeAccountsTable
            accounts={filteredAccounts}
            busy={busy}
            onEdit={(acc) => setAccountDrawer({ open: true, editing: acc })}
            onToggleActive={toggleAccountActive}
          />
        </div>
      ) : (
        <RouteBeatsTable
          beats={data.beats}
          onEdit={(bt) => setBeatModal({ open: true, editing: bt })}
        />
      )}

      {accountDrawer.open && (
        <TradeAccountFormDrawer
          key={accountDrawer.editing?.id ?? "new-account"}
          open
          editing={accountDrawer.editing}
          beats={data.beats}
          busy={busy}
          onClose={() => setAccountDrawer({ open: false, editing: null })}
          onSubmit={handleAccountSubmit}
        />
      )}

      {beatModal.open && (
        <RouteBeatFormModal
          key={beatModal.editing?.id ?? "new-beat"}
          open
          editing={beatModal.editing}
          pickers={data.pickers}
          busy={busy}
          onClose={() => setBeatModal({ open: false, editing: null })}
          onSubmit={handleBeatSubmit}
        />
      )}
    </div>
  );
}
