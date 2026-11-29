"use client";

import { useEffect, useState, type ReactElement } from "react";
import { subscribeNativeBarcodeScan } from "@/lib/native/native-bridge";
import { ScrollableTabStrip, type ScrollableTabItem } from "@/components/ui/ScrollableTabStrip";
import type {
  SalesCatalogProductDto,
  SalesWorkspacePayload,
  ShopInvoiceRowDto,
  ShopWorkspacePayload,
  UomLevel,
} from "@/lib/company/sales/sales-types";
import { MobilePosShopBar, MobileStickyCheckoutBar } from "./MobilePosChromeBars";
import { MobilePosSkuRow } from "./MobilePosSkuRow";
import { OrdersAndDispatchHub } from "./OrdersAndDispatchHub";
import { PosReceiptCheckPane } from "./PosReceiptCheckPane";
import {
  calcCartTotals,
  type CartItemDraft,
  type DiscountMode,
} from "./sales-format";
import { SalesIcon } from "./SalesIcons";
import type { PrintDocumentTarget } from "./SalesPrintPreviewModal";
import { ShopDetailsAndInvoicesView } from "./ShopDetailsAndInvoicesView";

type MobilePosTab = "CATALOG" | "CART" | "SHOP_360" | "ORDERS";

function buildMobileCatalogView(
  products: SalesCatalogProductDto[],
  category: string,
  rawSearch: string
): {
  categoryTabs: ScrollableTabItem<string>[];
  filteredProducts: SalesCatalogProductDto[];
} {
  const categories = [
    ...new Set(products.map((p) => p.categoryName).filter((c): c is string => Boolean(c))),
  ].sort();
  const shortCount = products.filter(
    (p) => Boolean(p.clearancePrice) || p.shortExpiryDaysLeft !== null
  ).length;
  const q = rawSearch.trim().toLowerCase();

  const filteredProducts = products.filter((p) => {
    if (category === "SHORT_EXP" && !p.clearancePrice && p.shortExpiryDaysLeft === null) {
      return false;
    }
    if (category !== "ALL" && category !== "SHORT_EXP" && p.categoryName !== category) {
      return false;
    }
    if (!q) return true;
    return (
      p.productName.toLowerCase().includes(q) ||
      p.skuCode.toLowerCase().includes(q) ||
      (p.primaryBarcode?.toLowerCase().includes(q) ?? false) ||
      p.uoms.some((u) => u.barcodeEanUpc?.toLowerCase().includes(q))
    );
  });

  const categoryTabs: ScrollableTabItem<string>[] = [
    { id: "ALL", label: "All", count: products.length },
    ...categories.map((c) => ({ id: c, label: c })),
    ...(shortCount > 0 ? [{ id: "SHORT_EXP", label: "Short Exp", count: shortCount }] : []),
  ];

  return { categoryTabs, filteredProducts };
}

export function MobilePosRegisterView({
  workspaceData,
  shopData,
  expandedProductId,
  cart,
  lastClearedCart,
  billDiscountType,
  billDiscountValue,
  busy,
  onSwitchShop,
  onChangeWarehouse,
  onQuickAdd,
  onToggleExpandLine,
  onUpdateLine,
  onRemoveLine,
  onBillDiscountTypeChange,
  onBillDiscountValueChange,
  onUndoClear,
  onClearCart,
  onOpenCharge,
  onBookOrder,
  onOpenPay,
  onOrderAction,
  onCreateLoadSheet,
  onDispatchAction,
  onReturnInvoice,
  onPrintDoc,
}: {
  workspaceData: SalesWorkspacePayload;
  shopData: ShopWorkspacePayload;
  expandedProductId: string | null;
  cart: CartItemDraft[];
  lastClearedCart: CartItemDraft[] | null;
  billDiscountType: DiscountMode;
  billDiscountValue: string;
  busy: boolean;
  onSwitchShop: () => void;
  onChangeWarehouse: (warehouseId: string) => void;
  onQuickAdd: (product: SalesCatalogProductDto, uom: UomLevel, factor: number) => void;
  onToggleExpandLine: (id: string) => void;
  onUpdateLine: (id: string, patch: Partial<CartItemDraft>) => void;
  onRemoveLine: (id: string) => void;
  onBillDiscountTypeChange: (m: DiscountMode) => void;
  onBillDiscountValueChange: (v: string) => void;
  onUndoClear: () => void;
  onClearCart: () => void;
  onOpenCharge: () => void;
  onBookOrder: () => void;
  onOpenPay: () => void;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
  onCreateLoadSheet: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onDispatchAction: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
  onReturnInvoice: (inv: ShopInvoiceRowDto) => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
}): ReactElement {
  const [tab, setTab] = useState<MobilePosTab>("CATALOG");
  const [category, setCategory] = useState("ALL");
  const [search, setSearch] = useState("");

  useEffect(() => {
    return subscribeNativeBarcodeScan((code) => {
      setTab("CATALOG");
      setSearch(code);
    });
  }, []);

  const permissions = workspaceData.permissions;
  const activeWh =
    workspaceData.warehouses.find((w) => w.id === shopData.selectedWarehouseId) ??
    workspaceData.warehouses[0] ??
    null;
  const totals = calcCartTotals(cart, billDiscountType, billDiscountValue, shopData.isWalkIn);
  const { categoryTabs, filteredProducts } = buildMobileCatalogView(
    shopData.products,
    category,
    search
  );
  const cartMap = new Map(cart.map((c) => [c.productId, c]));
  const showFloatingCart = cart.length > 0 && tab === "CATALOG";

  const tabs: ScrollableTabItem<MobilePosTab>[] = [
    { id: "CATALOG", label: "Catalog", count: shopData.products.length, visible: !permissions.isDriverOnly },
    { id: "CART", label: "Cart", count: cart.length, visible: !permissions.isDriverOnly },
    { id: "SHOP_360", label: "Shop 360", visible: !permissions.isDriverOnly && !shopData.isWalkIn },
    { id: "ORDERS", label: "Orders", count: workspaceData.kpis.readyToDispatchOrdersCount, visible: true },
  ];

  return (
    <div className={`space-y-2.5 md:hidden ${showFloatingCart ? "pb-20" : "pb-4"}`}>
      <MobilePosShopBar
        shopData={shopData}
        warehouses={workspaceData.warehouses}
        lockedVanWarehouseId={permissions.lockedVanWarehouseId}
        activeWh={activeWh}
        hasCartItems={cart.length > 0}
        onSwitchShop={onSwitchShop}
        onChangeWarehouse={onChangeWarehouse}
        onClearCart={onClearCart}
      />

      <ScrollableTabStrip tabs={tabs} activeId={tab} onSelect={setTab} ariaLabel="Mobile POS views" />

      {tab === "CATALOG" ? (
        <div className="space-y-2.5">
          <div className="relative">
            <SalesIcon name="barcode" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              enterKeyHint="search"
              aria-label="Scan barcode or search SKU"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Scan barcode or search SKU..."
              className="min-h-11 w-full rounded-xl border border-input bg-card py-2 pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
            />
          </div>
          <ScrollableTabStrip tabs={categoryTabs} activeId={category} onSelect={setCategory} variant="pills" ariaLabel="Product categories" />
          <div className="space-y-2">
            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-border-subtle bg-card p-8 text-center text-xs text-muted-foreground">
                No active products match this search.
              </div>
            ) : (
              filteredProducts.map((p) => (
                <MobilePosSkuRow
                  key={p.id}
                  product={p}
                  cartLine={cartMap.get(p.id)}
                  isWalkIn={shopData.isWalkIn}
                  onAddOne={() => onQuickAdd(p, p.baseUom, 1)}
                  onStepQty={(nextQty) => {
                    if (nextQty <= 0) onRemoveLine(p.id);
                    else onUpdateLine(p.id, { orderedQty: nextQty });
                  }}
                />
              ))
            )}
          </div>
        </div>
      ) : null}

      {tab === "CART" ? (
        <PosReceiptCheckPane
          isWalkIn={shopData.isWalkIn}
          shop={shopData.shop}
          warehouse={activeWh}
          permissions={permissions}
          cart={cart}
          lastClearedCart={lastClearedCart}
          expandedProductId={expandedProductId}
          billDiscountType={billDiscountType}
          billDiscountValue={billDiscountValue}
          busy={busy}
          onToggleExpandLine={onToggleExpandLine}
          onUpdateLine={onUpdateLine}
          onRemoveLine={onRemoveLine}
          onBillDiscountTypeChange={onBillDiscountTypeChange}
          onBillDiscountValueChange={onBillDiscountValueChange}
          onUndoClear={onUndoClear}
          onOpenCharge={onOpenCharge}
          onBookOrder={onBookOrder}
        />
      ) : null}

      {tab === "SHOP_360" ? (
        <ShopDetailsAndInvoicesView
          shop={shopData.shop}
          invoices={shopData.shopInvoices}
          orders={shopData.shopOrders}
          permissions={permissions}
          busy={busy}
          onOrderAction={onOrderAction}
          onOpenPay={onOpenPay}
          onReturnInvoice={onReturnInvoice}
          onPrintDoc={onPrintDoc}
        />
      ) : null}

      {tab === "ORDERS" ? (
        <OrdersAndDispatchHub
          data={workspaceData}
          busy={busy}
          onOrderAction={onOrderAction}
          onCreateLoadSheet={onCreateLoadSheet}
          onDispatchAction={onDispatchAction}
          onPrintDoc={onPrintDoc}
        />
      ) : null}

      {showFloatingCart ? (
        <MobileStickyCheckoutBar
          itemCount={cart.length}
          netTotal={totals.netTotal}
          disabled={busy || totals.hasInvalidDiscount}
          canDeskBill={permissions.canDeskBill}
          onOpenCart={() => setTab("CART")}
          onPrimaryAction={() => {
            if (permissions.canDeskBill) onOpenCharge();
            else setTab("CART");
          }}
        />
      ) : null}
    </div>
  );
}
