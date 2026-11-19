"use client";

import Image from "next/image";
import { useState, type ReactElement } from "react";
import type { InitialStockTabPayload, StockBalanceRowDto, StockBucket } from "@/lib/company/inventory/types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatQtyNum, formatRs, STOCK_BUCKET_META } from "./inventory-client";

interface SevenBucketStockExplorerProps {
  data: InitialStockTabPayload;
  searchQuery: string;
  viewMode: "GRID" | "TABLE";
  selectedBucket: StockBucket | "ALL";
  onSelectBucket: (b: StockBucket | "ALL") => void;
}

function StockHealthBar({ row }: { row: StockBalanceRowDto }): ReactElement {
  const pct = row.isExpiredBlocked || row.isRecalledByPrincipal ? 15 : Number(row.freeAvailableBaseQty) > 0 ? 100 : 35;
  const barTone = row.isExpiredBlocked || row.isRecalledByPrincipal ? "bg-destructive" : STOCK_BUCKET_META[row.stockBucket].barClass;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div className={`h-full ${barTone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function SevenBucketStockExplorer({
  data,
  searchQuery,
  viewMode,
  selectedBucket,
  onSelectBucket,
}: SevenBucketStockExplorerProps): ReactElement {
  const [ownership, setOwnership] = useState<"ALL" | "DISTRIBUTOR_OWN" | "COMPANY_DEPOT_CONSIGNMENT">("ALL");
  const [warehouseId, setWarehouseId] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [focusOnly, setFocusOnly] = useState(false);

  const q = searchQuery.trim().toLowerCase();
  const filtered = data.balances.filter((b) => {
    if (ownership !== "ALL" && b.ownershipType !== ownership) return false;
    if (selectedBucket !== "ALL" && b.stockBucket !== selectedBucket) return false;
    if (warehouseId !== "ALL" && b.warehouseId !== warehouseId) return false;
    if (category !== "ALL" && b.categoryName !== category) return false;
    if (focusOnly && !b.isMustSellFocusSku) return false;
    if (!q) return true;
    return (
      b.productName.toLowerCase().includes(q) ||
      b.skuCode.toLowerCase().includes(q) ||
      b.batchLotNumber.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-3 border-t border-border pt-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Live Stock &amp; Warehouse Batches</h2>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {data.bucketSummary.map((b) => {
          const meta = STOCK_BUCKET_META[b.bucket];
          const active = selectedBucket === b.bucket;
          return (
            <button
              key={b.bucket}
              type="button"
              onClick={() => onSelectBucket(active ? "ALL" : b.bucket)}
              className={`rounded-lg border p-2.5 text-left transition ${active ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-muted/40"}`}
            >
              <div className="text-[10px] font-bold uppercase text-muted-foreground">{meta.label}</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-foreground">{formatQtyNum(b.totalBaseQty)}</div>
              <div className="text-[10px] text-muted-foreground">
                {data.permissions.canViewCost ? formatRs(b.totalValueRs) : `${b.rowCount} lots`}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["ALL", "DISTRIBUTOR_OWN", "COMPANY_DEPOT_CONSIGNMENT"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setOwnership(mode)}
              className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${ownership === mode ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card-subtle text-foreground hover:bg-muted"}`}
            >
              {mode === "ALL" ? "All Pools" : mode === "DISTRIBUTOR_OWN" ? "Distributor Own" : "Company Depot"}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFocusOnly((prev) => !prev)}
            className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${focusOnly ? "border-warning bg-warning/15 text-warning" : "border-border bg-card-subtle text-muted-foreground"}`}
          >
            Focus SKUs
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Filter by warehouse" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="rounded border border-input bg-background px-2.5 py-1 text-xs">
            <option value="ALL">All Warehouses</option>
            {data.warehouses.map((w) => <option key={w.id} value={w.id}>{w.warehouseCode} — {w.warehouseName}</option>)}
          </select>
          <select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)} className="rounded border border-input bg-background px-2.5 py-1 text-xs">
            <option value="ALL">All Categories</option>
            {data.categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-6 text-center text-xs text-muted-foreground">
          No warehouse stock batches match the current filters yet.
        </div>
      ) : viewMode === "GRID" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((row) => {
            const meta = STOCK_BUCKET_META[row.stockBucket];
            return (
              <div key={row.id} className="rounded-lg border border-border bg-card p-3 space-y-2.5 text-xs">
                <div className="flex items-start gap-2.5">
                  {row.imageUrl ? (
                    <Image unoptimized src={buildMediaViewUrl(row.imageUrl)} alt={row.productName} width={44} height={44} className="h-11 w-11 shrink-0 rounded border border-border object-cover" />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-border bg-muted font-mono text-[11px] font-bold text-muted-foreground">
                      {row.skuCode.slice(-4)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-foreground">{row.productName}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">{row.skuCode} · {row.batchLotNumber}</div>
                  </div>
                </div>
                <StockHealthBar row={row} />
                <div className="flex items-center justify-between font-mono">
                  <span className="font-bold text-foreground">{row.formattedBreakdown}</span>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>{meta.label}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{row.warehouseName}{row.binCode ? ` · ${row.binCode}` : ""}</span>
                  <span>{row.expiryDate ? `Exp ${row.expiryDate}` : "No Expiry"}</span>
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2 font-mono text-[11px]">
                  <span>MRP {formatRs(row.printedMrpPrice)}</span>
                  <span className="font-semibold text-foreground">{data.permissions.canViewCost ? formatRs(row.stockValueRs) : `Free: ${formatQtyNum(row.freeAvailableBaseQty)}`}</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Product &amp; SKU</th>
                <th className="px-3 py-2">Warehouse / Bin</th>
                <th className="px-3 py-2">Batch / Expiry</th>
                <th className="px-3 py-2">Bucket / Pool</th>
                <th className="px-3 py-2 text-right">Pack Breakdown</th>
                <th className="px-3 py-2 text-right">Free / Locked</th>
                <th className="px-3 py-2 text-right">{data.permissions.canViewCost ? "Value" : "MRP"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-muted/30">
                  <td className="px-3 py-2"><div className="font-semibold text-foreground">{row.productName}</div><div className="font-mono text-[11px] text-muted-foreground">{row.skuCode}</div></td>
                  <td className="px-3 py-2"><div>{row.warehouseName}</div><div className="font-mono text-[11px] text-muted-foreground">{row.binCode ?? "Unbinned"}</div></td>
                  <td className="px-3 py-2 font-mono"><div>{row.batchLotNumber}</div><div className="text-[11px] text-muted-foreground">{row.expiryDate ?? "—"}</div></td>
                  <td className="px-3 py-2"><span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${STOCK_BUCKET_META[row.stockBucket].badgeClass}`}>{STOCK_BUCKET_META[row.stockBucket].label}</span></td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">{row.formattedBreakdown}</td>
                  <td className="px-3 py-2 text-right font-mono">{formatQtyNum(row.freeAvailableBaseQty)} / {formatQtyNum(row.activeReservedBaseQty)}</td>
                  <td className="px-3 py-2 text-right font-mono">{data.permissions.canViewCost ? formatRs(row.stockValueRs) : formatRs(row.printedMrpPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
