"use client";

import Image from "next/image";
import type { ReactElement } from "react";
import type { SalesCatalogProductDto } from "@/lib/company/sales/sales-types";
import { shortUomLabel } from "@/lib/core-engine/uom-engine";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { type CartItemDraft, formatQty, formatRs } from "./sales-format";

export function MobilePosSkuRow({
  product,
  cartLine,
  isWalkIn,
  onAddOne,
  onStepQty,
}: {
  product: SalesCatalogProductDto;
  cartLine: CartItemDraft | undefined;
  isWalkIn: boolean;
  onAddOne: () => void;
  onStepQty: (nextQty: number) => void;
}): ReactElement {
  const readyNum = Number(product.readyBaseQty);
  const qty = cartLine?.orderedQty ?? 0;
  const showMrp = !isWalkIn && Number(product.tierUnitPrice) < Number(product.mrpPrice);
  const expiryTag = product.clearancePrice
    ? "Clearance"
    : product.shortExpiryDaysLeft !== null
      ? `${product.shortExpiryDaysLeft}d left`
      : null;

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-card p-2.5 shadow-xs">
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-border-subtle bg-background">
        {product.imageUrl ? (
          <Image
            src={buildMediaViewUrl(product.imageUrl)}
            alt={product.productName}
            fill
            unoptimized
            sizes="56px"
            className="object-contain p-1"
          />
        ) : (
          <div className="flex h-full items-center justify-center font-mono text-[10px] font-bold text-muted-foreground">
            {product.skuCode.slice(-4)}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-xs font-bold leading-snug text-foreground">
          {product.productName}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className={`font-mono ${readyNum > 0 ? "text-muted-foreground" : "font-semibold text-destructive"}`}>
            {readyNum > 0 ? `${formatQty(readyNum)} ${shortUomLabel(product.baseUom)}` : "Out of stock"}
          </span>
          {expiryTag ? (
            <span className="rounded-full bg-warning-subtle px-1.5 py-0.5 text-[9px] font-bold text-warning">
              {expiryTag}
            </span>
          ) : null}
        </div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="font-mono text-sm font-bold tabular-nums text-foreground">
            {formatRs(product.tierUnitPrice)}
          </span>
          {showMrp ? (
            <span className="font-mono text-[10px] text-muted-foreground line-through">
              {formatRs(product.mrpPrice)}
            </span>
          ) : null}
        </div>
      </div>

      {qty <= 0 ? (
        readyNum > 0 ? (
          <button
            type="button"
            aria-label={`Add ${product.productName}`}
            onClick={onAddOne}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-primary/40 bg-primary-subtle font-mono text-base font-bold text-primary active:bg-primary active:text-primary-foreground"
          >
            +
          </button>
        ) : null
      ) : (
        <div className="flex shrink-0 items-center gap-1 rounded-xl border border-primary/40 bg-primary-subtle p-0.5">
          <button
            type="button"
            aria-label={`Decrease ${product.productName}`}
            onClick={() => onStepQty(qty - 1)}
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg bg-card font-mono text-base font-bold text-foreground shadow-xs"
          >
            −
          </button>
          <span className="min-w-7 text-center font-mono text-xs font-bold tabular-nums text-primary">
            {qty}
          </span>
          <button
            type="button"
            disabled={readyNum <= 0 || qty >= readyNum}
            aria-label={`Increase ${product.productName}`}
            onClick={onAddOne}
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg bg-primary font-mono text-base font-bold text-primary-foreground shadow-xs disabled:opacity-40"
          >
            +
          </button>
        </div>
      )}
    </div>
  );
}
