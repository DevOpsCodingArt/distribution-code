"use client";

import { useEffect, useEffectEvent, useState, type ReactElement } from "react";
import { RecordCollectionDrawer } from "@/components/company/khata/RecordCollectionDrawer";
import type {
  ActiveShiftDto,
  SalesCatalogProductDto,
  SalesPermissionsDto,
  SalesWarehouseDto,
  ShopWorkspacePayload,
  UomLevel,
} from "@/lib/company/sales/sales-types";
import { CheckoutTenderModal, type CompletedSaleReceipt } from "./CheckoutTenderModal";
import { RegisterContextBar, type ShopSubTab } from "./RegisterContextBar";
import { toKhataCustomer } from "./sales-format";
import { ShopCartCheckoutRail } from "./ShopCartCheckoutRail";
import { ShopInvoicesTab } from "./ShopInvoicesTab";
import { type CartItemDraft, ShopProductCardGrid } from "./ShopProductCardGrid";

export function ShopWorkspaceView({
  shopData,
  warehouses,
  permissions,
  activeShift,
  busy,
  onSwitchShop,
  onChangeWarehouse,
  onOpenShift,
  onCheckout,
  onOrderAction,
  onQuickCollection,
}: {
  shopData: ShopWorkspacePayload;
  warehouses: SalesWarehouseDto[];
  permissions: SalesPermissionsDto;
  activeShift: ActiveShiftDto | null;
  busy: boolean;
  onSwitchShop: () => void;
  onChangeWarehouse: (warehouseId: string) => void;
  onOpenShift: () => void;
  onCheckout: (payload: Record<string, unknown>) => Promise<{ ok: boolean; receipt?: CompletedSaleReceipt; error?: string }>;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE") => void;
  onQuickCollection: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement {
  const [subTab, setSubTab] = useState<ShopSubTab>("REGISTER");
  const [cart, setCart] = useState<CartItemDraft[]>([]);
  const [lastClearedCart, setLastClearedCart] = useState<CartItemDraft[] | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [chargeOpen, setChargeOpen] = useState(false);

  const onKeyHotkey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") {
      if (chargeOpen) setChargeOpen(false);
      else if (payOpen) setPayOpen(false);
      else onSwitchShop();
      return;
    }
    if (e.key === "F4" && permissions.canDeskBill && cart.length > 0 && subTab === "REGISTER") {
      e.preventDefault();
      setChargeOpen(true);
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyHotkey);
    return () => window.removeEventListener("keydown", onKeyHotkey);
  }, []);

  const activeWh = warehouses.find((w) => w.id === shopData.selectedWarehouseId) ?? warehouses[0] ?? null;
  const cartByProductId = new Map(cart.map((c) => [c.productId, c.orderedQty]));
  const netTotal = cart.reduce((acc, l) => acc + l.negotiatedUnitPrice * l.orderedQty * l.uomFactor, 0);
  const hasFloorBreach = !shopData.isWalkIn && cart.some((l) => l.floorPrice !== null && l.negotiatedUnitPrice < l.floorPrice);

  function addToCart(product: SalesCatalogProductDto, uom: UomLevel, factor: number): void {
    setLastClearedCart(null);
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) => (i.productId === product.id ? { ...i, orderedQty: i.orderedQty + 1 } : i));
      }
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
    });
  }

  function stepQty(productId: string, delta: number): void {
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, orderedQty: i.orderedQty + delta } : i)).filter((i) => i.orderedQty > 0)
    );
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
      lines: cart.map((l) => ({
        productId: l.productId,
        orderedUom: l.orderedUom,
        orderedQty: l.orderedQty,
        negotiatedUnitPrice: l.negotiatedUnitPrice.toFixed(2),
      })),
    });
    if (res.ok) setCart([]);
    return res;
  }

  return (
    <div className="space-y-4">
      <RegisterContextBar
        shopData={shopData}
        permissions={permissions}
        activeShift={activeShift}
        subTab={subTab}
        onSelectTab={setSubTab}
        onSwitchShop={onSwitchShop}
        onOpenPay={() => setPayOpen(true)}
        onOpenShift={onOpenShift}
      />

      {subTab === "REGISTER" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <ShopProductCardGrid
              products={shopData.products}
              warehouses={warehouses}
              selectedWarehouseId={shopData.selectedWarehouseId}
              lockedVanWarehouseId={permissions.lockedVanWarehouseId}
              isWalkIn={shopData.isWalkIn}
              cartByProductId={cartByProductId}
              onChangeWarehouse={onChangeWarehouse}
              onAddToCart={addToCart}
              onStepCartQty={stepQty}
            />
          </div>
          <div className="lg:col-span-4">
            <ShopCartCheckoutRail
              isWalkIn={shopData.isWalkIn}
              shop={shopData.shop}
              warehouse={activeWh}
              permissions={permissions}
              cart={cart}
              lastClearedCart={lastClearedCart}
              busy={busy}
              onUpdateLine={(id, patch) => setCart((prev) => prev.map((l) => (l.productId === id ? { ...l, ...patch } : l)))}
              onStepQty={stepQty}
              onRemoveLine={(id) => setCart((prev) => prev.filter((l) => l.productId !== id))}
              onClearCart={() => { setLastClearedCart(cart); setCart([]); }}
              onUndoClear={() => { if (lastClearedCart) { setCart(lastClearedCart); setLastClearedCart(null); } }}
              onOpenCharge={() => setChargeOpen(true)}
              onBookOrder={() => void submitCheckout({ mode: "BOOK_ORDER", cashPaidAmount: "0.00", cardOrQrPaidAmount: "0.00", managerOverridePin: "", allowPosPreempt: false })}
            />
          </div>
        </div>
      ) : (
        <ShopInvoicesTab
          shop={shopData.shop}
          invoices={shopData.shopInvoices}
          orders={shopData.shopOrders}
          permissions={permissions}
          busy={busy}
          onOrderAction={onOrderAction}
          onOpenPay={() => setPayOpen(true)}
        />
      )}

      {chargeOpen && (
        <CheckoutTenderModal
          open={chargeOpen}
          isWalkIn={shopData.isWalkIn}
          shop={shopData.shop}
          warehouse={activeWh}
          permissions={permissions}
          netTotal={netTotal}
          hasFloorBreach={hasFloorBreach}
          busy={busy}
          onClose={() => setChargeOpen(false)}
          onConfirm={submitCheckout}
        />
      )}

      {payOpen && shopData.shop && (
        <RecordCollectionDrawer
          open={payOpen}
          customers={[toKhataCustomer(shopData.shop)]}
          initialCustomerId={shopData.shop.id}
          canVerifyOfficeFinance={permissions.canDeskBill}
          busy={busy}
          onClose={() => setPayOpen(false)}
          onSubmit={async (payload) => {
            const res = await onQuickCollection(payload);
            if (res.ok) setPayOpen(false);
            return res;
          }}
        />
      )}
    </div>
  );
}
