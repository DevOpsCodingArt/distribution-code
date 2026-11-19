"use client";

import type { ReactElement } from "react";
import type { BarcodeMatchDto, InitialStockTabPayload } from "@/lib/company/inventory/types";
import { formatRs } from "./inventory-client";

interface InventoryHeaderAndKpisProps {
  stockData: InitialStockTabPayload;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  viewMode: "GRID" | "TABLE";
  setViewMode: (m: "GRID" | "TABLE") => void;
  barcodeHits: BarcodeMatchDto[] | null;
  onDismissHits: () => void;
  onBarcodeSearch: (e: React.FormEvent) => Promise<void>;
  onAddProduct: () => void;
}

export function InventoryHeaderAndKpis({
  stockData,
  searchQuery,
  setSearchQuery,
  viewMode,
  setViewMode,
  barcodeHits,
  onDismissHits,
  onBarcodeSearch,
  onAddProduct,
}: InventoryHeaderAndKpisProps): ReactElement {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
        <form onSubmit={(e) => void onBarcodeSearch(e)} className="flex flex-1 flex-wrap items-center justify-between gap-2">
          <label htmlFor="inv-omni" className="sr-only">Barcode or SKU search</label>
          <input
            id="inv-omni"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); if (!e.target.value) onDismissHits(); }}
            placeholder="Scan barcode, SKU, or batch lot (Enter to lookup)..."
            className="w-full max-w-xs rounded border border-input bg-background px-3 py-1.5 text-xs"
          />
          <button type="submit" className="rounded border border-border bg-card-subtle px-2.5 py-1.5 text-xs font-semibold hover:bg-muted">Lookup</button>
          <div className="flex rounded border border-border bg-card-subtle p-0.5 text-[11px] font-semibold">
            <button type="button" onClick={() => setViewMode("GRID")} className={`rounded px-2 py-1 ${viewMode === "GRID" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>Cards</button>
            <button type="button" onClick={() => setViewMode("TABLE")} className={`rounded px-2 py-1 ${viewMode === "TABLE" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>Table</button>
          </div>
          <button type="button" onClick={onAddProduct} className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90">
            + Add Product
          </button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-lg border border-border bg-card p-3"><div className="text-[11px] font-semibold uppercase text-muted-foreground">Active SKUs</div><div className="mt-1 text-xl font-bold text-foreground">{stockData.kpis.activeSkusCount}</div></div>
        <div className="rounded-lg border border-border bg-card p-3"><div className="text-[11px] font-semibold uppercase text-muted-foreground">Saleable Value</div><div className="mt-1 text-xl font-bold text-primary">{stockData.permissions.canViewCost ? formatRs(stockData.kpis.totalSaleableValueRs) : "Cost Masked"}</div></div>
        <div className="rounded-lg border border-border bg-card p-3"><div className="text-[11px] font-semibold uppercase text-muted-foreground">Out of Stock SKUs</div><div className="mt-1 text-xl font-bold text-warning">{stockData.kpis.lowStockSkusCount}</div></div>
        <div className="rounded-lg border border-border bg-card p-3"><div className="text-[11px] font-semibold uppercase text-muted-foreground">Near Expiry (&lt;30d)</div><div className="mt-1 text-xl font-bold text-destructive">{stockData.kpis.nearExpiryBatchesCount}</div></div>
        <div className="rounded-lg border border-border bg-card p-3"><div className="text-[11px] font-semibold uppercase text-muted-foreground">Pending Blind GRNs</div><div className="mt-1 text-xl font-bold text-info">{stockData.kpis.pendingGrnCount}</div></div>
      </div>

      {barcodeHits && (
        <div className="rounded-lg border border-info/30 bg-info/10 p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between font-semibold text-info">
            <span>Barcode Lookup Results ({barcodeHits.length})</span>
            <button type="button" onClick={onDismissHits} className="hover:underline">Dismiss</button>
          </div>
          {barcodeHits.length === 0 ? <p className="text-muted-foreground">No matching UOM barcode, variant, SKU, or batch lot found.</p> : barcodeHits.map((m) => (
            <div key={`${m.source}-${m.productId}-${m.matchedCode}-${m.uomName}-${m.batchLotNumber ?? ""}`} className="flex justify-between font-mono text-[11px]">
              <span>[{m.source}] {m.skuCode} — {m.productName} ({m.uomName} × {m.conversionToBaseQty})</span>
              <span>{m.batchLotNumber ? `Lot ${m.batchLotNumber}` : m.variantLabel ?? m.matchedCode}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
