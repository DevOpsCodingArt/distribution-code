"use client";

import Image from "next/image";
import type { ReactElement } from "react";
import type { StorefrontProductDto } from "@/lib/company/inventory/inventory-types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatRs } from "./inventory-format";

interface StorefrontMobileProductCardProps {
  product: StorefrontProductDto;
  canManage: boolean;
  canViewWholesale: boolean;
  onOpenProduct: (p: StorefrontProductDto) => void;
  onEditProduct: (p: StorefrontProductDto) => void;
  onAddBatch: (p: StorefrontProductDto) => void;
}

interface MobileCardMeta {
  hasClearance: boolean;
  stockTone: string;
  stockDot: string;
  expiryBadge: { text: string; cls: string } | null;
  eyebrow: string;
  manageBtnCls: string;
  manageLabel: string;
}

function resolveMobileCardMeta(product: StorefrontProductDto): MobileCardMeta {
  const outOfStock = Number(product.totalSaleableQty) <= 0;
  const shortExp = product.shortExpiryCount > 0;
  const hasClearance = Boolean(
    product.clearancePrice &&
      product.retailMrpPrice &&
      Number(product.clearancePrice) < Number(product.retailMrpPrice)
  );

  let stockTone = "text-success";
  let stockDot = "bg-success";
  if (outOfStock) {
    stockTone = "text-destructive";
    stockDot = "bg-destructive";
  } else if (shortExp) {
    stockTone = "text-warning";
    stockDot = "bg-warning";
  }

  let expiryBadge: { text: string; cls: string } | null = null;
  if (product.expiredCount > 0) {
    expiryBadge = { text: "Expired Lot", cls: "bg-destructive-subtle text-destructive" };
  } else if (shortExp) {
    expiryBadge = {
      text:
        product.earliestDaysUntilExpiry !== null
          ? `Short Exp · ${product.earliestDaysUntilExpiry}d`
          : "Short Exp",
      cls: "bg-warning-subtle text-warning",
    };
  }

  const eyebrow =
    [product.brandDivisionName, product.categoryName].filter(Boolean).join(" · ") ||
    "General Catalog";

  return {
    hasClearance,
    stockTone,
    stockDot,
    expiryBadge,
    eyebrow,
    manageBtnCls: shortExp ? "bg-warning-subtle text-warning" : "bg-primary-subtle text-primary",
    manageLabel: shortExp ? "Clearance" : "Manage",
  };
}

function MobileProductPriceDisplay({
  product,
  hasClearance,
  canViewWholesale,
}: {
  product: StorefrontProductDto;
  hasClearance: boolean;
  canViewWholesale: boolean;
}): ReactElement {
  const primaryPriceLabel = product.retailMrpPrice ? formatRs(product.retailMrpPrice) : "Set Price";
  return (
    <div className="flex items-baseline gap-1.5 tabular-nums">
      {hasClearance ? (
        <>
          <span className="font-mono text-sm font-bold text-warning">
            {formatRs(product.clearancePrice)}
          </span>
          <span className="font-mono text-[11px] text-muted-foreground line-through">
            {formatRs(product.retailMrpPrice)}
          </span>
        </>
      ) : (
        <span className="font-mono text-sm font-bold text-foreground">{primaryPriceLabel}</span>
      )}
      {canViewWholesale && Boolean(product.wholesalePrice) ? (
        <span className="font-mono text-[10px] text-muted-foreground">
          · WS {formatRs(product.wholesalePrice)}
        </span>
      ) : null}
    </div>
  );
}

export function StorefrontMobileProductCard({
  product,
  canManage,
  canViewWholesale,
  onOpenProduct,
  onEditProduct,
  onAddBatch,
}: StorefrontMobileProductCardProps): ReactElement {
  const meta = resolveMobileCardMeta(product);

  return (
    <article className="rounded-2xl border border-border-subtle bg-card p-3 shadow-xs">
      <button
        type="button"
        onClick={() => onOpenProduct(product)}
        className="flex w-full items-start gap-3 text-left"
      >
        <div className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-background">
          {product.imageUrl ? (
            <Image
              unoptimized
              src={buildMediaViewUrl(product.imageUrl)}
              alt={product.productName}
              fill
              sizes="72px"
              className="object-contain p-1.5"
            />
          ) : (
            <span className="font-mono text-xs font-bold text-muted-foreground">
              {product.skuCode.slice(-4)}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="truncate text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {meta.eyebrow}
            </span>
            {meta.expiryBadge ? (
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.expiryBadge.cls}`}>
                {meta.expiryBadge.text}
              </span>
            ) : null}
          </div>

          <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">
            {product.productName}
          </h2>

          <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
            <MobileProductPriceDisplay
              product={product}
              hasClearance={meta.hasClearance}
              canViewWholesale={canViewWholesale}
            />
            <span className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${meta.stockTone}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${meta.stockDot}`} />
              {product.formattedStock}
            </span>
          </div>
        </div>
      </button>

      <div className="mt-2.5 flex items-center gap-2 border-t border-border-subtle pt-2.5">
        {canManage ? (
          <>
            <button
              type="button"
              onClick={() => onAddBatch(product)}
              className="min-h-11 flex-1 rounded-xl bg-muted px-3 text-xs font-semibold text-foreground active:bg-card-subtle"
            >
              + Batch
            </button>
            <button
              type="button"
              onClick={() => onEditProduct(product)}
              className="min-h-11 rounded-xl border border-border bg-card px-3.5 text-xs font-semibold text-foreground active:bg-muted"
            >
              Edit
            </button>
          </>
        ) : null}
        <button
          type="button"
          onClick={() => onOpenProduct(product)}
          className={`min-h-11 rounded-xl px-3.5 text-xs font-semibold ${meta.manageBtnCls} ${canManage ? "" : "flex-1"}`}
        >
          {meta.manageLabel}
        </button>
      </div>
    </article>
  );
}
