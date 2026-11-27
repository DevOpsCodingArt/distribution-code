"use client";

import Image from "next/image";
import type { ReactElement } from "react";
import type { StorefrontProductDto } from "@/lib/company/inventory/inventory-types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatRs } from "./inventory-format";

interface StorefrontProductCardProps {
  product: StorefrontProductDto;
  canManage: boolean;
  canViewWholesale: boolean;
  onOpenProduct: (p: StorefrontProductDto) => void;
  onEditProduct: (p: StorefrontProductDto) => void;
  onAddBatch: (p: StorefrontProductDto) => void;
}

function getCardMeta(product: StorefrontProductDto, canViewWholesale: boolean) {
  const outOfStock = Number(product.totalSaleableQty) <= 0;
  const hasClearance = Boolean(
    product.clearancePrice && product.retailMrpPrice && Number(product.clearancePrice) < Number(product.retailMrpPrice)
  );
  let badge: { text: string; cls: string; dot: string } | null = null;
  if (product.expiredCount > 0) {
    badge = { text: "Expired Lot", cls: "bg-destructive-subtle text-destructive border-destructive-border", dot: "bg-destructive" };
  } else if (product.shortExpiryCount > 0) {
    const suffix = product.earliestDaysUntilExpiry !== null ? ` · ${product.earliestDaysUntilExpiry}d left` : "";
    badge = { text: `Short Expiry${suffix}`, cls: "bg-warning-subtle text-warning border-warning-border", dot: "bg-warning" };
  } else if (outOfStock) {
    badge = { text: "Out of Stock", cls: "bg-destructive-subtle text-destructive border-destructive-border", dot: "bg-destructive" };
  }
  const eyebrowBase = [product.brandDivisionName, product.categoryName].filter(Boolean).join(" · ") || "General Catalog";
  const lotText = product.activeBatchCount > 0
    ? `${product.activeBatchCount} active supply lot${product.activeBatchCount > 1 ? "s" : ""}`
    : "No stock received yet";
  const shortQtySum = product.batches
    .filter((b) => b.expiryTier === "SHORT" && b.stockBucket === "SALEABLE")
    .reduce((acc, b) => acc + Number(b.freeAvailableBaseQty), 0);
  const shortNote = shortQtySum > 0 && product.activeBatchCount > 1 ? ` · ${shortQtySum} short exp` : "";
  const wsSuffix = canViewWholesale && product.wholesalePrice ? ` · WS ${formatRs(product.wholesalePrice)}` : "";

  return {
    badge,
    hasClearance,
    eyebrow: product.isActive ? eyebrowBase : `${eyebrowBase} · Draft`,
    codeLine: product.primaryBarcode ? `${product.skuCode} · ${product.primaryBarcode}` : product.skuCode,
    stockColor: outOfStock ? "text-destructive" : product.shortExpiryCount > 0 ? "text-warning" : "text-success",
    stockDot: outOfStock ? "bg-destructive" : product.shortExpiryCount > 0 ? "bg-warning" : "bg-success",
    manageCls: product.shortExpiryCount > 0 ? "bg-warning-subtle text-warning" : "bg-primary-subtle text-primary",
    manageLabel: product.shortExpiryCount > 0 ? "Clearance" : "Manage",
    subtitle: `${lotText}${shortNote}${wsSuffix}`,
  };
}

function CardThumbnail({ product }: { product: StorefrontProductDto }): ReactElement {
  if (product.imageUrl) {
    return <Image unoptimized src={buildMediaViewUrl(product.imageUrl)} alt={product.productName} fill className="object-contain p-3 transition-transform duration-300 group-hover:scale-105" />;
  }
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 text-muted-foreground transition-transform duration-300 group-hover:scale-105">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-card-subtle font-mono text-sm font-bold text-foreground">{product.skuCode.slice(-4)}</div>
      <span className="text-[11px] font-medium">No photo</span>
    </div>
  );
}

export function StorefrontProductCard({
  product,
  canManage,
  canViewWholesale,
  onOpenProduct,
  onEditProduct,
  onAddBatch,
}: StorefrontProductCardProps): ReactElement {
  const m = getCardMeta(product, canViewWholesale);

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-border-subtle bg-card p-4 shadow-sm transition-shadow duration-200 hover:shadow-md">
      <div>
        <div className="relative mb-4 aspect-[4/3] w-full overflow-hidden rounded-xl border border-border-subtle/70 bg-background/70">
          <button type="button" onClick={() => onOpenProduct(product)} className="relative flex h-full w-full items-center justify-center p-3 text-left">
            <CardThumbnail product={product} />
          </button>
          {m.badge && (
            <span className={`pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-sm ${m.badge.cls}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${m.badge.dot}`} />
              {m.badge.text}
            </span>
          )}
          {canManage && (
            <button type="button" onClick={() => onEditProduct(product)} aria-label={`Edit ${product.productName}`} className="absolute right-2.5 top-2.5 rounded-full border border-border bg-card/90 px-2.5 py-1 text-[11px] font-semibold text-foreground opacity-0 shadow-sm transition hover:bg-card group-hover:opacity-100 focus:opacity-100">Edit</button>
          )}
        </div>

        <button type="button" onClick={() => onOpenProduct(product)} className="w-full space-y-1 text-left">
          <div className="truncate text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{m.eyebrow}</div>
          <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">{product.productName}</h2>
          <p className="truncate font-mono text-[11px] text-muted-foreground">{m.codeLine}</p>
        </button>
      </div>

      <div className="mt-4 space-y-3 pt-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums">
            {m.hasClearance ? (
              <>
                <span className="text-base font-bold text-warning">{formatRs(product.clearancePrice)}</span>
                <span className="text-xs text-muted-foreground line-through">{formatRs(product.retailMrpPrice)}</span>
              </>
            ) : (
              <span className="text-base font-bold text-foreground">{product.retailMrpPrice ? formatRs(product.retailMrpPrice) : "Set Price"}</span>
            )}
          </div>
          <span className={`inline-flex items-center gap-1.5 text-xs font-medium tabular-nums ${m.stockColor}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${m.stockDot}`} />
            {product.formattedStock}
          </span>
        </div>

        <p className="text-[11px] text-muted-foreground">{m.subtitle}</p>
        <div className="flex items-center gap-2 pt-0.5">
          {canManage && <button type="button" onClick={() => onAddBatch(product)} className="flex-1 rounded-xl bg-muted px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-card-subtle">+ Batch</button>}
          <button type="button" onClick={() => onOpenProduct(product)} className={`rounded-xl px-3 py-2 text-xs font-semibold transition hover:opacity-90 ${m.manageCls} ${canManage ? "" : "flex-1"}`}>{m.manageLabel}</button>
        </div>
      </div>
    </article>
  );
}
