"use client";

import { useEffect, useEffectEvent, useState, type ReactElement } from "react";
import { toast } from "@/lib/ui/toast";
import { RecordCollectionDrawer } from "@/components/company/khata/RecordCollectionDrawer";
import type {
  SalesCatalogProductDto,
  SalesWorkspacePayload,
  ShopInvoiceRowDto,
  ShopWorkspacePayload,
  UomLevel,
} from "@/lib/company/sales/sales-types";
import { CheckoutTenderModal, type CompletedSaleReceipt } from "./CheckoutTenderModal";
import { MobilePosRegisterView } from "./MobilePosRegisterView";
import { OrdersAndDispatchHub } from "./OrdersAndDispatchHub";
import { PosCategoryAndProductPanes } from "./PosCategoryAndProductPanes";
import { PosReceiptCheckPane } from "./PosReceiptCheckPane";
import { PosRegisterTopBar, type WorkspaceSection, WorkspaceSideRail } from "./PosRegisterTopBar";
import {
  calcCartTotals,
  type CartItemDraft,
  type DiscountMode,
  toKhataCustomer,
  upsertQuickCart,
} from "./sales-format";
import type { PrintDocumentTarget } from "./SalesPrintPreviewModal";
import { ShopDetailsAndInvoicesView } from "./ShopDetailsAndInvoicesView";

function RegisterActiveBody({
  section,
  workspaceData,
  shopData,
  expandedProductId,
  cart,
  lastClearedCart,
  billDiscountType,
  billDiscountValue,
  busy,
  onPickCatalogProduct,
  onQuickAdd,
  onToggleExpandLine,
  onUpdateLine,
  onRemoveLine,
  onBillDiscountTypeChange,
  onBillDiscountValueChange,
  onUndoClear,
  onOpenCharge,
  onBookOrder,
  onOpenPay,
  onOrderAction,
  onCreateLoadSheet,
  onDispatchAction,
  onReturnInvoice,
  onPrintDoc,
}: {
  section: WorkspaceSection;
  workspaceData: SalesWorkspacePayload;
  shopData: ShopWorkspacePayload;
  expandedProductId: string | null;
  cart: CartItemDraft[];
  lastClearedCart: CartItemDraft[] | null;
  billDiscountType: DiscountMode;
  billDiscountValue: string;
  busy: boolean;
  onPickCatalogProduct: (product: SalesCatalogProductDto) => void;
  onQuickAdd: (product: SalesCatalogProductDto, uom: UomLevel, factor: number) => void;
  onToggleExpandLine: (id: string) => void;
  onUpdateLine: (id: string, patch: Partial<CartItemDraft>) => void;
  onRemoveLine: (id: string) => void;
  onBillDiscountTypeChange: (m: DiscountMode) => void;
  onBillDiscountValueChange: (v: string) => void;
  onUndoClear: () => void;
  onOpenCharge: () => void;
  onBookOrder: () => void;
  onOpenPay: () => void;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
  onCreateLoadSheet: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onDispatchAction: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
  onReturnInvoice: (inv: ShopInvoiceRowDto) => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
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
        onReturnInvoice={onReturnInvoice}
        onPrintDoc={onPrintDoc}
      />
    );
  }
  if (section === "ORDERS") {
    return (
      <div className="flex min-h-0 flex-1 overflow-y-auto p-3.5">
        <OrdersAndDispatchHub
          data={workspaceData}
          busy={busy}
          onOrderAction={onOrderAction}
          onCreateLoadSheet={onCreateLoadSheet}
          onDispatchAction={onDispatchAction}
          onPrintDoc={onPrintDoc}
        />
      </div>
    );
  }

  const cartByProductId = new Map(cart.map((c) => [c.productId, c.orderedQty]));

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
      <PosCategoryAndProductPanes
        products={shopData.products}
        selectedProductId={expandedProductId}
        cartByProductId={cartByProductId}
        isWalkIn={shopData.isWalkIn}
        onSelectProduct={onPickCatalogProduct}
        onQuickAddProduct={onQuickAdd}
      />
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
  onReturnInvoice,
  onPrintDoc,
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
  onReturnInvoice: (inv: ShopInvoiceRowDto) => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
}): ReactElement {
  const [section, setSection] = useState<WorkspaceSection>("POS_ORDER");
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItemDraft[]>([]);
  const [lastClearedCart, setLastClearedCart] = useState<CartItemDraft[] | null>(null);
  const [billDiscountType, setBillDiscountType] = useState<DiscountMode>("NONE");
  const [billDiscountValue, setBillDiscountValue] = useState("");
  const [chargeOpen, setChargeOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);

  const permissions = workspaceData.permissions;
  const activeWh = workspaceData.warehouses.find((w) => w.id === shopData.selectedWarehouseId) ?? workspaceData.warehouses[0] ?? null;
  const totals = calcCartTotals(cart, billDiscountType, billDiscountValue, shopData.isWalkIn);

  const onKeyHotkey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") {
      if (chargeOpen) setChargeOpen(false);
      else if (payOpen) setPayOpen(false);
      else onSwitchShop();
      return;
    }
    if (e.key === "F4" && permissions.canDeskBill && cart.length > 0 && !totals.hasInvalidDiscount && section === "POS_ORDER") {
      e.preventDefault();
      setChargeOpen(true);
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyHotkey);
    return () => window.removeEventListener("keydown", onKeyHotkey);
  }, []);

  function handlePickCatalogProduct(product: SalesCatalogProductDto): void {
    if (Number(product.readyBaseQty) <= 0) {
      toast.error(`${product.productName} is out of stock in ${activeWh?.warehouseName ?? "selected warehouse"}.`);
      return;
    }
    setLastClearedCart(null);
    setCart((prev) => upsertQuickCart(prev, product, product.baseUom, 1));
  }

  function handleQuickAdd(product: SalesCatalogProductDto, uom: UomLevel, factor: number): void {
    if (Number(product.readyBaseQty) <= 0) {
      toast.error(`${product.productName} is out of stock in ${activeWh?.warehouseName ?? "selected warehouse"}.`);
      return;
    }
    setLastClearedCart(null);
    setCart((prev) => upsertQuickCart(prev, product, uom, factor));
  }

  function handleUpdateLine(productId: string, patch: Partial<CartItemDraft>): void {
    setCart((prev) => prev.map((l) => (l.productId === productId ? { ...l, ...patch } : l)));
  }

  function handleRemoveLine(productId: string): void {
    setCart((prev) => prev.filter((l) => l.productId !== productId));
    if (expandedProductId === productId) setExpandedProductId(null);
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
      billDiscountType: billDiscountValue ? billDiscountType : "NONE",
      billDiscountValue: billDiscountValue ? Number(billDiscountValue || 0).toFixed(2) : "0.00",
      managerOverridePin: opts.managerOverridePin || null,
      allowPosPreempt: opts.allowPosPreempt,
      lines: cart.map((l) => ({
        productId: l.productId,
        orderedUom: l.orderedUom,
        orderedQty: l.orderedQty,
        lineDiscountType: l.discountValue ? l.discountType : "NONE",
        lineDiscountValue: l.discountValue ? Number(l.discountValue || 0).toFixed(2) : "0.00",
      })),
    });
    if (res.ok) {
      setCart([]);
      setExpandedProductId(null);
      setBillDiscountType("NONE");
      setBillDiscountValue("");
    }
    return res;
  }

  function handleClearCart(): void {
    setLastClearedCart(cart);
    setCart([]);
    setExpandedProductId(null);
    setBillDiscountType("NONE");
    setBillDiscountValue("");
  }

  const sharedBodyProps = {
    workspaceData,
    shopData,
    expandedProductId,
    cart,
    lastClearedCart,
    billDiscountType,
    billDiscountValue,
    busy,
    onQuickAdd: handleQuickAdd,
    onToggleExpandLine: (id: string) => setExpandedProductId((cur) => (cur === id ? null : id)),
    onUpdateLine: handleUpdateLine,
    onRemoveLine: handleRemoveLine,
    onBillDiscountTypeChange: setBillDiscountType,
    onBillDiscountValueChange: setBillDiscountValue,
    onUndoClear: () => { if (lastClearedCart) { setCart(lastClearedCart); setLastClearedCart(null); } },
    onOpenCharge: () => setChargeOpen(true),
    onBookOrder: () => void submitCheckout({ mode: "BOOK_ORDER", cashPaidAmount: "0.00", cardOrQrPaidAmount: "0.00", managerOverridePin: "", allowPosPreempt: false }),
    onOpenPay: () => setPayOpen(true),
    onOrderAction,
    onCreateLoadSheet,
    onDispatchAction,
    onReturnInvoice,
    onPrintDoc,
  };

  return (
    <>
      <MobilePosRegisterView
        {...sharedBodyProps}
        onSwitchShop={onSwitchShop}
        onChangeWarehouse={onChangeWarehouse}
        onClearCart={handleClearCart}
      />

      <div className="hidden md:flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:h-[calc(100dvh-7.5rem)]">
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
          onClearCart={handleClearCart}
        />

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <WorkspaceSideRail
            activeSection={section}
            isWalkIn={shopData.isWalkIn}
            permissions={permissions}
            ordersCount={workspaceData.kpis.readyToDispatchOrdersCount}
            onSelect={setSection}
          />
          <RegisterActiveBody
            {...sharedBodyProps}
            section={section}
            onPickCatalogProduct={handlePickCatalogProduct}
          />
        </div>
      </div>

      {chargeOpen && (
        <CheckoutTenderModal open={chargeOpen} isWalkIn={shopData.isWalkIn} shop={shopData.shop} warehouse={activeWh} permissions={permissions} grossTotal={totals.grossTotal} totalDiscount={totals.totalDiscount} netTotal={totals.netTotal} hasFloorBreach={totals.hasFloorBreach} busy={busy} onClose={() => setChargeOpen(false)} onPrintDoc={onPrintDoc} onConfirm={submitCheckout} />
      )}

      {payOpen && shopData.shop && (
        <RecordCollectionDrawer open={payOpen} customers={[toKhataCustomer(shopData.shop)]} initialCustomerId={shopData.shop.id} canVerifyOfficeFinance={permissions.canDeskBill} busy={busy} onClose={() => setPayOpen(false)} onSubmit={async (payload) => { const res = await onQuickCollection(payload); if (res.ok) setPayOpen(false); return res; }} />
      )}
    </>
  );
}
