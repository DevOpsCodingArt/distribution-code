"use client";

import { useEffect, useRef, type ReactElement } from "react";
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

  return (
    <div className="space-y-5">
      {/* Row 1: Title, Pill Omni-Search & Primary Storefront Actions */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-3">
          <h1 className="typo-h1 text-foreground">Inventory Catalog</h1>
          <span className="rounded-full bg-card-subtle px-3 py-1 text-xs font-semibold text-muted-foreground">
            {filteredCount} products
          </span>
        </div>

        <div className="relative w-full max-w-xl flex-1">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={searchRef}
            aria-label="Search products, barcodes, SKUs, or batch lots"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by product name, barcode, SKU, or batch lot..."
            className="w-full rounded-full border border-input bg-card py-2.5 pl-10 pr-14 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-kbd-border bg-kbd-bg px-1.5 py-0.5 font-mono text-[11px] font-semibold text-kbd-foreground">
            ⌘K
          </kbd>
        </div>

        {data.permissions.canManage && (
          <div className="flex shrink-0 items-center gap-2.5">
            <button type="button" onClick={onReceiveBatch} className="rounded-full border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground shadow-sm transition hover:bg-card-subtle">
              + Receive Batch
            </button>
            <button type="button" onClick={onAddProduct} className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary-hover">
              + Add Product
            </button>
          </div>
        )}
      </div>

      {/* Row 2: Storefront Category Chips + Facet Selects + View Toggle */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => { setSelectedCategory("ALL"); setStockFilter("ALL"); setExpiryFilter("ALL"); }}
            className={`rounded-full px-3.5 py-1.5 transition ${selectedCategory === "ALL" && expiryFilter !== "SHORT" ? "bg-foreground text-background shadow-sm" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}
          >
            All Products
          </button>
          {data.categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat === selectedCategory ? "ALL" : cat)}
              className={`rounded-full px-3.5 py-1.5 transition ${selectedCategory === cat ? "bg-foreground text-background shadow-sm" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}
            >
              {cat}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setExpiryFilter(expiryFilter === "SHORT" ? "ALL" : "SHORT")}
            className={`rounded-full border px-3.5 py-1.5 transition ${expiryFilter === "SHORT" ? "border-warning-border bg-warning-subtle text-warning shadow-sm" : "border-border-subtle bg-card text-warning hover:bg-warning-subtle/60"}`}
          >
            Short Expiry Deals ({data.kpis.shortExpiryLots})
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2 text-xs font-medium">
          <select aria-label="Filter stock availability" value={stockFilter} onChange={(e) => setStockFilter(e.target.value as StockFilterMode)} className="rounded-xl border border-input bg-card px-3 py-2 text-xs font-medium text-foreground shadow-sm">
            <option value="ALL">All Stock</option>
            <option value="IN_STOCK">In Stock Only</option>
            <option value="OUT_OF_STOCK">Out of Stock</option>
          </select>
          <select aria-label="Filter batch expiry status" value={expiryFilter} onChange={(e) => setExpiryFilter(e.target.value as ExpiryFilterMode)} className="rounded-xl border border-input bg-card px-3 py-2 text-xs font-medium text-foreground shadow-sm">
            <option value="ALL">All Expiry</option>
            <option value="SHORT">Short Expiry</option>
            <option value="LONG">Long Expiry</option>
            <option value="EXPIRED">Expired / Blocked</option>
          </select>
          <div className="flex items-center rounded-xl border border-border-subtle bg-card p-1 shadow-sm">
            <button type="button" onClick={() => setViewMode("GRID")} className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${viewMode === "GRID" ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:text-foreground"}`}>
              Grid
            </button>
            <button type="button" onClick={() => setViewMode("LIST")} className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${viewMode === "LIST" ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:text-foreground"}`}>
              List
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: Lightweight 4-Metric Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center gap-4 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-primary">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">Active SKUs</p>
            <p className="tabular-nums text-xl font-bold text-foreground">{data.kpis.activeSkus}</p>
            <p className="truncate text-[11px] text-muted-foreground">Across {data.kpis.categoriesCount} categories</p>
          </div>
        </div>

        <button type="button" onClick={() => setStockFilter(stockFilter === "OUT_OF_STOCK" ? "ALL" : "OUT_OF_STOCK")} className="flex items-center gap-4 rounded-2xl border border-border-subtle bg-card p-4 text-left shadow-sm transition hover:border-border">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5"><path d="m7.5 4.27 9 5.15" /><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5" /><path d="M12 22V12" /></svg>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">Units In Stock</p>
            <p className="tabular-nums text-xl font-bold text-foreground">{formatQty(data.kpis.totalUnitsInStock)}</p>
            <p className="truncate text-[11px] text-muted-foreground">{data.kpis.outOfStockSkus} out of stock · Click to filter</p>
          </div>
        </button>

        <button type="button" onClick={() => setExpiryFilter(expiryFilter === "SHORT" ? "ALL" : "SHORT")} className="flex items-center gap-4 rounded-2xl border border-border-subtle bg-card p-4 text-left shadow-sm transition hover:border-warning-border">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">Short Expiry Lots</p>
              {data.kpis.shortExpiryLots > 0 && <span className="rounded-full bg-warning-subtle px-2 py-0.5 text-[10px] font-bold text-warning">FEFO 1st</span>}
            </div>
            <p className="tabular-nums text-xl font-bold text-foreground">{data.kpis.shortExpiryLots}</p>
            <p className="truncate text-[11px] text-warning">Click to filter short-expiry lots</p>
          </div>
        </button>

        <div className="flex items-center gap-4 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-success-subtle text-success">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5"><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2" /></svg>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">Inventory Value</p>
            <p className="tabular-nums truncate text-xl font-bold text-foreground">
              {data.permissions.canViewCost ? formatRs(data.kpis.inventoryValueRs) : "Cost Masked"}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">{data.warehouses.length} active warehouse(s)</p>
          </div>
        </div>
      </div>
    </div>
  );
}
