"use client";

import { useState, type ReactElement } from "react";
import type {
  BarcodeMatchDto,
  CatalogTabPayload,
  InitialStockTabPayload,
  ProductDto,
  StockBucket,
} from "@/lib/company/inventory/types";
import { BulkMarginRevisionModal } from "./BulkMarginRevisionModal";
import { CatalogWorkspace } from "./CatalogWorkspace";
import { inventoryApiFetch, runInventoryWithBusy } from "./inventory-client";
import { InventoryHeaderAndKpis } from "./InventoryHeaderAndKpis";
import { ProductFormDrawer } from "./ProductFormDrawer";
import { ProductInspectorDrawer } from "./ProductInspectorDrawer";
import { SevenBucketStockExplorer } from "./SevenBucketStockExplorer";

export function InventoryWorkbenchShell({
  initialStock,
  initialCatalog,
}: {
  initialStock: InitialStockTabPayload;
  initialCatalog: CatalogTabPayload;
}): ReactElement {
  const [stockData, setStockData] = useState<InitialStockTabPayload>(() => initialStock);
  const [catalogData, setCatalogData] = useState<CatalogTabPayload>(() => initialCatalog);
  const [viewMode, setViewMode] = useState<"GRID" | "TABLE">("GRID");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBucket, setSelectedBucket] = useState<StockBucket | "ALL">("ALL");
  const [barcodeHits, setBarcodeHits] = useState<BarcodeMatchDto[] | null>(null);
  const [productDrawer, setProductDrawer] = useState<{ open: boolean; editing: ProductDto | null }>({ open: false, editing: null });
  const [inspectedProductId, setInspectedProductId] = useState<string | null>(null);
  const [bulkMarginOpen, setBulkMarginOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);

  async function refreshAll(): Promise<void> {
    const [freshStock, freshCatalog] = await Promise.all([
      inventoryApiFetch<InitialStockTabPayload>("/api/company/inventory/stock"),
      inventoryApiFetch<CatalogTabPayload>("/api/company/inventory/catalog"),
    ]);
    setStockData(freshStock);
    setCatalogData(freshCatalog);
  }

  async function handleBarcodeSearch(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setBarcodeHits(null);
      return;
    }
    const res = await inventoryApiFetch<{ matches: BarcodeMatchDto[] }>(
      `/api/company/inventory/catalog?lookupBarcode=${encodeURIComponent(searchQuery.trim())}`
    );
    setBarcodeHits(res.matches);
  }

  async function handleSaveProduct(
    payload: Record<string, unknown>,
    isEdit: boolean
  ): Promise<{ ok: boolean; error?: string }> {
    setBusy(true);
    setBanner(null);
    let result: { ok: boolean; error?: string } = { ok: false };
    try {
      await inventoryApiFetch("/api/company/inventory/catalog", {
        method: isEdit ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      await refreshAll();
      setBanner({
        text: isEdit ? "Updated product & synced media." : "Created product with locked SKU code & base UOM.",
        isError: false,
      });
      setProductDrawer({ open: false, editing: null });
      result = { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save product.";
      setBanner({ text: msg, isError: true });
      result = { ok: false, error: msg };
    }
    setBusy(false);
    return result;
  }

  async function handleInspectorAction(payload: Record<string, unknown>, label: string): Promise<void> {
    await runInventoryWithBusy(setBusy, setBanner, async () => {
      await inventoryApiFetch("/api/company/inventory/catalog", { method: "POST", body: JSON.stringify(payload) });
      await refreshAll();
      return label;
    });
  }

  async function handleDeleteUom(uomId: string): Promise<void> {
    await runInventoryWithBusy(setBusy, setBanner, async () => {
      await inventoryApiFetch(`/api/company/inventory/catalog?uomId=${encodeURIComponent(uomId)}`, { method: "DELETE" });
      await refreshAll();
      return "Removed packaging UOM.";
    });
  }

  const inspectedProduct = catalogData.products.find((p) => p.id === inspectedProductId) ?? null;

  return (
    <div className="space-y-4">
      <InventoryHeaderAndKpis
        stockData={stockData}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        viewMode={viewMode}
        setViewMode={setViewMode}
        barcodeHits={barcodeHits}
        onDismissHits={() => setBarcodeHits(null)}
        onBarcodeSearch={handleBarcodeSearch}
        onAddProduct={() => setProductDrawer({ open: true, editing: null })}
      />

      {banner && (
        <div
          role={banner.isError ? "alert" : "status"}
          className={`rounded-lg border px-3 py-2 text-xs font-medium ${banner.isError ? "border-destructive/30 bg-destructive/10 text-destructive" : "border-success/30 bg-success/10 text-success"}`}
        >
          {banner.text}
        </div>
      )}

      <CatalogWorkspace
        catalog={catalogData}
        searchQuery={searchQuery}
        viewMode={viewMode}
        canViewCost={stockData.permissions.canViewCost}
        canViewFloor={stockData.permissions.canViewFloor}
        canViewWholesale={stockData.permissions.canViewWholesale}
        onAddProduct={() => setProductDrawer({ open: true, editing: null })}
        onEditProduct={(p) => setProductDrawer({ open: true, editing: p })}
        onInspectProduct={(p) => setInspectedProductId(p.id)}
        onOpenBulkMargin={() => setBulkMarginOpen(true)}
      />

      <SevenBucketStockExplorer
        data={stockData}
        searchQuery={searchQuery}
        viewMode={viewMode}
        selectedBucket={selectedBucket}
        onSelectBucket={setSelectedBucket}
      />

      {productDrawer.open && (
        <ProductFormDrawer
          key={productDrawer.editing?.id ?? "new-product"}
          open
          editing={productDrawer.editing}
          divisions={catalogData.divisions}
          categories={stockData.categories}
          canViewWholesale={stockData.permissions.canViewWholesale}
          busy={busy}
          onClose={() => setProductDrawer({ open: false, editing: null })}
          onSubmit={handleSaveProduct}
        />
      )}

      {inspectedProduct && (
        <ProductInspectorDrawer
          key={inspectedProduct.id}
          product={inspectedProduct}
          allProducts={catalogData.products}
          priceRules={catalogData.priceTierRules}
          specialRates={catalogData.specialRates}
          variants={catalogData.variants}
          bundleItems={catalogData.bundleItems}
          canViewFloor={stockData.permissions.canViewFloor}
          canViewWholesale={stockData.permissions.canViewWholesale}
          busy={busy}
          onClose={() => setInspectedProductId(null)}
          onAction={handleInspectorAction}
          onDeleteUom={handleDeleteUom}
        />
      )}

      <BulkMarginRevisionModal
        open={bulkMarginOpen}
        categories={stockData.categories}
        onClose={() => setBulkMarginOpen(false)}
        onApplied={async (msg) => {
          await refreshAll();
          setBanner({ text: msg, isError: false });
        }}
      />
    </div>
  );
}
