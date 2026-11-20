"use client";

import Image from "next/image";
import type { ReactElement } from "react";
import type { StorefrontProductDto } from "@/lib/company/inventory/inventory-types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatRs } from "./inventory-format";

interface StorefrontProductListProps {
  products: StorefrontProductDto[];
  canManage: boolean;
  canViewWholesale: boolean;
  onOpenProduct: (p: StorefrontProductDto) => void;
  onEditProduct: (p: StorefrontProductDto) => void;
  onAddBatch: (p: StorefrontProductDto) => void;
}

export function StorefrontProductList({
  products,
  canManage,
  canViewWholesale,
  onOpenProduct,
  onEditProduct,
  onAddBatch,
}: StorefrontProductListProps): ReactElement {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-sm">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-border-subtle bg-background/60 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-4 py-3">Product</th>
            <th className="px-4 py-3">Category / Brand</th>
            <th className="px-4 py-3">Stock</th>
            <th className="px-4 py-3">Expiry &amp; Batches</th>
            <th className="px-4 py-3 text-right">Price</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {products.map((p) => {
            const outOfStock = Number(p.totalSaleableQty) <= 0;
            return (
              <tr key={p.id} className="transition hover:bg-background/50">
                <td className="px-4 py-3">
                  <button type="button" onClick={() => onOpenProduct(p)} className="flex items-center gap-3 text-left">
                    {p.imageUrl ? (
                      <Image unoptimized src={buildMediaViewUrl(p.imageUrl)} alt={p.productName} width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl border border-border-subtle object-cover" />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted font-mono text-[11px] font-bold text-muted-foreground">
                        {p.skuCode.slice(-4)}
                      </div>
                    )}
                    <div>
                      <div className="font-semibold text-foreground hover:text-primary">{p.productName}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {p.skuCode}{p.primaryBarcode ? ` · ${p.primaryBarcode}` : ""}
                      </div>
                    </div>
                  </button>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  <div className="font-medium text-foreground">{p.categoryName ?? "General"}</div>
                  <div className="text-[11px]">{p.brandDivisionName ?? "All Brands"}</div>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${outOfStock ? "bg-destructive-subtle text-destructive" : "bg-success-subtle text-success"}`}>
                    {p.formattedStock}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {p.expiredCount > 0 ? (
                    <span className="rounded-full bg-destructive-subtle px-2.5 py-0.5 text-[11px] font-semibold text-destructive">{p.expiredCount} Expired Lot</span>
                  ) : p.shortExpiryCount > 0 ? (
                    <span className="rounded-full bg-warning-subtle px-2.5 py-0.5 text-[11px] font-semibold text-warning">{p.shortExpiryCount} Short Expiry</span>
                  ) : (
                    <span className="text-muted-foreground">{p.activeBatchCount} batch(es)</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {p.clearancePrice ? (
                    <div>
                      <div className="font-bold text-warning">Clr {formatRs(p.clearancePrice)}</div>
                      <div className="text-[11px] text-muted-foreground line-through">{formatRs(p.retailMrpPrice)}</div>
                    </div>
                  ) : (
                    <div>
                      <div className="font-bold text-foreground">{p.retailMrpPrice ? formatRs(p.retailMrpPrice) : "—"}</div>
                      {canViewWholesale && p.wholesalePrice && <div className="text-[11px] text-muted-foreground">WS {formatRs(p.wholesalePrice)}</div>}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-1.5">
                    {canManage && (
                      <>
                        <button type="button" onClick={() => onAddBatch(p)} className="rounded-lg bg-muted px-2.5 py-1.5 font-semibold text-foreground hover:bg-card-subtle">+ Batch</button>
                        <button type="button" onClick={() => onEditProduct(p)} className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold text-foreground hover:bg-muted">Edit</button>
                      </>
                    )}
                    <button type="button" onClick={() => onOpenProduct(p)} className="rounded-lg bg-primary-subtle px-2.5 py-1.5 font-semibold text-primary hover:opacity-90">Manage</button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
