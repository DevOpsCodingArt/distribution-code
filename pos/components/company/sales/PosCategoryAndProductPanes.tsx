"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactElement } from "react";
import type { SalesCatalogProductDto, UomLevel } from "@/lib/company/sales/sales-types";
import { shortUomLabel } from "@/lib/core-engine/uom-engine";
import { subscribeNativeBarcodeScan } from "@/lib/native/native-bridge";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatQty, formatRs } from "./sales-format";
import { SalesIcon } from "./SalesIcons";

function getQuickAddCls(cartQty: number, selected: boolean): string {
  if (cartQty > 0) return selected ? "bg-primary-foreground text-primary" : "bg-primary text-primary-foreground";
  if (selected) return "bg-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/30";
  return "border border-border bg-background text-foreground hover:border-primary hover:text-primary";
}

function ProductRowMetaBadges({
  product,
  selected,
  isWalkIn,
}: {
  product: SalesCatalogProductDto;
  selected: boolean;
  isWalkIn: boolean;
}): ReactElement {
  const showMrp = !isWalkIn && Number(product.tierUnitPrice) < Number(product.mrpPrice);
  const badgeTone = selected ? "bg-primary-foreground/20 text-primary-foreground" : "bg-warning-subtle text-warning";
  const expiryTag = product.clearancePrice ? "Clearance" : product.shortExpiryDaysLeft !== null ? `${product.shortExpiryDaysLeft}d` : null;

  return (
    <div className="flex items-center gap-1.5">
      {showMrp && (
        <span className={`font-mono text-[10px] line-through ${selected ? "text-primary-foreground/65" : "text-muted-foreground"}`}>
          {formatRs(product.mrpPrice)}
        </span>
      )}
      {expiryTag && <span className={`rounded px-1.5 py-0.2 text-[9px] font-bold ${badgeTone}`}>{expiryTag}</span>}
    </div>
  );
}

function ProductStreamRow({
  product,
  selected,
  cartQty,
  isWalkIn,
  onSelect,
  onQuickAdd,
}: {
  product: SalesCatalogProductDto;
  selected: boolean;
  cartQty: number;
  isWalkIn: boolean;
  onSelect: () => void;
  onQuickAdd: () => void;
}): ReactElement {
  const readyNum = Number(product.readyBaseQty);
  const outOfStock = readyNum <= 0;
  const lockedNum = Number(product.lockedBaseQty);
  const stockMeta = !outOfStock ? `${formatQty(readyNum)} ${shortUomLabel(product.baseUom)} ready` : "Out of stock";
  const subTone = selected ? "text-primary-foreground/80" : !outOfStock ? "text-muted-foreground" : "text-destructive";
  const thumbBorder = selected ? "border-primary-foreground/30 bg-primary-foreground/10" : "border-border-subtle bg-background";

  return (
    <div className={`group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 shadow-card transition ${outOfStock ? "border-border-subtle bg-card/70 text-foreground opacity-65" : selected ? "border-primary bg-primary text-primary-foreground shadow-elevated" : "border-border bg-card text-foreground hover:border-primary/45 hover:shadow-sm"}`}>
      <button
        type="button"
        disabled={outOfStock}
        onClick={outOfStock ? undefined : onSelect}
        onDoubleClick={outOfStock ? undefined : onQuickAdd}
        className={`flex min-w-0 flex-1 items-center gap-3 text-left ${outOfStock ? "cursor-not-allowed" : "cursor-pointer"}`}
      >
        <div className={`relative h-12 w-16 shrink-0 overflow-hidden rounded-lg border ${thumbBorder}`}>
          {product.imageUrl ? (
            <Image src={buildMediaViewUrl(product.imageUrl)} alt={product.productName} fill unoptimized sizes="64px" className="object-contain p-1" />
          ) : (
            <div className={`flex h-full items-center justify-center font-mono text-[10px] font-bold ${selected ? "text-primary-foreground" : "text-muted-foreground"}`}>
              {product.skuCode.slice(-4)}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-xs font-bold leading-snug">{product.productName}</p>
            <span className="shrink-0 font-mono text-xs font-bold tabular-nums">{formatRs(product.tierUnitPrice)}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
            <span className={`truncate font-mono ${subTone}`}>
              {product.skuCode} · {stockMeta}{lockedNum > 0 ? ` · ${formatQty(lockedNum)} locked` : ""}
            </span>
            <ProductRowMetaBadges product={product} selected={selected} isWalkIn={isWalkIn} />
          </div>
        </div>
      </button>

      {!outOfStock ? (
        <button
          type="button"
          aria-label={`Quick add ${product.productName}`}
          onClick={onQuickAdd}
          className={`flex h-7 min-w-[1.75rem] shrink-0 items-center justify-center rounded-lg px-1.5 font-mono text-xs font-bold transition ${getQuickAddCls(cartQty, selected)}`}
        >
          {cartQty > 0 ? `×${cartQty}` : "+"}
        </button>
      ) : null}
    </div>
  );
}

export function PosCategoryAndProductPanes({
  products,
  selectedProductId,
  cartByProductId,
  isWalkIn,
  onSelectProduct,
  onQuickAddProduct,
}: {
  products: SalesCatalogProductDto[];
  selectedProductId: string | null;
  cartByProductId: Map<string, number>;
  isWalkIn: boolean;
  onSelectProduct: (product: SalesCatalogProductDto) => void;
  onQuickAddProduct: (product: SalesCatalogProductDto, uom: UomLevel, factor: number) => void;
}): ReactElement {
  const [category, setCategory] = useState("ALL");
  const [search, setSearch] = useState("");
  const [scanFlash, setScanFlash] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    const unsubScan = subscribeNativeBarcodeScan((code) => {
      setSearch(code);
      searchRef.current?.focus();
    });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      unsubScan();
    };
  }, []);

  const categories = [...new Set(products.map((p) => p.categoryName).filter((c): c is string => Boolean(c)))].sort();
  const shortCount = products.filter((p) => Boolean(p.clearancePrice) || p.shortExpiryDaysLeft !== null).length;
  const q = search.trim().toLowerCase();

  const filtered = products.filter((p) => {
    if (category === "SHORT_EXP" && !p.clearancePrice && p.shortExpiryDaysLeft === null) return false;
    if (category !== "ALL" && category !== "SHORT_EXP" && p.categoryName !== category) return false;
    if (!q) return true;
    return (
      p.productName.toLowerCase().includes(q) ||
      p.skuCode.toLowerCase().includes(q) ||
      (p.primaryBarcode?.toLowerCase().includes(q) ?? false) ||
      p.uoms.some((u) => u.barcodeEanUpc?.toLowerCase().includes(q))
    );
  });

  function pickCategory(next: string): void {
    setCategory(next);
  }

  function handleSearchEnter(e: React.KeyboardEvent<HTMLInputElement>): void {
    if (e.key !== "Enter" || !q) return;
    const exact =
      products.find(
        (p) =>
          p.skuCode.toLowerCase() === q ||
          p.primaryBarcode?.toLowerCase() === q ||
          p.uoms.some((u) => u.barcodeEanUpc?.toLowerCase() === q)
      ) ?? (filtered.length === 1 ? filtered[0] : null);
    if (!exact) return;
    e.preventDefault();
    if (Number(exact.readyBaseQty) <= 0) {
      setScanFlash(`Out of stock: ${exact.productName}`);
      return;
    }
    const matchedUom = exact.uoms.find((u) => u.barcodeEanUpc?.toLowerCase() === q);
    onQuickAddProduct(exact, matchedUom?.uomName ?? exact.baseUom, Number(matchedUom?.conversionToBaseQty ?? "1"));
    setSearch("");
    setScanFlash(`Added ${exact.productName}`);
  }

  const catList: Array<{ id: string; label: string; count: number }> = [
    { id: "ALL", label: "All Items", count: products.length },
    ...categories.map((c) => ({ id: c, label: c, count: products.filter((p) => p.categoryName === c).length })),
    ...(shortCount > 0 ? [{ id: "SHORT_EXP", label: "Short Expiry", count: shortCount }] : []),
  ];

  const activeCategoryTitle = catList.find((c) => c.id === category)?.label ?? "All Items";

  return (
    <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
      {/* Pane 1: Recessed Category Rail */}
      <aside className="flex shrink-0 flex-row gap-1.5 overflow-x-auto border-b border-border bg-surface-recessed p-2 xl:w-48 xl:flex-col xl:overflow-y-auto xl:border-b-0 xl:border-r xl:p-2.5">
        <div className="hidden px-2.5 pb-1.5 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground xl:block">
          Category
        </div>
        <div className="flex flex-row gap-1.5 xl:flex-col">
          {catList.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => pickCategory(c.id)}
                className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                  active ? "bg-primary text-primary-foreground shadow-card" : "text-ink-secondary hover:bg-card hover:text-foreground"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <SalesIcon name={c.id === "SHORT_EXP" ? "clock" : "tag"} className="h-3.5 w-3.5 shrink-0 opacity-85" />
                  <span className="truncate">{c.label}</span>
                </span>
                <span className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-card text-muted-foreground"}`}>{c.count}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Pane 2: Elevated Product Catalog on Canvas */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col border-b border-border bg-background lg:border-b-0 lg:border-r">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-header px-3.5 py-2.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-foreground">
            {activeCategoryTitle} <span className="font-mono text-muted-foreground">({filtered.length})</span>
          </span>
          <div className="relative flex-1 sm:max-w-[240px]">
            <SalesIcon name="barcode" className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              ref={searchRef}
              aria-label="Scan barcode or search product"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setScanFlash(null); }}
              onKeyDown={handleSearchEnter}
              placeholder="Scan barcode / SKU..."
              className="w-full rounded-lg border border-input bg-input-background py-1.5 pl-8 pr-10 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
            />
            <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-kbd-border bg-kbd-bg px-1 py-0.2 font-mono text-[9px] text-kbd-foreground">⌘K</kbd>
          </div>
        </div>

        {scanFlash && (
          <div className="flex items-center gap-1.5 border-b border-success-border bg-success-subtle px-3.5 py-1.5 text-[11px] font-semibold text-success">
            <SalesIcon name="check" className="h-3.5 w-3.5" />
            {scanFlash}
          </div>
        )}

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No active products match this search in the selected warehouse.
            </div>
          ) : (
            filtered.map((p) => (
              <ProductStreamRow
                key={p.id}
                product={p}
                selected={selectedProductId === p.id}
                cartQty={cartByProductId.get(p.id) ?? 0}
                isWalkIn={isWalkIn}
                onSelect={() => onSelectProduct(p)}
                onQuickAdd={() => onQuickAddProduct(p, p.baseUom, 1)}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
