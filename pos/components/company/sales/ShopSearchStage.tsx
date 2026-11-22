"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import type { SalesWorkspacePayload, ShopCardDto } from "@/lib/company/sales/sales-types";
import { computeCreditPct, formatQty, formatRs, TIER_LABELS } from "./sales-format";
import { SalesIcon } from "./SalesIcons";

function shopInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "SH";
}

function getShopStatus(shop: ShopCardDto): { label: string; dot: string; tone: string } {
  if (shop.hasChequeBounceLock) {
    return { label: "Bounce Locked", dot: "bg-destructive", tone: "text-destructive" };
  }
  if (shop.overdueBillsCount > 0) {
    return { label: `${shop.overdueBillsCount} Overdue · ${shop.openUnpaidBillsCount} Open`, dot: "bg-warning", tone: "text-warning" };
  }
  if (shop.isAssignedToMe) {
    return { label: "Your Route · Ready", dot: "bg-success", tone: "text-success" };
  }
  return { label: "Ready to Bill", dot: "bg-success", tone: "text-muted-foreground" };
}

function ShopDirectoryCard({ shop, onOpen }: { shop: ShopCardDto; onOpen: (shop: ShopCardDto) => void }): ReactElement {
  const pct = computeCreditPct(shop.currentOutstandingBalance, shop.creditLimitAmount);
  const barTone = shop.hasChequeBounceLock || pct >= 90 ? "bg-destructive" : pct >= 70 ? "bg-warning" : "bg-primary";
  const status = getShopStatus(shop);

  return (
    <button
      type="button"
      onClick={() => onOpen(shop)}
      className={`group flex w-full flex-col justify-between rounded-2xl border bg-card p-4 text-left shadow-sm transition-shadow duration-150 hover:border-primary/60 hover:shadow-md ${
        shop.hasChequeBounceLock ? "border-destructive-border" : "border-border-subtle"
      }`}
    >
      <div className="space-y-3.5">
        <div className="flex items-start gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold ${
            shop.hasChequeBounceLock ? "bg-destructive-subtle text-destructive" : "bg-primary-subtle text-primary"
          }`}>
            {shopInitials(shop.shopOrBuyerName)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                {shop.shopOrBuyerName}
              </h3>
              <span className="shrink-0 rounded-full bg-card-subtle px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                {TIER_LABELS[shop.buyerTier]}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {shop.beatName ?? "Unassigned Beat"} · <span className="font-mono">{shop.phone}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-border-subtle pt-3">
          <div>
            <p className="text-[11px] text-muted-foreground">Khata Due</p>
            <p className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${shop.hasChequeBounceLock ? "text-destructive" : "text-foreground"}`}>
              {formatRs(shop.currentOutstandingBalance)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-muted-foreground">Available Credit</p>
            <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-primary">
              {formatRs(shop.availableCreditRs)}
            </p>
          </div>
        </div>

        <div className="space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className={`h-full rounded-full ${barTone}`} style={{ width: `${pct}%` }} />
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className={`inline-flex items-center gap-1.5 font-medium ${status.tone}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
              {status.label}
            </span>
            <span className="font-mono text-muted-foreground">{pct}% used</span>
          </div>
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-between border-t border-border-subtle pt-2.5 text-xs">
        <span className="font-mono text-[11px] text-muted-foreground">{shop.customerCode}</span>
        <span className="font-semibold text-primary group-hover:underline">Open Register →</span>
      </div>
    </button>
  );
}

function ShopDirectoryTable({ shops, onOpen }: { shops: ShopCardDto[]; onOpen: (shop: ShopCardDto) => void }): ReactElement {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-sm">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-border-subtle bg-background/60 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-4 py-3">Shop &amp; Route</th>
            <th className="px-4 py-3">Tier</th>
            <th className="px-4 py-3 text-right">Khata Due</th>
            <th className="px-4 py-3 text-right">Avail Credit</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {shops.map((shop) => {
            const st = getShopStatus(shop);
            return (
              <tr key={shop.id} className="hover:bg-background/50">
                <td className="px-4 py-3">
                  <div className="font-semibold text-foreground">{shop.shopOrBuyerName}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {shop.customerCode} · {shop.beatName ?? "No Beat"} · {shop.phone}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-card-subtle px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                    {TIER_LABELS[shop.buyerTier]}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-foreground">
                  {formatRs(shop.currentOutstandingBalance)}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-primary">
                  {formatRs(shop.availableCreditRs)}
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1.5 font-medium ${st.tone}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                    {st.label}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onOpen(shop)}
                    className="rounded-xl bg-primary-subtle px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground"
                  >
                    Open
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ShopSearchStage({
  data,
  onOpenShop,
  onOpenWalkIn,
  onNavigateTab,
}: {
  data: SalesWorkspacePayload;
  onOpenShop: (shop: ShopCardDto) => void;
  onOpenWalkIn: () => void;
  onNavigateTab: (tab: "QUEUE" | "DISPATCH") => void;
}): ReactElement {
  const [search, setSearch] = useState("");
  const [beatFilter, setBeatFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState<"GRID" | "LIST">("GRID");
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const q = search.trim().toLowerCase();
  const overdueCount = data.shops.filter((s) => s.overdueBillsCount > 0 || s.hasChequeBounceLock).length;
  const filteredShops = data.shops.filter((s) => {
    if (beatFilter === "OVERDUE" && s.overdueBillsCount === 0 && !s.hasChequeBounceLock) return false;
    if (beatFilter !== "ALL" && beatFilter !== "OVERDUE" && s.beatId !== beatFilter) return false;
    if (!q) return true;
    return (
      s.shopOrBuyerName.toLowerCase().includes(q) ||
      s.customerCode.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      (s.beatName?.toLowerCase().includes(q) ?? false)
    );
  });

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>): void {
    if (e.key === "Enter" && filteredShops.length > 0) {
      e.preventDefault();
      onOpenShop(filteredShops[0]);
    }
  }

  return (
    <div className="space-y-5">
      {/* Lightweight 4-Metric Bar */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center gap-3.5 rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-success-subtle text-success">
            <SalesIcon name="cash" className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">Today Counter Sales</p>
            <p className="truncate font-mono text-lg font-bold tabular-nums text-foreground">{formatRs(data.kpis.todayCounterSalesRs)}</p>
            <p className="text-[11px] text-muted-foreground">{data.kpis.todayCounterBillsCount} desk bill(s)</p>
          </div>
        </div>

        <button type="button" onClick={() => onNavigateTab("QUEUE")} className="flex items-center gap-3.5 rounded-2xl border border-border-subtle bg-card p-3.5 text-left shadow-sm transition hover:border-primary/40">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-primary">
            <SalesIcon name="receipt" className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">Ready to Dispatch</p>
            <p className="font-mono text-lg font-bold tabular-nums text-foreground">{data.kpis.readyToDispatchOrdersCount} Orders</p>
            <p className="text-[11px] text-primary">Open queue →</p>
          </div>
        </button>

        <div className="flex items-center gap-3.5 rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning">
            <SalesIcon name="lock" className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">Soft-Locked Stock</p>
            <p className="font-mono text-lg font-bold tabular-nums text-foreground">{formatQty(data.kpis.activeSoftLockUnits)} Units</p>
            <p className="text-[11px] text-muted-foreground">Reserved on active orders</p>
          </div>
        </div>

        <button type="button" disabled={!data.permissions.canDispatchFleet} onClick={() => onNavigateTab("DISPATCH")} className="flex items-center gap-3.5 rounded-2xl border border-border-subtle bg-card p-3.5 text-left shadow-sm transition hover:border-primary/40 disabled:cursor-default">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <SalesIcon name="truck" className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">In-Transit Fleet</p>
            <p className="font-mono text-lg font-bold tabular-nums text-foreground">{data.kpis.inTransitLoadSheetsCount} Active</p>
            <p className="text-[11px] text-muted-foreground">{data.kpis.pendingEpodStopsCount} pending e-POD drop(s)</p>
          </div>
        </button>
      </div>

      {/* Primary Search + Quick Walk-In Launcher */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <SalesIcon name="search" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={searchRef}
            aria-label="Search shop name, phone, code, or route beat"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search shop name, phone, code, or beat — press Enter to open top match..."
            className="w-full rounded-full border border-input bg-card py-3 pl-11 pr-16 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
          />
          <kbd className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 rounded-md border border-kbd-border bg-kbd-bg px-1.5 py-0.5 font-mono text-[11px] font-semibold text-kbd-foreground">
            ⌘K
          </kbd>
        </div>

        {data.permissions.canDeskBill && (
          <button
            type="button"
            onClick={onOpenWalkIn}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary-hover"
          >
            <SalesIcon name="cash" className="h-4 w-4" />
            Walk-In Cash Desk (MRP)
          </button>
        )}
      </div>

      {/* Beat Chips + Grid/List Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setBeatFilter("ALL")}
            className={`rounded-full px-3.5 py-1.5 transition ${beatFilter === "ALL" ? "bg-foreground text-background shadow-sm" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}
          >
            All Shops ({data.shops.length})
          </button>
          {data.beats.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setBeatFilter(beatFilter === b.id ? "ALL" : b.id)}
              className={`rounded-full px-3.5 py-1.5 transition ${beatFilter === b.id ? "bg-foreground text-background shadow-sm" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}
            >
              {b.beatName}
            </button>
          ))}
          {overdueCount > 0 && (
            <button
              type="button"
              onClick={() => setBeatFilter(beatFilter === "OVERDUE" ? "ALL" : "OVERDUE")}
              className={`rounded-full border px-3.5 py-1.5 transition ${beatFilter === "OVERDUE" ? "border-destructive bg-destructive text-destructive-foreground" : "border-destructive-border bg-destructive-subtle text-destructive"}`}
            >
              Overdue / Locked ({overdueCount})
            </button>
          )}
        </div>

        <div className="flex items-center rounded-xl border border-border-subtle bg-card p-1 shadow-sm">
          <button type="button" aria-label="Grid view" onClick={() => setViewMode("GRID")} className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${viewMode === "GRID" ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:text-foreground"}`}><SalesIcon name="grid" className="h-3.5 w-3.5" />Grid</button>
          <button type="button" aria-label="List view" onClick={() => setViewMode("LIST")} className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${viewMode === "LIST" ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:text-foreground"}`}><SalesIcon name="list" className="h-3.5 w-3.5" />List</button>
        </div>
      </div>

      {filteredShops.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-card p-12 text-center shadow-sm">
          <p className="text-sm font-semibold text-foreground">No matching shops found</p>
          <p className="mt-1 text-xs text-muted-foreground">Try clearing your search or register shops in Wholesale &amp; Retail Directory.</p>
          {search && <button type="button" onClick={() => { setSearch(""); setBeatFilter("ALL"); }} className="mt-4 rounded-full border border-border bg-background px-4 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle">Reset Filters</button>}
        </div>
      ) : viewMode === "LIST" ? (
        <ShopDirectoryTable shops={filteredShops} onOpen={onOpenShop} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredShops.map((shop) => <ShopDirectoryCard key={shop.id} shop={shop} onOpen={onOpenShop} />)}
        </div>
      )}
    </div>
  );
}
