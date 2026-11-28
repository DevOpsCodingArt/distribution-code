"use client";

import { useState, type ReactElement } from "react";
import { MobileFilterBar } from "@/components/ui/MobileFilterSheet";
import { MobileKpiGrid, type MobileKpiItem } from "@/components/ui/MobileKpiGrid";
import { ScrollableTabStrip } from "@/components/ui/ScrollableTabStrip";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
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
  const { data, setData } = useWorkspaceQuery({
    apiUrl: ROUTE_API_PREFETCH_MAP["/company/retailers"],
    initialData,
  });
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
    const ok = await runDirectoryWithBusy(setBusy, async () => {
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
    const ok = await runDirectoryWithBusy(setBusy, async () => {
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
    await runDirectoryWithBusy(setBusy, async () => {
      await directoryApiFetch<{ account: TradeAccountDto }>("/api/company/directory/trade-accounts", {
        method: "PATCH",
        body: JSON.stringify({ id: acc.id, isVerifiedActive: !acc.isVerifiedActive }),
      });
      await refreshData();
      return `${acc.shopOrBuyerName} marked ${acc.isVerifiedActive ? "inactive" : "active"}.`;
    });
  }

  const activeFilterCount =
    (tierFilter !== "ALL" ? 1 : 0) + (beatFilter !== "ALL" ? 1 : 0) + (statusFilter !== "ALL" ? 1 : 0);
  const mobileKpis: MobileKpiItem[] = [
    { id: "total", label: "Trade Accounts", value: String(data.accounts.length) },
    { id: "ws", label: "Wholesalers", value: String(wholesalersCount), valueClass: "text-primary" },
    { id: "ret", label: "Retailers", value: String(retailersCount) },
    { id: "beats", label: "Beats / Held", value: String(data.beats.length), sub: `${frozenCount} bounce held`, valueClass: frozenCount > 0 ? "text-destructive" : "text-foreground" },
  ];

  return (
    <section className="space-y-3.5 sm:space-y-5">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
          Wholesale &amp; Retail Accounts
        </h1>
        <p className="text-xs text-muted-foreground">
          Manage wholesalers, business retailers, sub-distributors, credit rules, route beats, and B2B portal access.
        </p>
      </div>

      <MobileKpiGrid items={mobileKpis} />
      <div className="hidden md:grid md:grid-cols-4 gap-3">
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ScrollableTabStrip
          tabs={[
            { id: "ACCOUNTS", label: "Trade Accounts", count: data.accounts.length },
            { id: "BEATS", label: "Route Beats", count: data.beats.length },
          ]}
          activeId={activeTab}
          onSelect={setActiveTab}
          ariaLabel="Trade directory tabs"
        />
        {activeTab === "ACCOUNTS" ? (
          <button
            type="button"
            onClick={() => setAccountDrawer({ open: true, editing: null })}
            className="min-h-11 md:min-h-9 w-full sm:w-auto rounded-xl md:rounded bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-90"
          >
            + Add Trade Account
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setBeatModal({ open: true, editing: null })}
            className="min-h-11 md:min-h-9 w-full sm:w-auto rounded-xl md:rounded bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-90"
          >
            + Add Route Beat
          </button>
        )}
      </div>

      {activeTab === "ACCOUNTS" ? (
        <div className="space-y-3">
          <MobileFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search business name, code, phone..."
            activeFilterCount={activeFilterCount}
            onResetFilters={() => { setTierFilter("ALL"); setBeatFilter("ALL"); setStatusFilter("ALL"); }}
            filterTitle="Filter Trade Accounts"
            desktopFilters={
              <>
                <select aria-label="Filter by tier" value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} className="rounded-xl border border-input bg-card px-3 py-2 text-xs">
                  <option value="ALL">All Tiers</option>
                  {B2B_TIER_OPTIONS.map((t) => (<option key={t.value} value={t.value}>{t.label}</option>))}
                </select>
                <select aria-label="Filter by route beat" value={beatFilter} onChange={(e) => setBeatFilter(e.target.value)} className="rounded-xl border border-input bg-card px-3 py-2 text-xs">
                  <option value="ALL">All Route Beats</option>
                  {data.beats.map((b) => (<option key={b.id} value={b.id}>{b.beatCode} — {b.beatName}</option>))}
                </select>
                <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="rounded-xl border border-input bg-card px-3 py-2 text-xs">
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active Only</option>
                  <option value="INACTIVE">Inactive Only</option>
                  <option value="FROZEN">Cheque Bounce Hold</option>
                </select>
              </>
            }
            mobileFilters={
              <div className="space-y-4">
                <div>
                  <label htmlFor="mob-trd-tier" className="mb-1.5 block text-xs font-semibold text-foreground">Buyer Tier</label>
                  <select id="mob-trd-tier" value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-base">
                    <option value="ALL">All Tiers</option>
                    {B2B_TIER_OPTIONS.map((t) => (<option key={t.value} value={t.value}>{t.label}</option>))}
                  </select>
                </div>
                <div>
                  <label htmlFor="mob-trd-beat" className="mb-1.5 block text-xs font-semibold text-foreground">Route Beat</label>
                  <select id="mob-trd-beat" value={beatFilter} onChange={(e) => setBeatFilter(e.target.value)} className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-base">
                    <option value="ALL">All Route Beats</option>
                    {data.beats.map((b) => (<option key={b.id} value={b.id}>{b.beatCode} — {b.beatName}</option>))}
                  </select>
                </div>
                <div>
                  <label htmlFor="mob-trd-status" className="mb-1.5 block text-xs font-semibold text-foreground">Account Status</label>
                  <select id="mob-trd-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-base">
                    <option value="ALL">All Statuses</option>
                    <option value="ACTIVE">Active Only</option>
                    <option value="INACTIVE">Inactive Only</option>
                    <option value="FROZEN">Cheque Bounce Hold</option>
                  </select>
                </div>
              </div>
            }
          />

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
    </section>
  );
}
