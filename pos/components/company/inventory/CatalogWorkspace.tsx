"use client";

import Image from "next/image";
import { useState, type ReactElement } from "react";
import type { CatalogTabPayload, ProductDto } from "@/lib/company/inventory/types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatRs } from "./inventory-client";

interface CatalogWorkspaceProps {
  catalog: CatalogTabPayload | null;
  searchQuery: string;
  viewMode: "GRID" | "TABLE";
  canViewCost: boolean;
  canViewFloor: boolean;
  canViewWholesale: boolean;
  onAddProduct: () => void;
  onEditProduct: (prod: ProductDto) => void;
  onInspectProduct: (prod: ProductDto) => void;
  onOpenBulkMargin: () => void;
}

export function CatalogWorkspace({
  catalog,
  searchQuery,
  viewMode,
  canViewCost,
  canViewFloor,
  canViewWholesale,
  onAddProduct,
  onEditProduct,
  onInspectProduct,
  onOpenBulkMargin,
}: CatalogWorkspaceProps): ReactElement {
  const [selectedDivision, setSelectedDivision] = useState("ALL");
  const [focusOnly, setFocusOnly] = useState(false);

  if (!catalog) {
    return <div className="rounded-lg border border-border bg-card p-6 text-xs text-muted-foreground" />;
  }

  const q = searchQuery.trim().toLowerCase();
  const filtered = catalog.products.filter((p) => {
    if (selectedDivision !== "ALL" && p.brandDivisionId !== selectedDivision) return false;
    if (focusOnly && !p.isMustSellFocusSku) return false;
    if (!q) return true;
    return (
      p.productName.toLowerCase().includes(q) ||
      p.skuCode.toLowerCase().includes(q) ||
      (p.categoryName?.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => setSelectedDivision("ALL")} className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${selectedDivision === "ALL" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card-subtle hover:bg-muted"}`}>
            All SKUs ({catalog.products.length})
          </button>
          {catalog.divisions.map((d) => (
            <button key={d.id} type="button" onClick={() => setSelectedDivision(d.id)} className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${selectedDivision === d.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card-subtle hover:bg-muted"}`}>
              {d.divisionName}
            </button>
          ))}
          <button type="button" onClick={() => setFocusOnly((prev) => !prev)} className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${focusOnly ? "border-warning bg-warning/15 text-warning" : "border-border bg-card-subtle text-muted-foreground"}`}>
            Must-Sell Focus
          </button>
        </div>

        <div className="flex items-center gap-2">
          {canViewCost && canViewFloor && (
            <button type="button" onClick={onOpenBulkMargin} className="rounded border border-border bg-card-subtle px-3 py-1.5 text-xs font-semibold hover:bg-muted">
              Bulk Margin Revision
            </button>
          )}
          <button type="button" onClick={onAddProduct} className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90">
            + Add Product
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center text-xs text-muted-foreground">No products match filters.</div>
      ) : viewMode === "GRID" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((p) => (
            <div key={p.id} className="rounded-lg border border-border bg-card p-3 space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                {p.imageUrl ? (
                  <Image unoptimized src={buildMediaViewUrl(p.imageUrl)} alt={p.productName} width={48} height={48} className="h-12 w-12 shrink-0 rounded border border-border object-cover" />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded border border-border bg-muted font-mono text-[11px] font-bold text-muted-foreground">
                    {p.skuCode.slice(-4)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-foreground">{p.productName}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">{p.skuCode} · {p.categoryName ?? "General"}</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1 text-[10px] font-semibold">
                <span className={`rounded border px-1.5 py-0.5 ${p.isActive ? "border-success/30 bg-success/10 text-success" : "border-border bg-muted text-muted-foreground"}`}>{p.isActive ? "ACTIVE" : "INACTIVE"}</span>
                <span className="rounded border border-border bg-card-subtle px-1.5 py-0.5">{p.uoms.length} UOMs</span>
                {p.trackBatchAndExpiry && <span className="rounded border border-info/30 bg-info/10 px-1.5 py-0.5 text-info">FEFO</span>}
                {p.trackSerialImei && <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-primary">IMEI</span>}
              </div>

              <div className="flex items-center justify-between font-mono text-[11px]">
                <span>MRP {p.latestMrpPrice ? formatRs(p.latestMrpPrice) : "—"}</span>
                {canViewWholesale && <span>WS {p.latestWholesalePrice ? formatRs(p.latestWholesalePrice) : "—"}</span>}
              </div>

              <div className="flex items-center justify-between border-t border-border pt-2">
                <span className="font-mono text-[11px] font-semibold text-foreground">{p.formattedStockBreakdown}</span>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => onInspectProduct(p)} className="rounded border border-border bg-card-subtle px-2 py-1 text-[11px] font-semibold hover:bg-muted">UOM &amp; Price</button>
                  <button type="button" onClick={() => onEditProduct(p)} className="rounded border border-border bg-card-subtle px-2 py-1 text-[11px] font-semibold hover:bg-muted">Edit</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2">SKU &amp; Product</th>
                <th className="px-3 py-2">Division / Category</th>
                <th className="px-3 py-2">Flags</th>
                <th className="px-3 py-2 text-right">Stock Breakdown</th>
                <th className="px-3 py-2 text-right">MRP / WS</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-muted/30">
                  <td className="px-3 py-2"><div className="font-semibold text-foreground">{p.productName}</div><div className="font-mono text-[11px] text-muted-foreground">{p.skuCode}</div></td>
                  <td className="px-3 py-2"><div>{p.brandDivisionName ?? "General"}</div><div className="text-[11px] text-muted-foreground">{p.categoryName ?? "—"}</div></td>
                  <td className="px-3 py-2"><span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${p.isActive ? "border-success/30 bg-success/10 text-success" : "border-border bg-muted text-muted-foreground"}`}>{p.isActive ? "ACTIVE" : "INACTIVE"}</span></td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">{p.formattedStockBreakdown}</td>
                  <td className="px-3 py-2 text-right font-mono">{p.latestMrpPrice ? formatRs(p.latestMrpPrice) : "—"}{canViewWholesale && p.latestWholesalePrice ? ` / ${formatRs(p.latestWholesalePrice)}` : ""}</td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex justify-end gap-1.5">
                      <button type="button" onClick={() => onInspectProduct(p)} className="rounded border border-border bg-card-subtle px-2 py-1 text-[11px] font-semibold hover:bg-muted">UOM &amp; Price</button>
                      <button type="button" onClick={() => onEditProduct(p)} className="rounded border border-border bg-card-subtle px-2 py-1 text-[11px] font-semibold hover:bg-muted">Edit</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
