"use client";

import type { ReactElement } from "react";
import type {
  SalesWarehouseDto,
  ShopWorkspacePayload,
} from "@/lib/company/sales/sales-types";
import { formatRs, TIER_LABELS } from "./sales-format";
import { SalesIcon } from "./SalesIcons";

export function MobilePosShopBar({
  shopData,
  warehouses,
  lockedVanWarehouseId,
  activeWh,
  hasCartItems,
  onSwitchShop,
  onChangeWarehouse,
  onClearCart,
}: {
  shopData: ShopWorkspacePayload;
  warehouses: SalesWarehouseDto[];
  lockedVanWarehouseId: string | null;
  activeWh: SalesWarehouseDto | null;
  hasCartItems: boolean;
  onSwitchShop: () => void;
  onChangeWarehouse: (warehouseId: string) => void;
  onClearCart: () => void;
}): ReactElement {
  const shopName = shopData.isWalkIn
    ? "Walk-In Cash Desk"
    : (shopData.shop?.shopOrBuyerName ?? "Shop");
  const tierLabel = shopData.isWalkIn ? "Strict MRP" : TIER_LABELS[shopData.shop!.buyerTier];

  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-card px-2.5 py-2 shadow-xs">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          aria-label="Back to shop list"
          onClick={onSwitchShop}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card-subtle text-foreground"
        >
          <SalesIcon name="arrowLeft" className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-bold text-foreground">{shopName}</p>
            <span className="shrink-0 rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-semibold text-primary">
              {tierLabel}
            </span>
          </div>
          {warehouses.length > 1 ? (
            <select
              aria-label="Stock source warehouse"
              disabled={Boolean(lockedVanWarehouseId)}
              value={shopData.selectedWarehouseId}
              onChange={(e) => onChangeWarehouse(e.target.value)}
              className="mt-0.5 max-w-[200px] truncate bg-transparent text-[11px] font-medium text-muted-foreground focus:outline-none"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.warehouseName}
                </option>
              ))}
            </select>
          ) : (
            <p className="truncate text-[11px] text-muted-foreground">
              {activeWh?.warehouseName ?? "Main Counter"}
            </p>
          )}
        </div>
      </div>

      {hasCartItems ? (
        <button
          type="button"
          aria-label="Discard current cart"
          onClick={onClearCart}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-destructive-border bg-destructive-subtle text-destructive"
        >
          <SalesIcon name="trash" className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

export function MobileStickyCheckoutBar({
  itemCount,
  netTotal,
  disabled,
  canDeskBill,
  onOpenCart,
  onPrimaryAction,
}: {
  itemCount: number;
  netTotal: number;
  disabled: boolean;
  canDeskBill: boolean;
  onOpenCart: () => void;
  onPrimaryAction: () => void;
}): ReactElement {
  return (
    <div className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-2 rounded-2xl border border-sidebar-border bg-sidebar p-2 text-sidebar-foreground shadow-elevated">
      <button
        type="button"
        onClick={onOpenCart}
        className="min-h-11 flex-1 rounded-xl bg-sidebar-accent px-3 text-left transition-colors active:opacity-90"
      >
        <p className="text-[10px] font-semibold uppercase tracking-wide text-sidebar-muted">
          {itemCount} item{itemCount === 1 ? "" : "s"} · Tap to edit
        </p>
        <p className="font-mono text-sm font-bold tabular-nums text-sidebar-foreground">{formatRs(netTotal)}</p>
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={onPrimaryAction}
        className={`min-h-11 shrink-0 rounded-xl px-4 text-xs font-bold shadow-card disabled:opacity-50 ${
          canDeskBill
            ? "bg-success text-success-foreground"
            : "bg-primary text-primary-foreground"
        }`}
      >
        {canDeskBill ? "Complete Sale →" : "Book Order →"}
      </button>
    </div>
  );
}
