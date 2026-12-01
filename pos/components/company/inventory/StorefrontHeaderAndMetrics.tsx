"use client";

import { useEffect, useRef, type ReactElement } from "react";
import { MobileFilterBar } from "@/components/ui/MobileFilterSheet";
import { MobileKpiGrid, type MobileKpiItem } from "@/components/ui/MobileKpiGrid";
import type { StorefrontPayloadDto } from "@/lib/company/inventory/inventory-types";
import { formatQty, formatRs } from "./inventory-format";

export type StockFilterMode = "ALL" | "IN_STOCK" | "OUT_OF_STOCK";
export type ExpiryFilterMode = "ALL" | "SHORT" | "LONG" | "EXPIRED";

interface StorefrontHeaderAndMetricsProps {
  data: StorefrontPayloadDto;
  filteredCount: number;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  stockFilter: StockFilterMode;
  setStockFilter: (m: StockFilterMode) => void;
  expiryFilter: ExpiryFilterMode;
  setExpiryFilter: (m: ExpiryFilterMode) => void;
  viewMode: "GRID" | "LIST";
  setViewMode: (v: "GRID" | "LIST") => void;
  onAddProduct: () => void;
  onReceiveBatch: () => void;
  onCreateWarehouse: () => void;
}

export function StorefrontHeaderAndMetrics({
  data,
  filteredCount,
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  stockFilter,
  setStockFilter,
  expiryFilter,
  setExpiryFilter,
  viewMode,
  setViewMode,
  onAddProduct,
  onReceiveBatch,
  onCreateWarehouse,
}: StorefrontHeaderAndMetricsProps): ReactElement {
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

  const activeFilterCount = (stockFilter !== "ALL" ? 1 : 0) + (expiryFilter !== "ALL" ? 1 : 0);
  const mobileKpis: MobileKpiItem[] = [
    {
      id: "skus",
      label: "Active SKUs",
      value: String(data.kpis.activeSkus),
      sub: `${data.kpis.categoriesCount} categories`,
    },
    {
      id: "stock",
      label: "Units In Stock",
      value: formatQty(data.kpis.totalUnitsInStock),
      sub: `${data.kpis.outOfStockSkus} out of stock`,
      onClick: () => setStockFilter(stockFilter === "OUT_OF_STOCK" ? "ALL" : "OUT_OF_STOCK"),
    },
    {
      id: "expiry",
      label: "Short Expiry",
      value: String(data.kpis.shortExpiryLots),
      sub: "FEFO 1st lots",
      valueClass: data.kpis.shortExpiryLots > 0 ? "text-warning" : "text-foreground",
      badgeText: data.kpis.shortExpiryLots > 0 ? "FEFO" : undefined,
      badgeClass: "bg-warning-subtle text-warning",
      onClick: () => setExpiryFilter(expiryFilter === "SHORT" ? "ALL" : "SHORT"),
    },
    {
      id: "val",
      label: "Stock Value",
      value: data.permissions.canViewCost ? formatRs(data.kpis.inventoryValueRs) : "Masked",
      sub: `${data.warehouses.length} warehouse(s)`,
      valueClass: "text-success",
    },
  ];

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Row 1: Title & Primary Storefront Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">Inventory Catalog</h1>
          <span className="rounded-full bg-card-subtle px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
            {filteredCount}
          </span>
        </div>

        {data.permissions.canManage && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button type="button" onClick={onCreateWarehouse} className="min-h-11 md:min-h-0 rounded-xl md:rounded-full border border-border bg-card px-3 md:px-3.5 py-2 text-xs font-semibold text-foreground shadow-xs transition hover:bg-card-subtle">
              + Warehouse
            </button>
            <button type="button" onClick={onReceiveBatch} className="min-h-11 md:min-h-0 rounded-xl md:rounded-full border border-border bg-card px-3.5 md:px-4 py-2 text-xs sm:text-sm font-semibold text-foreground shadow-xs transition hover:bg-card-subtle">
              + Batch
            </button>
            <button type="button" onClick={onAddProduct} className="min-h-11 md:min-h-0 rounded-xl md:rounded-full bg-primary px-4 md:px-5 py-2 text-xs sm:text-sm font-semibold text-primary-foreground shadow-xs transition hover:bg-primary-hover">
              + Product
            </button>
          </div>
        )}
      </div>

      {/* Mobile Compact 2x2 KPIs */}
      <MobileKpiGrid items={mobileKpis} />

      {/* Search + Filters Bar */}
      <MobileFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchInputRef={searchRef}
        searchPlaceholder="Search product, barcode, SKU, or batch..."
        activeFilterCount={activeFilterCount}
        onResetFilters={() => { setStockFilter("ALL"); setExpiryFilter("ALL"); }}
        filterTitle="Filter Inventory"
        desktopFilters={
          <>
            <select aria-label="Filter stock availability" value={stockFilter} onChange={(e) => setStockFilter(e.target.value as StockFilterMode)} className="rounded-xl border border-input bg-card px-3 py-2 text-xs font-medium text-foreground shadow-xs">
              <option value="ALL">All Stock</option>
              <option value="IN_STOCK">In Stock Only</option>
              <option value="OUT_OF_STOCK">Out of Stock</option>
            </select>
            <select aria-label="Filter batch expiry status" value={expiryFilter} onChange={(e) => setExpiryFilter(e.target.value as ExpiryFilterMode)} className="rounded-xl border border-input bg-card px-3 py-2 text-xs font-medium text-foreground shadow-xs">
              <option value="ALL">All Expiry</option>
              <option value="SHORT">Short Expiry</option>
              <option value="LONG">Long Expiry</option>
              <option value="EXPIRED">Expired / Blocked</option>
            </select>
            <div className="flex items-center rounded-xl border border-border bg-surface-recessed p-1">
              <button type="button" onClick={() => setViewMode("GRID")} className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer transition ${viewMode === "GRID" ? "bg-card text-primary shadow-card" : "text-muted-foreground hover:text-foreground"}`}>
                Grid
              </button>
              <button type="button" onClick={() => setViewMode("LIST")} className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer transition ${viewMode === "LIST" ? "bg-card text-primary shadow-card" : "text-muted-foreground hover:text-foreground"}`}>
                List
              </button>
            </div>
          </>
        }
        mobileFilters={
          <div className="space-y-4">
            <div>
              <label htmlFor="mob-inv-stock" className="mb-1.5 block text-xs font-semibold text-foreground">Stock Availability</label>
              <select id="mob-inv-stock" value={stockFilter} onChange={(e) => setStockFilter(e.target.value as StockFilterMode)} className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-base text-foreground">
                <option value="ALL">All Stock</option>
                <option value="IN_STOCK">In Stock Only</option>
                <option value="OUT_OF_STOCK">Out of Stock</option>
              </select>
            </div>
            <div>
              <label htmlFor="mob-inv-exp" className="mb-1.5 block text-xs font-semibold text-foreground">Batch Expiry Status</label>
              <select id="mob-inv-exp" value={expiryFilter} onChange={(e) => setExpiryFilter(e.target.value as ExpiryFilterMode)} className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-base text-foreground">
                <option value="ALL">All Expiry</option>
                <option value="SHORT">Short Expiry</option>
                <option value="LONG">Long Expiry</option>
                <option value="EXPIRED">Expired / Blocked</option>
              </select>
            </div>
          </div>
        }
      />

      {/* Single-Row Scrollable Category Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap py-0.5 text-xs font-semibold no-scrollbar">
        <button
          type="button"
          onClick={() => { setSelectedCategory("ALL"); setStockFilter("ALL"); setExpiryFilter("ALL"); }}
          className={`min-h-11 md:min-h-8 shrink-0 rounded-full px-3.5 py-1.5 transition ${selectedCategory === "ALL" && expiryFilter !== "SHORT" ? "bg-foreground text-background shadow-xs" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}
        >
          All Products
        </button>
        {data.categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat === selectedCategory ? "ALL" : cat)}
            className={`min-h-11 md:min-h-8 shrink-0 rounded-full px-3.5 py-1.5 transition ${selectedCategory === cat ? "bg-foreground text-background shadow-xs" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}
          >
            {cat}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setExpiryFilter(expiryFilter === "SHORT" ? "ALL" : "SHORT")}
          className={`min-h-11 md:min-h-8 shrink-0 rounded-full border px-3.5 py-1.5 transition ${expiryFilter === "SHORT" ? "border-warning-border bg-warning-subtle text-warning shadow-xs" : "border-border-subtle bg-card text-warning hover:bg-warning-subtle/60"}`}
        >
          Short Expiry ({data.kpis.shortExpiryLots})
        </button>
      </div>

      {/* Desktop 4-Metric Strip */}
      <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="relative overflow-hidden flex items-center gap-4 rounded-2xl nexa-card p-4">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-primary" />
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary-subtle text-primary">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Active SKUs</p>
            <p className="tabular-nums text-2xl font-bold tracking-tight text-foreground">{data.kpis.activeSkus}</p>
            <p className="truncate text-[11px] text-ink-secondary">Across {data.kpis.categoriesCount} categories</p>
          </div>
        </div>

        <button type="button" onClick={() => setStockFilter(stockFilter === "OUT_OF_STOCK" ? "ALL" : "OUT_OF_STOCK")} className="relative overflow-hidden flex items-center gap-4 rounded-2xl nexa-card p-4 text-left transition-all hover:border-border-strong hover:shadow-elevated cursor-pointer">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-info" />
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-info-border bg-info-subtle text-info">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5"><path d="m7.5 4.27 9 5.15" /><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5" /><path d="M12 22V12" /></svg>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Units In Stock</p>
            <p className="tabular-nums text-2xl font-bold tracking-tight text-foreground">{formatQty(data.kpis.totalUnitsInStock)}</p>
            <p className="truncate text-[11px] text-ink-secondary">{data.kpis.outOfStockSkus} out of stock · Click to filter</p>
          </div>
        </button>

        <button type="button" onClick={() => setExpiryFilter(expiryFilter === "SHORT" ? "ALL" : "SHORT")} className="relative overflow-hidden flex items-center gap-4 rounded-2xl nexa-card p-4 text-left transition-all hover:border-warning-border hover:shadow-elevated cursor-pointer">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-warning" />
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-warning-border bg-warning-subtle text-warning">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Short Expiry Lots</p>
              {data.kpis.shortExpiryLots > 0 && <span className="rounded-full border border-warning-border bg-warning-subtle px-2 py-0.5 text-[10px] font-bold text-warning">FEFO 1st</span>}
            </div>
            <p className="tabular-nums text-2xl font-bold tracking-tight text-foreground">{data.kpis.shortExpiryLots}</p>
            <p className="truncate text-[11px] font-medium text-warning">Click to filter short-expiry lots</p>
          </div>
        </button>

        <div className="relative overflow-hidden flex items-center gap-4 rounded-2xl nexa-card p-4">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-success" />
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-success-border bg-success-subtle text-success">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5"><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2" /></svg>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Inventory Value</p>
            <p className="tabular-nums truncate text-2xl font-bold tracking-tight text-foreground">
              {data.permissions.canViewCost ? formatRs(data.kpis.inventoryValueRs) : "Cost Masked"}
            </p>
            <p className="truncate text-[11px] text-ink-secondary">{data.warehouses.length} active warehouse(s)</p>
          </div>
        </div>
      </div>
    </div>
  );
}
