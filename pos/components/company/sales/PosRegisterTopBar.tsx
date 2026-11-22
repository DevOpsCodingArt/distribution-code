"use client";

import type { ReactElement } from "react";
import type {
  ActiveShiftDto,
  SalesPermissionsDto,
  SalesWarehouseDto,
  ShopWorkspacePayload,
} from "@/lib/company/sales/sales-types";
import { formatRs, TIER_LABELS } from "./sales-format";
import { SalesIcon, type SalesIconName } from "./SalesIcons";

export type WorkspaceSection = "POS_ORDER" | "SHOP_360" | "QUEUE" | "DISPATCH";

export function WorkspaceSideRail({
  activeSection,
  isWalkIn,
  permissions,
  ordersCount,
  loadSheetsCount,
  onSelect,
}: {
  activeSection: WorkspaceSection;
  isWalkIn: boolean;
  permissions: SalesPermissionsDto;
  ordersCount: number;
  loadSheetsCount: number;
  onSelect: (s: WorkspaceSection) => void;
}): ReactElement {
  const items: Array<{ id: WorkspaceSection; label: string; icon: SalesIconName; badge: number | null; show: boolean }> = [
    { id: "POS_ORDER", label: "Order", icon: "receipt", badge: null, show: !permissions.isDriverOnly },
    { id: "SHOP_360", label: "Shop", icon: "store", badge: null, show: !permissions.isDriverOnly && !isWalkIn },
    { id: "QUEUE", label: "Queue", icon: "layers", badge: ordersCount > 0 ? ordersCount : null, show: !permissions.isDriverOnly },
    { id: "DISPATCH", label: "Fleet", icon: "truck", badge: loadSheetsCount > 0 ? loadSheetsCount : null, show: permissions.canDispatchFleet },
  ];

  return (
    <nav aria-label="Sales workspace views" className="flex shrink-0 items-center gap-1 border-b border-border bg-card-subtle/60 p-1.5 lg:w-[66px] lg:flex-col lg:border-b-0 lg:border-r lg:py-2.5">
      {items.filter((i) => i.show).map((item) => {
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`relative flex flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[10px] font-semibold transition lg:w-full lg:flex-none ${
              active ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-card hover:text-foreground"
            }`}
          >
            <SalesIcon name={item.icon} className="h-4 w-4" />
            <span>{item.label}</span>
            {item.badge !== null && (
              <span className={`absolute right-1.5 top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 font-mono text-[9px] font-bold ${
                active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-primary-subtle text-primary"
              }`}>
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

export function PosRegisterTopBar({
  shopData,
  warehouses,
  permissions,
  activeShift,
  hasCartItems,
  onSwitchShop,
  onChangeWarehouse,
  onOpenShift,
  onOpenTransfer,
  onClearCart,
}: {
  shopData: ShopWorkspacePayload;
  warehouses: SalesWarehouseDto[];
  permissions: SalesPermissionsDto;
  activeShift: ActiveShiftDto | null;
  hasCartItems: boolean;
  onSwitchShop: () => void;
  onChangeWarehouse: (warehouseId: string) => void;
  onOpenShift: () => void;
  onOpenTransfer: () => void;
  onClearCart: () => void;
}): ReactElement {
  const shop = shopData.shop;
  const shopName = shopData.isWalkIn ? "Walk-In Cash Desk" : (shop?.shopOrBuyerName ?? "Shop");
  const tierLabel = shopData.isWalkIn ? "Strict MRP" : TIER_LABELS[shop!.buyerTier];
  const shiftTone = activeShift
    ? "border-success-border bg-success-subtle text-success"
    : "border-border bg-background text-muted-foreground hover:text-foreground";

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3.5 py-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onSwitchShop}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle"
        >
          <SalesIcon name="arrowLeft" className="h-3.5 w-3.5" />
          Shops
          <kbd className="rounded bg-kbd-bg px-1 py-0.5 font-mono text-[9px] text-kbd-foreground">Esc</kbd>
        </button>

        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-foreground">{shopName}</span>
          <span className="rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-semibold text-primary">{tierLabel}</span>
          {shop?.hasChequeBounceLock && (
            <span className="rounded-full border border-destructive-border bg-destructive-subtle px-2 py-0.5 text-[10px] font-bold text-destructive">
              Bounce Locked
            </span>
          )}
        </div>

        <span className="hidden h-4 w-px bg-border sm:inline-block" />

        <div className="flex items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 py-1 text-xs">
          <span className="text-[11px] text-muted-foreground">Stock:</span>
          {permissions.lockedVanWarehouseId && <SalesIcon name="lock" className="h-3 w-3 text-warning" />}
          <select
            aria-label="Stock source warehouse"
            disabled={Boolean(permissions.lockedVanWarehouseId)}
            value={shopData.selectedWarehouseId}
            onChange={(e) => onChangeWarehouse(e.target.value)}
            className="bg-transparent font-semibold text-foreground focus:outline-none disabled:opacity-75"
          >
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>{w.warehouseName}</option>
            ))}
          </select>
        </div>

        {shop && (
          <div className="hidden items-center gap-3 text-xs 2xl:flex">
            <span className="text-muted-foreground">
              Khata: <strong className="font-mono text-foreground">{formatRs(shop.currentOutstandingBalance)}</strong>
            </span>
            <span className="text-muted-foreground">
              Avail: <strong className="font-mono text-primary">{formatRs(shop.availableCreditRs)}</strong>
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {hasCartItems && (
          <button
            type="button"
            onClick={onClearCart}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:border-destructive-border hover:text-destructive"
          >
            <SalesIcon name="trash" className="h-3.5 w-3.5" />
            Discard
          </button>
        )}

        {permissions.canTransferStock && (
          <button
            type="button"
            onClick={onOpenTransfer}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle"
          >
            <SalesIcon name="transfer" className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Transfer</span>
          </button>
        )}

        {permissions.canDeskBill && (
          <button
            type="button"
            onClick={onOpenShift}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${shiftTone}`}
          >
            <span className={`h-2 w-2 rounded-full ${activeShift ? "bg-success" : "bg-muted-foreground"}`} />
            {activeShift ? activeShift.shiftNumber : "Shift"}
          </button>
        )}
      </div>
    </header>
  );
}
