"use client";

import { useEffect, useEffectEvent, useState, type ReactElement } from "react";
import { RecordCollectionDrawer } from "@/components/company/khata/RecordCollectionDrawer";
import type {
  SalesCatalogProductDto,
  SalesWorkspacePayload,
  ShopWorkspacePayload,
  UomLevel,
} from "@/lib/company/sales/sales-types";
import { CheckoutTenderModal, type CompletedSaleReceipt } from "./CheckoutTenderModal";
import { DispatchFleetPanel } from "./DispatchFleetPanel";
import { OrderQueuePanel } from "./OrderQueuePanel";
import { PosCategoryAndProductPanes } from "./PosCategoryAndProductPanes";
import { PosItemConfiguratorPane } from "./PosItemConfiguratorPane";
import { PosReceiptCheckPane } from "./PosReceiptCheckPane";
import { PosRegisterTopBar, type WorkspaceSection, WorkspaceSideRail } from "./PosRegisterTopBar";
import { type CartItemDraft, toKhataCustomer } from "./sales-format";
import { ShopDetailsAndInvoicesView } from "./ShopDetailsAndInvoicesView";

function upsertQuickCart(prev: CartItemDraft[], product: SalesCatalogProductDto, uom: UomLevel, factor: number): CartItemDraft[] {
  const ex = prev.find((i) => i.productId === product.id);
  if (ex) return prev.map((i) => (i.productId === product.id ? { ...i, orderedQty: i.orderedQty + 1 } : i));
  return [
    ...prev,
    {
      productId: product.id,
      productName: product.productName,
      skuCode: product.skuCode,
      orderedUom: uom,
      uomFactor: factor,
      orderedQty: 1,
      standardUnitPrice: Number(product.tierUnitPrice),
      negotiatedUnitPrice: Number(product.tierUnitPrice),
      floorPrice: product.floorPrice ? Number(product.floorPrice) : null,
      readyBaseQty: Number(product.readyBaseQty),
    },
  ];
}

function RegisterActiveBody({
  section,
  workspaceData,
  shopData,
  selectedProduct,
  existingLine,
  cart,
  lastClearedCart,
  busy,
  onSelectProduct,
  onQuickAdd,
  onApplyLine,
  onRemoveLine,
  onUndoClear,
  onOpenCharge,
  onBookOrder,
  onOpenPay,
  onOrderAction,
  onCreateLoadSheet,
  onDispatchAction,
}: {
  section: WorkspaceSection;
  workspaceData: SalesWorkspacePayload;
  shopData: ShopWorkspacePayload;
  selectedProduct: SalesCatalogProductDto | null;
  existingLine: CartItemDraft | null;
  cart: CartItemDraft[];
  lastClearedCart: CartItemDraft[] | null;
  busy: boolean;
  onSelectProduct: (id: string) => void;
  onQuickAdd: (product: SalesCatalogProductDto, uom: UomLevel, factor: number) => void;
  onApplyLine: (draft: CartItemDraft) => void;
  onRemoveLine: (id: string) => void;
  onUndoClear: () => void;
  onOpenCharge: () => void;
  onBookOrder: () => void;
  onOpenPay: () => void;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
  onCreateLoadSheet: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onDispatchAction: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
}): ReactElement {
  const permissions = workspaceData.permissions;
  const activeWh = workspaceData.warehouses.find((w) => w.id === shopData.selectedWarehouseId) ?? workspaceData.warehouses[0] ?? null;

  if (section === "SHOP_360") {
    return (
      <ShopDetailsAndInvoicesView
        shop={shopData.shop}
        invoices={shopData.shopInvoices}
        orders={shopData.shopOrders}
        permissions={permissions}
        busy={busy}
        onOrderAction={onOrderAction}
        onOpenPay={onOpenPay}
      />
    );
  }
  if (section === "QUEUE") {
    return (
      <div className="flex min-h-0 flex-1 overflow-y-auto p-3.5">
        <OrderQueuePanel orders={workspaceData.orders} permissions={permissions} busy={busy} onOrderAction={onOrderAction} />
      </div>
    );
  }
  if (section === "DISPATCH") {
    return (
      <div className="flex min-h-0 flex-1 overflow-y-auto p-3.5">
        <DispatchFleetPanel data={workspaceData} busy={busy} onCreateLoadSheet={onCreateLoadSheet} onDispatchAction={onDispatchAction} onOrderAction={onOrderAction} />
      </div>
    );
  }

  const cartByProductId = new Map(cart.map((c) => [c.productId, c.orderedQty]));
  const cfgKey = `${selectedProduct?.id ?? "none"}-${existingLine?.orderedUom ?? "base"}-${existingLine?.orderedQty ?? 1}-${existingLine?.negotiatedUnitPrice ?? "std"}`;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
      <PosCategoryAndProductPanes
        products={shopData.products}
        selectedProductId={selectedProduct?.id ?? null}
        cartByProductId={cartByProductId}
        isWalkIn={shopData.isWalkIn}
        onSelectProduct={(p) => onSelectProduct(p.id)}
        onQuickAddProduct={onQuickAdd}
      />
      <PosItemConfiguratorPane key={cfgKey} product={selectedProduct} existingLine={existingLine} isWalkIn={shopData.isWalkIn} onApplyLine={onApplyLine} />
      <PosReceiptCheckPane
        isWalkIn={shopData.isWalkIn}
        shop={shopData.shop}
        warehouse={activeWh}
        permissions={permissions}
        cart={cart}
        lastClearedCart={lastClearedCart}
        selectedProductId={selectedProduct?.id ?? null}
        busy={busy}
        onSelectLine={onSelectProduct}
        onRemoveLine={onRemoveLine}
        onUndoClear={onUndoClear}
        onOpenCharge={onOpenCharge}
        onBookOrder={onBookOrder}
      />
    </div>
  );
}

export function PosRegisterView({
  workspaceData,
  shopData,
  busy,
  onSwitchShop,
  onChangeWarehouse,
  onOpenShift,
  onOpenTransfer,
  onCheckout,
  onOrderAction,
  onQuickCollection,
  onCreateLoadSheet,
  onDispatchAction,
}: {
  workspaceData: SalesWorkspacePayload;
  shopData: ShopWorkspacePayload;
  busy: boolean;
  onSwitchShop: () => void;
  onChangeWarehouse: (warehouseId: string) => void;
  onOpenShift: () => void;
  onOpenTransfer: () => void;
  onCheckout: (payload: Record<string, unknown>) => Promise<{ ok: boolean; receipt?: CompletedSaleReceipt; error?: string }>;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
  onQuickCollection: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onCreateLoadSheet: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onDispatchAction: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
}): ReactElement {
  const [section, setSection] = useState<WorkspaceSection>("POS_ORDER");
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItemDraft[]>([]);
  const [lastClearedCart, setLastClearedCart] = useState<CartItemDraft[] | null>(null);
  const [chargeOpen, setChargeOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);

  const permissions = workspaceData.permissions;
  const activeWh = workspaceData.warehouses.find((w) => w.id === shopData.selectedWarehouseId) ?? workspaceData.warehouses[0] ?? null;
  const selectedProduct = shopData.products.find((p) => p.id === selectedProductId) ?? shopData.products[0] ?? null;
  const existingLine = selectedProduct ? (cart.find((l) => l.productId === selectedProduct.id) ?? null) : null;
  const netTotal = cart.reduce((acc, l) => acc + l.negotiatedUnitPrice * l.orderedQty * l.uomFactor, 0);
  const hasFloorBreach = !shopData.isWalkIn && cart.some((l) => l.floorPrice !== null && l.negotiatedUnitPrice < l.floorPrice);

  const onKeyHotkey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") {
      if (chargeOpen) setChargeOpen(false);
      else if (payOpen) setPayOpen(false);
      else onSwitchShop();
      return;
    }
    if (e.key === "F4" && permissions.canDeskBill && cart.length > 0 && section === "POS_ORDER") {
      e.preventDefault();
      setChargeOpen(true);
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyHotkey);
    return () => window.removeEventListener("keydown", onKeyHotkey);
  }, []);

  function applyLine(draft: CartItemDraft): void {
    setLastClearedCart(null);
    setCart((prev) => (prev.some((l) => l.productId === draft.productId) ? prev.map((l) => (l.productId === draft.productId ? draft : l)) : [...prev, draft]));
  }

  async function submitCheckout(opts: {
    mode: "DESK_SALE" | "BOOK_ORDER" | "VAN_SALE";
    cashPaidAmount: string;
    cardOrQrPaidAmount: string;
    managerOverridePin: string;
    allowPosPreempt: boolean;
  }): Promise<{ ok: boolean; receipt?: CompletedSaleReceipt; error?: string }> {
    const res = await onCheckout({
      mode: opts.mode,
      isWalkIn: shopData.isWalkIn,
      customerId: shopData.shop?.id ?? null,
      warehouseId: shopData.selectedWarehouseId,
      cashPaidAmount: opts.cashPaidAmount,
      cardOrQrPaidAmount: opts.cardOrQrPaidAmount,
      managerOverridePin: opts.managerOverridePin || null,
      allowPosPreempt: opts.allowPosPreempt,
      lines: cart.map((l) => ({ productId: l.productId, orderedUom: l.orderedUom, orderedQty: l.orderedQty, negotiatedUnitPrice: l.negotiatedUnitPrice.toFixed(2) })),
    });
    if (res.ok) setCart([]);
    return res;
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:h-[calc(100dvh-7.5rem)]">
      <PosRegisterTopBar
        shopData={shopData}
        warehouses={workspaceData.warehouses}
        permissions={permissions}
        activeShift={workspaceData.activeShift}
        hasCartItems={cart.length > 0}
        onSwitchShop={onSwitchShop}
        onChangeWarehouse={onChangeWarehouse}
        onOpenShift={onOpenShift}
        onOpenTransfer={onOpenTransfer}
        onClearCart={() => { setLastClearedCart(cart); setCart([]); }}
      />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <WorkspaceSideRail
          activeSection={section}
          isWalkIn={shopData.isWalkIn}
          permissions={permissions}
          ordersCount={workspaceData.kpis.readyToDispatchOrdersCount}
          loadSheetsCount={workspaceData.loadSheets.length}
          onSelect={setSection}
        />
        <RegisterActiveBody
          section={section}
          workspaceData={workspaceData}
          shopData={shopData}
          selectedProduct={selectedProduct}
          existingLine={existingLine}
          cart={cart}
          lastClearedCart={lastClearedCart}
          busy={busy}
          onSelectProduct={setSelectedProductId}
          onQuickAdd={(p, u, f) => { setLastClearedCart(null); setCart((prev) => upsertQuickCart(prev, p, u, f)); }}
          onApplyLine={applyLine}
          onRemoveLine={(id) => setCart((prev) => prev.filter((l) => l.productId !== id))}
          onUndoClear={() => { if (lastClearedCart) { setCart(lastClearedCart); setLastClearedCart(null); } }}
          onOpenCharge={() => setChargeOpen(true)}
          onBookOrder={() => void submitCheckout({ mode: "BOOK_ORDER", cashPaidAmount: "0.00", cardOrQrPaidAmount: "0.00", managerOverridePin: "", allowPosPreempt: false })}
          onOpenPay={() => setPayOpen(true)}
          onOrderAction={onOrderAction}
          onCreateLoadSheet={onCreateLoadSheet}
          onDispatchAction={onDispatchAction}
        />
      </div>

      {chargeOpen && (
        <CheckoutTenderModal open={chargeOpen} isWalkIn={shopData.isWalkIn} shop={shopData.shop} warehouse={activeWh} permissions={permissions} netTotal={netTotal} hasFloorBreach={hasFloorBreach} busy={busy} onClose={() => setChargeOpen(false)} onConfirm={submitCheckout} />
      )}

      {payOpen && shopData.shop && (
        <RecordCollectionDrawer open={payOpen} customers={[toKhataCustomer(shopData.shop)]} initialCustomerId={shopData.shop.id} canVerifyOfficeFinance={permissions.canDeskBill} busy={busy} onClose={() => setPayOpen(false)} onSubmit={async (payload) => { const res = await onQuickCollection(payload); if (res.ok) setPayOpen(false); return res; }} />
      )}
    </div>
  );
}
