"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { MobileFilterBar } from "@/components/ui/MobileFilterSheet";
import { MobileKpiGrid, type MobileKpiItem } from "@/components/ui/MobileKpiGrid";
import type { SalesWorkspacePayload, ShopCardDto } from "@/lib/company/sales/sales-types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { computeCreditPct, formatQty, formatRs, TIER_LABELS } from "./sales-format";
import { SalesIcon } from "./SalesIcons";

function shopInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "SH";
}

function getShopStatusMeta(shop: ShopCardDto): { label: string; dot: string; tone: string } {
  if (shop.hasChequeBounceLock) return { label: "Bounce Locked", dot: "bg-destructive", tone: "text-destructive" };
  if (shop.overdueBillsCount > 0) return { label: `${shop.overdueBillsCount} Overdue`, dot: "bg-warning", tone: "text-warning" };
  if (shop.isAssignedToMe) return { label: "Your Route", dot: "bg-success", tone: "text-success" };
  return { label: "Ready", dot: "bg-success", tone: "text-muted-foreground" };
}

function ShopStreamRow({ shop, onOpen }: { shop: ShopCardDto; onOpen: (shop: ShopCardDto) => void }): ReactElement {
  const pct = computeCreditPct(shop.currentOutstandingBalance, shop.creditLimitAmount);
  const barTone = shop.hasChequeBounceLock || pct >= 90 ? "bg-destructive" : pct >= 70 ? "bg-warning" : "bg-primary";
  const st = getShopStatusMeta(shop);

  return (
    <button
      type="button"
      onClick={() => onOpen(shop)}
      className="group flex w-full flex-col gap-3 border-b border-border-subtle px-4 py-3.5 text-left transition hover:bg-card-subtle/60 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className={`relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl font-mono text-xs font-bold ${
          shop.hasChequeBounceLock ? "bg-destructive-subtle text-destructive" : "bg-primary-subtle text-primary"
        }`}>
          {shop.shopPhotoUrl ? (
            <Image src={buildMediaViewUrl(shop.shopPhotoUrl)} alt={shop.shopOrBuyerName} fill unoptimized sizes="44px" className="object-cover" />
          ) : (
            shopInitials(shop.shopOrBuyerName)
          )}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-bold text-foreground group-hover:text-primary">{shop.shopOrBuyerName}</span>
            <span className="rounded-full bg-card-subtle px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
              {TIER_LABELS[shop.buyerTier]}
            </span>
            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${st.tone}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
              {st.label}
            </span>
          </div>
          <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
            {shop.customerCode} · {shop.beatName ?? "Unassigned Beat"} · {shop.phone}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-5 sm:justify-end">
        <div className="text-left sm:text-right">
          <p className="text-[10px] uppercase text-muted-foreground">Khata Due</p>
          <p className={`font-mono text-xs font-bold tabular-nums ${shop.hasChequeBounceLock ? "text-destructive" : "text-foreground"}`}>
            {formatRs(shop.currentOutstandingBalance)}
          </p>
        </div>
        <div className="w-28">
          <div className="flex justify-between font-mono text-[10px] text-muted-foreground">
            <span>Avail</span>
            <span className="font-bold text-primary">{formatRs(shop.availableCreditRs)}</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className={`h-full rounded-full ${barTone}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
        <span className="hidden rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground md:inline-block">
          Open →
        </span>
      </div>
    </button>
  );
}

function LauncherKpiBar({
  data,
  onOpenOrders,
}: {
  data: SalesWorkspacePayload;
  onOpenOrders: (subTab: "QUEUE" | "DISPATCH") => void;
}): ReactElement {
  return (
    <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-subtle text-success"><SalesIcon name="cash" className="h-5 w-5" /></div>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground">Today Counter Sales</p>
          <p className="truncate font-mono text-base font-bold tabular-nums text-foreground">{formatRs(data.kpis.todayCounterSalesRs)}</p>
          <p className="text-[10px] text-muted-foreground">{data.kpis.todayCounterBillsCount} bill(s)</p>
        </div>
      </div>

      <button type="button" onClick={() => onOpenOrders("QUEUE")} className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-card p-3.5 text-left shadow-sm transition hover:border-primary/40">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-primary"><SalesIcon name="layers" className="h-5 w-5" /></div>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground">Ready to Dispatch</p>
          <p className="font-mono text-base font-bold tabular-nums text-foreground">{data.kpis.readyToDispatchOrdersCount} Orders</p>
          <p className="text-[10px] text-primary">Open Orders →</p>
        </div>
      </button>

      <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning"><SalesIcon name="lock" className="h-5 w-5" /></div>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground">Soft-Locked Stock</p>
          <p className="font-mono text-base font-bold tabular-nums text-foreground">{formatQty(data.kpis.activeSoftLockUnits)} Units</p>
          <p className="text-[10px] text-muted-foreground">Protected reservations</p>
        </div>
      </div>

      <button type="button" disabled={!data.permissions.canDispatchFleet} onClick={() => onOpenOrders("DISPATCH")} className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-card p-3.5 text-left shadow-sm transition hover:border-primary/40 disabled:cursor-default">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground"><SalesIcon name="truck" className="h-5 w-5" /></div>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground">In-Transit Fleet</p>
          <p className="font-mono text-base font-bold tabular-nums text-foreground">{data.kpis.inTransitLoadSheetsCount} Active</p>
          <p className="text-[10px] text-muted-foreground">{data.kpis.pendingEpodStopsCount} pending e-POD</p>
        </div>
      </button>
    </div>
  );
}

export function ShopSearchStage({
  data,
  onOpenShop,
  onOpenWalkIn,
  onOpenOrders,
}: {
  data: SalesWorkspacePayload;
  onOpenShop: (shop: ShopCardDto) => void;
  onOpenWalkIn: () => void;
  onOpenOrders: (subTab: "QUEUE" | "DISPATCH") => void;
}): ReactElement {
  const [search, setSearch] = useState("");
  const [beatFilter, setBeatFilter] = useState("ALL");
  const [overdueOnly, setOverdueOnly] = useState(false);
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
    if (overdueOnly && s.overdueBillsCount === 0 && !s.hasChequeBounceLock) return false;
    if (beatFilter !== "ALL" && s.beatId !== beatFilter) return false;
    if (!q) return true;
    return (
      s.shopOrBuyerName.toLowerCase().includes(q) ||
      s.customerCode.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      (s.beatName?.toLowerCase().includes(q) ?? false)
    );
  });

  function handleEnter(e: React.KeyboardEvent<HTMLInputElement>): void {
    if (e.key === "Enter" && filteredShops.length > 0) {
      e.preventDefault();
      onOpenShop(filteredShops[0]);
    }
  }

  const activeFilterCount = (beatFilter !== "ALL" ? 1 : 0) + (overdueOnly ? 1 : 0);
  const mobileKpis: MobileKpiItem[] = [
    {
      id: "counter",
      label: "Counter Sales",
      value: formatRs(data.kpis.todayCounterSalesRs),
      sub: `${data.kpis.todayCounterBillsCount} bill(s) today`,
      valueClass: "text-success",
    },
    {
      id: "ready",
      label: "Ready Orders",
      value: `${data.kpis.readyToDispatchOrdersCount} Orders`,
      sub: "Tap to open queue",
      valueClass: "text-primary",
      onClick: () => onOpenOrders("QUEUE"),
    },
    {
      id: "locks",
      label: "Soft-Locked",
      value: `${formatQty(data.kpis.activeSoftLockUnits)} Units`,
      sub: "Protected stock",
      valueClass: "text-warning",
    },
    {
      id: "fleet",
      label: "In-Transit",
      value: `${data.kpis.inTransitLoadSheetsCount} Active`,
      sub: `${data.kpis.pendingEpodStopsCount} pending e-POD`,
      onClick: data.permissions.canDispatchFleet ? () => onOpenOrders("DISPATCH") : undefined,
    },
  ];

  return (
    <div className="space-y-3 sm:space-y-4">
      <MobileKpiGrid items={mobileKpis} />
      <LauncherKpiBar data={data} onOpenOrders={onOpenOrders} />

      {data.permissions.canDeskBill && (
        <button
          type="button"
          onClick={onOpenWalkIn}
          className="md:hidden flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground shadow-sm active:bg-primary-hover"
        >
          <SalesIcon name="cash" className="h-4 w-4" />
          Walk-In Cash Desk (Strict MRP)
        </button>
      )}

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border-subtle bg-card-subtle/25 p-3 sm:p-3.5">
          <MobileFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchInputRef={searchRef}
            onSearchKeyDown={handleEnter}
            searchPlaceholder="Search shop, phone, code, or beat..."
            activeFilterCount={activeFilterCount}
            onResetFilters={() => { setBeatFilter("ALL"); setOverdueOnly(false); }}
            filterTitle="Filter Route Shops"
            desktopFilters={
              <>
                <select
                  aria-label="Filter shops by route beat"
                  value={beatFilter}
                  onChange={(e) => setBeatFilter(e.target.value)}
                  className="rounded-xl border border-input bg-input-background px-3 py-2 text-xs font-semibold text-foreground"
                >
                  <option value="ALL">All Beats ({data.shops.length})</option>
                  {data.beats.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.beatName} ({data.shops.filter((s) => s.beatId === b.id).length})
                    </option>
                  ))}
                </select>
                {overdueCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setOverdueOnly((v) => !v)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      overdueOnly
                        ? "border-destructive bg-destructive text-destructive-foreground"
                        : "border-destructive-border bg-destructive-subtle text-destructive hover:opacity-90"
                    }`}
                  >
                    Overdue / Locked ({overdueCount})
                  </button>
                )}
              </>
            }
            mobileFilters={
              <div className="space-y-4">
                <div>
                  <label htmlFor="mob-beat-filter" className="mb-1.5 block text-xs font-semibold text-foreground">
                    Route Beat
                  </label>
                  <select
                    id="mob-beat-filter"
                    value={beatFilter}
                    onChange={(e) => setBeatFilter(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-base text-foreground"
                  >
                    <option value="ALL">All Beats ({data.shops.length})</option>
                    {data.beats.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.beatName} ({data.shops.filter((s) => s.beatId === b.id).length})
                      </option>
                    ))}
                  </select>
                </div>
                {overdueCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setOverdueOnly((v) => !v)}
                    className={`min-h-11 w-full rounded-xl border px-4 text-xs font-semibold ${
                      overdueOnly
                        ? "border-destructive bg-destructive text-destructive-foreground"
                        : "border-destructive-border bg-destructive-subtle text-destructive"
                    }`}
                  >
                    {overdueOnly ? "Showing Overdue / Locked Only" : `Filter Overdue / Locked (${overdueCount})`}
                  </button>
                )}
              </div>
            }
            rightSlot={
              data.permissions.canDeskBill ? (
                <button
                  type="button"
                  onClick={onOpenWalkIn}
                  className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-sm transition hover:bg-primary-hover"
                >
                  <SalesIcon name="cash" className="h-4 w-4" />
                  Walk-In Cash Desk
                </button>
              ) : null
            }
          />
        </div>

        <div className="max-h-[calc(100dvh-19rem)] overflow-y-auto">
          {filteredShops.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-semibold text-foreground">No matching shops found</p>
              <p className="mt-1 text-xs text-muted-foreground">Clear filters or register new shops in Wholesale &amp; Retail Accounts.</p>
              {(search || beatFilter !== "ALL" || overdueOnly) && (
                <button
                  type="button"
                  onClick={() => { setSearch(""); setBeatFilter("ALL"); setOverdueOnly(false); }}
                  className="mt-3 rounded-lg border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            filteredShops.map((shop) => <ShopStreamRow key={shop.id} shop={shop} onOpen={onOpenShop} />)
          )}
        </div>
      </div>
    </div>
  );
}
