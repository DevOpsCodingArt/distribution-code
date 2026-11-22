"use client";

import Image from "next/image";
import { useState, type ReactElement } from "react";
import type { SalesCatalogProductDto, UomLevel } from "@/lib/company/sales/sales-types";
import { shortUomLabel } from "@/lib/core-engine/uom-engine";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatQty, formatRs } from "./sales-format";
import { SalesIcon } from "./SalesIcons";

function getBadgeMeta(product: SalesCatalogProductDto, readyNum: number): { label: string; cls: string; dot: string } | null {
  if (readyNum <= 0) {
    return { label: "Out of Stock", cls: "border-destructive-border bg-destructive-subtle text-destructive", dot: "bg-destructive" };
  }
  if (product.clearancePrice) {
    return { label: `Clearance ${formatRs(product.clearancePrice)}`, cls: "border-warning-border bg-warning-subtle text-warning", dot: "bg-warning" };
  }
  if (product.shortExpiryDaysLeft !== null) {
    return { label: `Short Exp · ${product.shortExpiryDaysLeft}d`, cls: "border-warning-border bg-warning-subtle text-warning", dot: "bg-warning" };
  }
  return null;
}

function ProductCardMedia({
  product,
  badge,
  cartQty,
}: {
  product: SalesCatalogProductDto;
  badge: { label: string; cls: string; dot: string } | null;
  cartQty: number;
}): ReactElement {
  return (
    <div className="relative mb-3 aspect-[4/3] w-full overflow-hidden rounded-xl border border-border-subtle/70 bg-background/70">
      {product.imageUrl ? (
        <Image
          src={buildMediaViewUrl(product.imageUrl)}
          alt={product.productName}
          fill
          unoptimized
          sizes="(max-width: 1024px) 50vw, 25vw"
          className="object-contain p-3 transition-transform duration-200 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-1 text-muted-foreground">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-card-subtle font-mono text-xs font-bold text-foreground">
            {product.skuCode.slice(-4)}
          </span>
        </div>
      )}
      {badge && (
        <span className={`pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
          {badge.label}
        </span>
      )}
      {cartQty > 0 && (
        <span className="pointer-events-none absolute right-2 top-2 flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-primary px-1.5 font-mono text-xs font-bold text-primary-foreground shadow-sm">
          {cartQty}
        </span>
      )}
    </div>
  );
}

function ProductCardFooter({
  product,
  selectedUom,
  factor,
  cartQty,
  onPickUom,
  onAdd,
  onStepQty,
}: {
  product: SalesCatalogProductDto;
  selectedUom: UomLevel;
  factor: number;
  cartQty: number;
  onPickUom: (u: UomLevel) => void;
  onAdd: (product: SalesCatalogProductDto, uom: UomLevel, factor: number) => void;
  onStepQty: (productId: string, delta: number) => void;
}): ReactElement {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-border-subtle px-3.5 py-2">
      <div className="flex flex-wrap items-center gap-1">
        {product.uoms.slice(0, 2).map((u) => (
          <button
            key={u.uomName}
            type="button"
            onClick={() => onPickUom(u.uomName)}
            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
              selectedUom === u.uomName
                ? "border-primary bg-primary-subtle text-primary"
                : "border-border-subtle bg-card-subtle text-muted-foreground hover:text-foreground"
            }`}
          >
            {shortUomLabel(u.uomName)}
            {Number(u.conversionToBaseQty) > 1 ? ` ×${Number(u.conversionToBaseQty)}` : ""}
          </button>
        ))}
      </div>

      {cartQty > 0 ? (
        <div className="flex items-center gap-1 rounded-full bg-primary px-1 py-0.5 text-primary-foreground">
          <button type="button" aria-label={`Decrease ${product.productName}`} onClick={() => onStepQty(product.id, -1)} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-primary-hover">
            <SalesIcon name="minus" className="h-3 w-3" />
          </button>
          <span className="min-w-[1.25rem] text-center font-mono text-xs font-bold">{cartQty}</span>
          <button type="button" aria-label={`Increase ${product.productName}`} onClick={() => onStepQty(product.id, 1)} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-primary-hover">
            <SalesIcon name="plus" className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => onAdd(product, selectedUom, factor)} className="rounded-full bg-primary-subtle px-3 py-1 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground">
          + Add
        </button>
      )}
    </div>
  );
}

export function ProductPosCard({
  product,
  cartQty,
  isWalkIn,
  onAdd,
  onStepQty,
}: {
  product: SalesCatalogProductDto;
  cartQty: number;
  isWalkIn: boolean;
  onAdd: (product: SalesCatalogProductDto, uom: UomLevel, factor: number) => void;
  onStepQty: (productId: string, delta: number) => void;
}): ReactElement {
  const [pickedUom, setPickedUom] = useState<UomLevel | null>(null);
  const selectedUom = pickedUom ?? product.baseUom;
  const activeUom = product.uoms.find((u) => u.uomName === selectedUom) ?? product.uoms[0];
  const factor = Number(activeUom?.conversionToBaseQty ?? "1");
  const readyNum = Number(product.readyBaseQty);
  const lockedNum = Number(product.lockedBaseQty);
  const displayUnitPrice = Number(product.tierUnitPrice) * factor;
  const displayMrp = Number(product.mrpPrice) * factor;
  const badge = getBadgeMeta(product, readyNum);
  const eyebrow = [product.brandName, product.categoryName ?? "General"].filter(Boolean).join(" · ");
  const stockColor = readyNum > 0 ? "text-success" : "text-destructive";
  const stockDot = readyNum > 0 ? "bg-success" : "bg-destructive";

  return (
    <article className={`group flex flex-col justify-between overflow-hidden rounded-2xl border bg-card shadow-sm transition-shadow duration-150 hover:shadow-md ${cartQty > 0 ? "border-primary ring-1 ring-primary/30" : "border-border-subtle"}`}>
      <button type="button" onClick={() => onAdd(product, selectedUom, factor)} className="flex flex-1 flex-col p-3.5 text-left">
        <ProductCardMedia product={product} badge={badge} cartQty={cartQty} />
        <p className="truncate text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{eyebrow}</p>
        <h3 className="mt-0.5 line-clamp-2 min-h-[2.25rem] text-xs font-semibold leading-snug text-foreground group-hover:text-primary">
          {product.productName}
        </h3>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="font-mono text-sm font-bold text-foreground">{formatRs(displayUnitPrice)}</span>
            {!isWalkIn && displayUnitPrice < displayMrp && (
              <span className="font-mono text-[11px] text-muted-foreground line-through">{formatRs(displayMrp)}</span>
            )}
          </div>
          <span className={`inline-flex items-center gap-1 font-mono text-[11px] font-medium ${stockColor}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${stockDot}`} />
            {formatQty(readyNum)}
          </span>
        </div>
        {lockedNum > 0 && (
          <p className="mt-0.5 font-mono text-[10px] text-warning">{formatQty(lockedNum)} {shortUomLabel(product.baseUom)} soft-locked</p>
        )}
      </button>

      <ProductCardFooter
        product={product}
        selectedUom={selectedUom}
        factor={factor}
        cartQty={cartQty}
        onPickUom={setPickedUom}
        onAdd={onAdd}
        onStepQty={onStepQty}
      />
    </article>
  );
}

export function ProductPosList({
  products,
  cartByProductId,
  onAdd,
  onStepQty,
}: {
  products: SalesCatalogProductDto[];
  cartByProductId: Map<string, number>;
  onAdd: (product: SalesCatalogProductDto, uom: UomLevel, factor: number) => void;
  onStepQty: (productId: string, delta: number) => void;
}): ReactElement {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-sm">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-border-subtle bg-background/60 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-3.5 py-2.5">Product / SKU</th>
            <th className="px-3.5 py-2.5 text-right">Stock</th>
            <th className="px-3.5 py-2.5 text-right">Rate</th>
            <th className="px-3.5 py-2.5 text-right">Qty</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {products.map((p) => {
            const qty = cartByProductId.get(p.id) ?? 0;
            const readyNum = Number(p.readyBaseQty);
            return (
              <tr key={p.id} className={qty > 0 ? "bg-primary-subtle/30" : "hover:bg-background/50"}>
                <td className="px-3.5 py-2.5">
                  <div className="font-semibold text-foreground">{p.productName}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">{p.skuCode} · {p.categoryName ?? "General"}</div>
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                  <span className={readyNum > 0 ? "text-success" : "text-destructive"}>{formatQty(readyNum)}</span>
                  <span className="ml-1 text-muted-foreground">{shortUomLabel(p.baseUom)}</span>
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono font-bold tabular-nums text-foreground">{formatRs(p.tierUnitPrice)}</td>
                <td className="px-3.5 py-2.5 text-right">
                  {qty > 0 ? (
                    <div className="inline-flex items-center gap-1 rounded-full bg-primary px-1 py-0.5 text-primary-foreground">
                      <button type="button" aria-label={`Decrease ${p.productName}`} onClick={() => onStepQty(p.id, -1)} className="flex h-6 w-6 items-center justify-center rounded-full"><SalesIcon name="minus" className="h-3 w-3" /></button>
                      <span className="min-w-[1.25rem] text-center font-mono text-xs font-bold">{qty}</span>
                      <button type="button" aria-label={`Increase ${p.productName}`} onClick={() => onStepQty(p.id, 1)} className="flex h-6 w-6 items-center justify-center rounded-full"><SalesIcon name="plus" className="h-3 w-3" /></button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => onAdd(p, p.baseUom, 1)} className="rounded-full bg-primary-subtle px-3 py-1 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground">
                      + Add
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
