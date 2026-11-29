"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import type { StorefrontPayloadDto, StorefrontProductDto } from "@/lib/company/inventory/inventory-types";
import { subscribeNativeBarcodeScan } from "@/lib/native/native-bridge";
import { runStorefrontAction, storefrontApi } from "./inventory-format";
import { ProductFormDrawer } from "./ProductFormDrawer";
import { ProductQuickViewDrawer } from "./ProductQuickViewDrawer";
import { ReceiveBatchDrawer } from "./ReceiveBatchDrawer";
import {
  type ExpiryFilterMode,
  type StockFilterMode,
  StorefrontHeaderAndMetrics,
} from "./StorefrontHeaderAndMetrics";
import { StorefrontMobileProductCard } from "./StorefrontMobileProductCard";
import { StorefrontProductCard } from "./StorefrontProductCard";
import { StorefrontProductList } from "./StorefrontProductList";
import { WarehouseCreateModal, type WarehouseDraftInput } from "./WarehouseCreateModal";

const PAGE_SIZE = 12;

function filterStorefrontProducts(
  products: StorefrontProductDto[],
  opts: {
    searchQuery: string;
    selectedCategory: string;
    stockFilter: StockFilterMode;
    expiryFilter: ExpiryFilterMode;
  }
): StorefrontProductDto[] {
  const q = opts.searchQuery.trim().toLowerCase();
  return products.filter((p) => {
    if (opts.selectedCategory !== "ALL" && p.categoryName !== opts.selectedCategory) return false;
    const qty = Number(p.totalSaleableQty);
    if (opts.stockFilter === "IN_STOCK" && qty <= 0) return false;
    if (opts.stockFilter === "OUT_OF_STOCK" && qty > 0) return false;
    if (opts.expiryFilter === "SHORT" && p.shortExpiryCount === 0) return false;
    if (opts.expiryFilter === "EXPIRED" && p.expiredCount === 0) return false;
    if (opts.expiryFilter === "LONG" && !p.batches.some((b) => b.expiryTier === "LONG")) return false;
    if (!q) return true;
    return (
      p.productName.toLowerCase().includes(q) ||
      p.skuCode.toLowerCase().includes(q) ||
      (p.primaryBarcode?.toLowerCase().includes(q) ?? false) ||
      (p.categoryName?.toLowerCase().includes(q) ?? false) ||
      p.uoms.some((u) => u.barcodeEanUpc?.toLowerCase().includes(q)) ||
      p.batches.some((b) => b.batchLotNumber.toLowerCase().includes(q))
    );
  });
}

function StorefrontCatalogContent({
  filteredCount,
  pageItems,
  viewMode,
  canManage,
  canViewWholesale,
  hasActiveFilters,
  onResetFilters,
  onAddProduct,
  onOpenProduct,
  onEditProduct,
  onAddBatch,
}: {
  filteredCount: number;
  pageItems: StorefrontProductDto[];
  viewMode: "GRID" | "LIST";
  canManage: boolean;
  canViewWholesale: boolean;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  onAddProduct: () => void;
  onOpenProduct: (p: StorefrontProductDto) => void;
  onEditProduct: (p: StorefrontProductDto) => void;
  onAddBatch: (p: StorefrontProductDto) => void;
}): ReactElement {
  if (filteredCount === 0) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-card p-12 text-center shadow-sm">
        <h2 className="text-base font-bold text-foreground">No products match your filters</h2>
        <p className="mt-1 text-xs text-muted-foreground">Try clearing your search, switching categories, or adding your first product.</p>
        <div className="mt-4 flex justify-center gap-2">
          {hasActiveFilters && <button type="button" onClick={onResetFilters} className="rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold hover:bg-card-subtle">Reset Filters</button>}
          {canManage && <button type="button" onClick={onAddProduct} className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover">+ Add Product</button>}
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="space-y-2.5 md:hidden">
        {pageItems.map((p) => (
          <StorefrontMobileProductCard
            key={p.id}
            product={p}
            canManage={canManage}
            canViewWholesale={canViewWholesale}
            onOpenProduct={onOpenProduct}
            onEditProduct={onEditProduct}
            onAddBatch={onAddBatch}
          />
        ))}
      </div>

      <div className="hidden md:block">
        {viewMode === "LIST" ? (
          <StorefrontProductList products={pageItems} canManage={canManage} canViewWholesale={canViewWholesale} onOpenProduct={onOpenProduct} onEditProduct={onEditProduct} onAddBatch={onAddBatch} />
        ) : (
          <div className="grid grid-cols-2 gap-6 lg:grid-cols-3 xl:grid-cols-4">
            {pageItems.map((p) => (
              <StorefrontProductCard key={p.id} product={p} canManage={canManage} canViewWholesale={canViewWholesale} onOpenProduct={onOpenProduct} onEditProduct={onEditProduct} onAddBatch={onAddBatch} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function StorefrontInventoryShell({
  initialData,
  initialExpiry = "ALL",
  initialStock = "ALL",
}: {
  initialData: StorefrontPayloadDto;
  initialExpiry?: ExpiryFilterMode;
  initialStock?: StockFilterMode;
}): ReactElement {
  const { data, setData } = useWorkspaceQuery({
    apiUrl: ROUTE_API_PREFETCH_MAP["/company/inventory"],
    initialData,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [stockFilter, setStockFilter] = useState<StockFilterMode>(initialStock);
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilterMode>(initialExpiry);
  const [viewMode, setViewMode] = useState<"GRID" | "LIST">("GRID");
  const [page, setPage] = useState(1);
  const [productDrawer, setProductDrawer] = useState<{ open: boolean; editing: StorefrontProductDto | null }>({ open: false, editing: null });
  const [batchDrawer, setBatchDrawer] = useState<{ open: boolean; productId: string | null }>({ open: false, productId: null });
  const [whModalOpen, setWhModalOpen] = useState(false);
  const pickersLoadedRef = useRef<boolean>(initialData.suppliers.length > 0);
  const [quickViewProductId, setQuickViewProductId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return subscribeNativeBarcodeScan((code) => {
      setSearchQuery(code);
      setPage(1);
    });
  }, []);

  function openReceiveBatchDrawer(productId: string | null): void {
    setBatchDrawer({ open: true, productId });
    if (!pickersLoadedRef.current) {
      pickersLoadedRef.current = true;
      void storefrontApi<StorefrontPayloadDto>("/api/company/inventory/storefront?tab=PICKERS")
        .then((slice) => {
          setData((prev) => ({ ...prev, warehouses: slice.warehouses, suppliers: slice.suppliers }));
        })
        .catch(() => { });
    }
  }

  async function refreshStorefront(): Promise<void> {
    const fresh = await storefrontApi<StorefrontPayloadDto>("/api/company/inventory/storefront");
    setData(fresh);
  }

  async function handleSaveProduct(payload: Record<string, unknown>, isEdit: boolean): Promise<{ ok: boolean; error?: string }> {
    const res = await runStorefrontAction(setBusy, async () => {
      await storefrontApi("/api/company/inventory/products", { method: isEdit ? "PATCH" : "POST", body: JSON.stringify(payload) });
      await refreshStorefront();
      return isEdit ? "Product updated cleanly." : "Product created & added to catalog.";
    });
    if (res.ok) setProductDrawer({ open: false, editing: null });
    return res;
  }

  async function handleSaveBatch(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    const res = await runStorefrontAction(setBusy, async () => {
      await storefrontApi("/api/company/inventory/batches", { method: "POST", body: JSON.stringify(payload) });
      await refreshStorefront();
      return "Supply batch logged & live stock updated.";
    });
    if (res.ok) setBatchDrawer({ open: false, productId: null });
    return res;
  }

  async function handleQuickWarehouse(input: WarehouseDraftInput): Promise<{ ok: boolean; error?: string }> {
    return runStorefrontAction(setBusy, async () => {
      await storefrontApi("/api/company/inventory/batches", {
        method: "POST",
        body: JSON.stringify({ kind: "QUICK_WAREHOUSE", ...input }),
      });
      await refreshStorefront();
      return `Warehouse "${input.warehouseName}" created.`;
    });
  }

  async function handleRequestWriteOff(batchId: string, writeOffQty: string, reason: string): Promise<void> {
    await runStorefrontAction(setBusy, async () => {
      await storefrontApi("/api/company/inventory/batches", {
        method: "PATCH",
        body: JSON.stringify({ batchId, action: "REQUEST_WRITE_OFF", writeOffQty, reason: reason || null }),
      });
      await refreshStorefront();
      return "Stock write-off submitted to Maker-Checker Approvals.";
    });
  }

  async function handleBlockExpiredBatch(batchId: string): Promise<void> {
    await runStorefrontAction(setBusy, async () => {
      await storefrontApi("/api/company/inventory/batches", { method: "PATCH", body: JSON.stringify({ batchId, action: "BLOCK_EXPIRED" }) });
      await refreshStorefront();
      return "Expired batch moved to Quarantine.";
    });
  }

  async function handleUpdateBatchClearance(batchId: string, clearanceRate: string | null): Promise<void> {
    await runStorefrontAction(setBusy, async () => {
      await storefrontApi("/api/company/inventory/batches", {
        method: "PATCH",
        body: JSON.stringify({ batchId, action: "UPDATE_CLEARANCE_RATE", clearanceRate }),
      });
      await refreshStorefront();
      return clearanceRate ? `Updated batch clearance rate to Rs. ${clearanceRate}.` : "Cleared batch clearance override.";
    });
  }

  async function handleSaveUomOrPrice(payload: Record<string, unknown>, label: string): Promise<{ ok: boolean; error?: string }> {
    return runStorefrontAction(setBusy, async () => {
      await storefrontApi("/api/company/inventory/products", { method: "POST", body: JSON.stringify(payload) });
      await refreshStorefront();
      return label;
    });
  }

  async function handleDeleteUom(uomId: string): Promise<void> {
    await runStorefrontAction(setBusy, async () => {
      await storefrontApi(`/api/company/inventory/products?uomId=${encodeURIComponent(uomId)}`, { method: "DELETE" });
      await refreshStorefront();
      return "Removed pack conversion.";
    });
  }

  const filtered = filterStorefrontProducts(data.products, {
    searchQuery,
    selectedCategory,
    stockFilter,
    expiryFilter,
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const inspectedProduct = data.products.find((p) => p.id === quickViewProductId) ?? null;

  return (
    <div className="space-y-6 pb-8">
      <StorefrontHeaderAndMetrics
        data={data}
        filteredCount={filtered.length}
        searchQuery={searchQuery}
        setSearchQuery={(val) => { setSearchQuery(val); setPage(1); }}
        selectedCategory={selectedCategory}
        setSelectedCategory={(cat) => { setSelectedCategory(cat); setPage(1); }}
        stockFilter={stockFilter}
        setStockFilter={(m) => { setStockFilter(m); setPage(1); }}
        expiryFilter={expiryFilter}
        setExpiryFilter={(m) => { setExpiryFilter(m); setPage(1); }}
        viewMode={viewMode}
        setViewMode={setViewMode}
        onAddProduct={() => setProductDrawer({ open: true, editing: null })}
        onReceiveBatch={() => openReceiveBatchDrawer(null)}
        onCreateWarehouse={() => setWhModalOpen(true)}
      />

      <StorefrontCatalogContent
        filteredCount={filtered.length}
        pageItems={pageItems}
        viewMode={viewMode}
        canManage={data.permissions.canManage}
        canViewWholesale={data.permissions.canViewWholesale}
        hasActiveFilters={Boolean(searchQuery || selectedCategory !== "ALL" || stockFilter !== "ALL" || expiryFilter !== "ALL")}
        onResetFilters={() => { setSearchQuery(""); setSelectedCategory("ALL"); setStockFilter("ALL"); setExpiryFilter("ALL"); setPage(1); }}
        onAddProduct={() => setProductDrawer({ open: true, editing: null })}
        onOpenProduct={(item) => setQuickViewProductId(item.id)}
        onEditProduct={(item) => setProductDrawer({ open: true, editing: item })}
        onAddBatch={(item) => openReceiveBatchDrawer(item.id)}
      />

      {filtered.length > PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs font-medium text-muted-foreground">
          <span>Showing {(safePage - 1) * PAGE_SIZE + 1} to {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} products</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="min-h-11 md:min-h-0 rounded-xl border border-border-subtle bg-card px-3.5 py-1.5 hover:bg-card-subtle disabled:opacity-40">Previous</button>
            <span className="inline-flex min-h-11 md:min-h-0 items-center rounded-xl bg-primary px-3.5 py-1.5 font-semibold text-primary-foreground">{safePage} / {totalPages}</span>
            <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="min-h-11 md:min-h-0 rounded-xl border border-border-subtle bg-card px-3.5 py-1.5 hover:bg-card-subtle disabled:opacity-40">Next</button>
          </div>
        </div>
      )}

      {productDrawer.open && (
        <ProductFormDrawer key={productDrawer.editing?.id ?? "new"} open editing={productDrawer.editing} divisions={data.divisions} categories={data.categories} canViewWholesale={data.permissions.canViewWholesale} busy={busy} onClose={() => setProductDrawer({ open: false, editing: null })} onSubmit={handleSaveProduct} />
      )}

      {batchDrawer.open && (
        <ReceiveBatchDrawer key={batchDrawer.productId ?? "any"} open preselectedProductId={batchDrawer.productId} products={data.products} warehouses={data.warehouses} suppliers={data.suppliers} canViewCost={data.permissions.canViewCost} canViewFloor={data.permissions.canViewFloor} canViewWholesale={data.permissions.canViewWholesale} busy={busy} onClose={() => setBatchDrawer({ open: false, productId: null })} onQuickCreateWarehouse={handleQuickWarehouse} onSubmit={handleSaveBatch} />
      )}

      {inspectedProduct && (
        <ProductQuickViewDrawer key={inspectedProduct.id} product={inspectedProduct} canManage={data.permissions.canManage} canViewCost={data.permissions.canViewCost} canViewFloor={data.permissions.canViewFloor} canViewWholesale={data.permissions.canViewWholesale} busy={busy} onClose={() => setQuickViewProductId(null)} onEditProduct={(p) => { setQuickViewProductId(null); setProductDrawer({ open: true, editing: p }); }} onReceiveBatch={(p) => { setQuickViewProductId(null); openReceiveBatchDrawer(p.id); }} onBlockExpiredBatch={handleBlockExpiredBatch} onUpdateClearanceRate={handleUpdateBatchClearance} onRequestWriteOff={handleRequestWriteOff} onSaveUomOrPrice={handleSaveUomOrPrice} onDeleteUom={handleDeleteUom} />
      )}

      {whModalOpen && (
        <WarehouseCreateModal open={whModalOpen} busy={busy} onClose={() => setWhModalOpen(false)} onSubmit={handleQuickWarehouse} />
      )}
    </div>
  );
}
