"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type ReactElement } from "react";
import { ScrollableTabStrip } from "@/components/ui/ScrollableTabStrip";
import type {
  PortalCartPayload,
  PortalCatalogPayload,
  PortalCatalogProductDto,
  PortalUomLevel,
} from "@/lib/portal/portal-types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { toast } from "@/lib/ui/toast";
import { emitPortalCartCount, formatQty, formatRs, portalApi } from "./portal-api";

function PortalProductCard({
  product,
  isB2b,
  busy,
  onAddToCart,
}: {
  product: PortalCatalogProductDto;
  isB2b: boolean;
  busy: boolean;
  onAddToCart: (productId: string, uomLevel: PortalUomLevel, qty: number) => Promise<void>;
}): ReactElement {
  const [selectedUom, setSelectedUom] = useState<PortalUomLevel>(product.baseUom);
  const [qtyStr, setQtyStr] = useState("1");

  const activeOpt =
    product.uomOptions.find((u) => u.uomLevel === selectedUom) ?? product.uomOptions[0];
  const imgUrl = product.imageUrl ? buildMediaViewUrl(product.imageUrl) : "";

  function stepQty(delta: number): void {
    const cur = Math.max(1, Number(qtyStr) || 1);
    setQtyStr(String(Math.max(1, cur + delta)));
  }

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-card p-3.5 shadow-xs">
      <div className="flex gap-3 sm:flex-col">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-border-subtle bg-card-subtle sm:h-40 sm:w-full">
          {imgUrl ? (
            <Image
              src={imgUrl}
              alt={product.productName}
              fill
              unoptimized
              className="object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center font-mono text-xs font-bold text-muted-foreground">
              {product.skuCode.slice(0, 8)}
            </div>
          )}
          <span
            className={`absolute left-2 top-2 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
              product.inStock
                ? "border-success-border bg-success-subtle text-success"
                : "border-destructive-border bg-destructive-subtle text-destructive"
            }`}
          >
            {product.inStock ? `${formatQty(product.saleableBaseQty)} ${product.baseUom}` : "Out of Stock"}
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            <span className="font-mono">{product.skuCode}</span>
            {product.brandName && <span>· {product.brandName}</span>}
            {isB2b && product.hasSpecialRate && (
              <span className="rounded-full border border-primary/30 bg-primary-subtle px-1.5 py-0.5 text-primary">
                Special Rate
              </span>
            )}
          </div>
          <h2 className="line-clamp-2 text-sm font-bold text-foreground">
            {product.productName}
          </h2>
          <div className="flex items-baseline gap-2 pt-0.5">
            <span className="font-mono text-base font-bold text-primary">
              {formatRs(activeOpt.unitPrice)}
            </span>
            <span className="text-[11px] text-muted-foreground">/ {activeOpt.uomLevel.replaceAll("_", " ")}</span>
            {isB2b && Number(product.mrpPrice) > Number(product.unitPrice) && (
              <span className="ml-auto font-mono text-[11px] text-muted-foreground line-through">
                MRP {formatRs(product.mrpPrice)}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-2 border-t border-border-subtle pt-3">
        <div className="flex items-center gap-2">
          {product.uomOptions.length > 1 ? (
            <select
              aria-label={`Unit for ${product.productName}`}
              value={selectedUom}
              onChange={(e) => setSelectedUom(e.target.value as PortalUomLevel)}
              className="min-h-11 md:min-h-9 flex-1 rounded-xl border border-input bg-input-background px-2.5 text-xs font-semibold text-foreground"
            >
              {product.uomOptions.map((u) => (
                <option key={u.uomLevel} value={u.uomLevel}>
                  {u.uomLevel.replaceAll("_", " ")} ({formatQty(u.conversionToBaseQty)}x)
                </option>
              ))}
            </select>
          ) : (
            <span className="flex-1 rounded-xl border border-border-subtle bg-card-subtle px-2.5 py-2 text-xs font-semibold text-muted-foreground">
              {product.baseUom.replaceAll("_", " ")}
            </span>
          )}

          <div className="flex items-center rounded-xl border border-input bg-input-background">
            <button
              type="button"
              aria-label="Decrease quantity"
              onClick={() => stepQty(-1)}
              className="min-h-11 min-w-10 md:min-h-9 md:min-w-8 text-sm font-bold text-foreground"
            >
              −
            </button>
            <input
              aria-label="Quantity"
              type="number"
              inputMode="numeric"
              min="1"
              value={qtyStr}
              onChange={(e) => setQtyStr(e.target.value)}
              className="w-12 bg-transparent text-center font-mono text-xs font-bold text-foreground focus:outline-none"
            />
            <button
              type="button"
              aria-label="Increase quantity"
              onClick={() => stepQty(1)}
              className="min-h-11 min-w-10 md:min-h-9 md:min-w-8 text-sm font-bold text-foreground"
            >
              +
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={!product.inStock || busy}
          onClick={() => void onAddToCart(product.id, selectedUom, Math.max(1, Number(qtyStr) || 1))}
          className="min-h-11 md:min-h-9 w-full rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-45"
        >
          {product.inStock ? "+ Add to Cart" : "Currently Out of Stock"}
        </button>
      </div>
    </article>
  );
}

export function PortalCatalogShell({
  initialData,
}: {
  initialData: PortalCatalogPayload;
}): ReactElement {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [cartCount, setCartCount] = useState(initialData.cartItemCount);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    emitPortalCartCount(cartCount);
  }, [cartCount]);

  const q = search.trim().toLowerCase();
  const visible = initialData.products.filter((p) => {
    if (inStockOnly && !p.inStock) return false;
    if (category !== "ALL" && p.categoryName !== category) return false;
    if (!q) return true;
    return (
      p.productName.toLowerCase().includes(q) ||
      p.skuCode.toLowerCase().includes(q) ||
      (p.brandName?.toLowerCase().includes(q) ?? false)
    );
  });

  async function handleAddToCart(
    productId: string,
    uomLevel: PortalUomLevel,
    qty: number
  ): Promise<void> {
    setBusyId(productId);
    try {
      const updated = await portalApi<PortalCartPayload>("/api/portal/cart", {
        method: "PUT",
        body: JSON.stringify({ productId, uomLevel, qty, mode: "INCREMENT" }),
      });
      setCartCount(updated.itemCount);
      toast.success("Added to your cart.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add item.");
    } finally {
      setBusyId(null);
    }
  }

  const c = initialData.customer;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
              {c.isB2b ? "B2B Trade Catalog" : "Online Storefront"}
            </h1>
            <span className="rounded-full border border-primary/30 bg-primary-subtle px-2.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
              {c.isB2b ? c.buyerTier.replaceAll("_", " ") : "MRP Pricing"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {c.shopOrBuyerName} · {initialData.products.length} catalog items
            {c.isB2b && c.allowCreditBilling
              ? ` · Available Credit: ${formatRs(c.availableCreditAmount)}`
              : ""}
          </p>
        </div>

        <Link
          href="/portal/cart"
          className="inline-flex min-h-11 md:min-h-9 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          <span>View Cart</span>
          <span className="rounded-full bg-background/20 px-2 py-0.5 font-mono text-[11px] font-bold">
            {cartCount}
          </span>
        </Link>
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <input
          type="search"
          enterKeyHint="search"
          aria-label="Search catalog"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search product name, SKU, or brand..."
          className="min-h-11 md:min-h-9 flex-1 rounded-xl border border-input bg-input-background px-3.5 text-xs text-foreground"
        />
        <label className="inline-flex min-h-11 md:min-h-9 items-center gap-2 rounded-xl border border-border bg-card px-3.5 text-xs font-semibold text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          <span>In Stock Only</span>
        </label>
      </div>

      {initialData.categories.length > 0 && (
        <ScrollableTabStrip
          ariaLabel="Product categories"
          activeId={category}
          onSelect={setCategory}
          tabs={[
            { id: "ALL", label: "All Products", count: initialData.products.length },
            ...initialData.categories.map((cat) => ({
              id: cat,
              label: cat,
              count: initialData.products.filter((p) => p.categoryName === cat).length,
            })),
          ]}
        />
      )}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center">
          <p className="text-sm font-bold text-foreground">No matching products found</p>
          <p className="mt-1 text-xs text-muted-foreground">Try clearing your search or category filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((product) => (
            <PortalProductCard
              key={product.id}
              product={product}
              isB2b={c.isB2b}
              busy={busyId === product.id}
              onAddToCart={handleAddToCart}
            />
          ))}
        </div>
      )}
    </section>
  );
}
