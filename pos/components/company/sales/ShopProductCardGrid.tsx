"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import type { SalesCatalogProductDto, SalesWarehouseDto, UomLevel } from "@/lib/company/sales/sales-types";
import { SalesIcon } from "./SalesIcons";
import { ProductPosCard, ProductPosList } from "./ShopProductCards";

export interface CartItemDraft {
  productId: string;
  productName: string;
  skuCode: string;
  orderedUom: UomLevel;
  uomFactor: number;
  orderedQty: number;
  standardUnitPrice: number;
  negotiatedUnitPrice: number;
  floorPrice: number | null;
  readyBaseQty: number;
}

export function ShopProductCardGrid({
  products,
  warehouses,
  selectedWarehouseId,
  lockedVanWarehouseId,
  isWalkIn,
  cartByProductId,
  onChangeWarehouse,
  onAddToCart,
  onStepCartQty,
}: {
  products: SalesCatalogProductDto[];
  warehouses: SalesWarehouseDto[];
  selectedWarehouseId: string;
  lockedVanWarehouseId: string | null;
  isWalkIn: boolean;
  cartByProductId: Map<string, number>;
  onChangeWarehouse: (warehouseId: string) => void;
  onAddToCart: (product: SalesCatalogProductDto, uom: UomLevel, factor: number) => void;
  onStepCartQty: (productId: string, delta: number) => void;
}): ReactElement {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [shortOnly, setShortOnly] = useState(false);
  const [viewMode, setViewMode] = useState<"GRID" | "LIST">("GRID");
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
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const categories = [...new Set(products.map((p) => p.categoryName).filter((c): c is string => Boolean(c)))].sort();
  const clearanceCount = products.filter((p) => Boolean(p.clearancePrice) || p.shortExpiryDaysLeft !== null).length;
  const q = search.trim().toLowerCase();
  const filtered = products.filter((p) => {
    if (category !== "ALL" && p.categoryName !== category) return false;
    if (shortOnly && !p.clearancePrice && p.shortExpiryDaysLeft === null) return false;
    if (!q) return true;
    return (
      p.productName.toLowerCase().includes(q) ||
      p.skuCode.toLowerCase().includes(q) ||
      (p.primaryBarcode?.toLowerCase().includes(q) ?? false) ||
      p.uoms.some((u) => u.barcodeEanUpc?.toLowerCase().includes(q))
    );
  });

  function handleScanEnter(e: React.KeyboardEvent<HTMLInputElement>): void {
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
    const matchedUom = exact.uoms.find((u) => u.barcodeEanUpc?.toLowerCase() === q);
    onAddToCart(exact, matchedUom?.uomName ?? exact.baseUom, Number(matchedUom?.conversionToBaseQty ?? "1"));
    setSearch("");
    setScanFlash(`Added ${exact.productName}`);
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <SalesIcon name="barcode" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={searchRef}
            aria-label="Scan barcode or search SKU / product"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setScanFlash(null); }}
            onKeyDown={handleScanEnter}
            placeholder="Scan barcode or search product / SKU (Enter adds exact match)..."
            className="w-full rounded-full border border-input bg-card py-2.5 pl-10 pr-14 text-xs text-foreground shadow-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-kbd-border bg-kbd-bg px-1.5 py-0.5 font-mono text-[10px] font-semibold text-kbd-foreground">
            ⌘K
          </kbd>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full border border-input bg-card px-3 py-2 text-xs shadow-sm">
            <span className="h-2 w-2 rounded-full bg-success" />
            <select
              aria-label="Stock source warehouse"
              disabled={Boolean(lockedVanWarehouseId)}
              value={selectedWarehouseId}
              onChange={(e) => onChangeWarehouse(e.target.value)}
              className="bg-transparent font-semibold text-foreground focus:outline-none disabled:opacity-75"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.warehouseName}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center rounded-xl border border-border-subtle bg-card p-1 shadow-sm">
            <button type="button" aria-label="Grid view" onClick={() => setViewMode("GRID")} className={`rounded-lg p-1.5 ${viewMode === "GRID" ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:text-foreground"}`}>
              <SalesIcon name="grid" className="h-3.5 w-3.5" />
            </button>
            <button type="button" aria-label="List view" onClick={() => setViewMode("LIST")} className={`rounded-lg p-1.5 ${viewMode === "LIST" ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:text-foreground"}`}>
              <SalesIcon name="list" className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {scanFlash && (
        <div className="inline-flex items-center gap-1.5 rounded-full border border-success-border bg-success-subtle px-3 py-1 text-[11px] font-semibold text-success">
          <SalesIcon name="check" className="h-3 w-3" />
          {scanFlash}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
        <button
          type="button"
          onClick={() => { setCategory("ALL"); setShortOnly(false); }}
          className={`rounded-full px-3 py-1 transition ${category === "ALL" && !shortOnly ? "bg-foreground text-background shadow-sm" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}
        >
          All ({products.length})
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(category === cat ? "ALL" : cat)}
            className={`rounded-full px-3 py-1 transition ${category === cat ? "bg-foreground text-background shadow-sm" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}
          >
            {cat}
          </button>
        ))}
        {clearanceCount > 0 && (
          <button
            type="button"
            onClick={() => setShortOnly((v) => !v)}
            className={`rounded-full border px-3 py-1 transition ${shortOnly ? "border-warning-border bg-warning-subtle text-warning" : "border-border-subtle bg-card text-warning hover:bg-warning-subtle/60"}`}
          >
            Short Expiry ({clearanceCount})
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center text-xs text-muted-foreground">
          No active products match your filter in this warehouse.
        </div>
      ) : viewMode === "LIST" ? (
        <ProductPosList products={filtered} cartByProductId={cartByProductId} onAdd={onAddToCart} onStepQty={onStepCartQty} />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => (
            <ProductPosCard
              key={p.id}
              product={p}
              cartQty={cartByProductId.get(p.id) ?? 0}
              isWalkIn={isWalkIn}
              onAdd={onAddToCart}
              onStepQty={onStepCartQty}
            />
          ))}
        </div>
      )}
    </div>
  );
}
