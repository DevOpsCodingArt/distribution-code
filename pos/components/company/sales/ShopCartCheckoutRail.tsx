"use client";

import { useState, type ReactElement } from "react";
import type { SalesPermissionsDto, SalesWarehouseDto, ShopCardDto } from "@/lib/company/sales/sales-types";
import { shortUomLabel } from "@/lib/core-engine/uom-engine";
import { formatRs } from "./sales-format";
import { SalesIcon } from "./SalesIcons";
import type { CartItemDraft } from "./ShopProductCardGrid";

interface ShopCartCheckoutRailProps {
  isWalkIn: boolean;
  shop: ShopCardDto | null;
  warehouse: SalesWarehouseDto | null;
  permissions: SalesPermissionsDto;
  cart: CartItemDraft[];
  lastClearedCart: CartItemDraft[] | null;
  busy: boolean;
  onUpdateLine: (productId: string, patch: Partial<CartItemDraft>) => void;
  onStepQty: (productId: string, delta: number) => void;
  onRemoveLine: (productId: string) => void;
  onClearCart: () => void;
  onUndoClear: () => void;
  onOpenCharge: () => void;
  onBookOrder: () => void;
}

function CartLineRow({
  line,
  isWalkIn,
  isEditing,
  onToggleEdit,
  onUpdateLine,
  onStepQty,
  onRemoveLine,
}: {
  line: CartItemDraft;
  isWalkIn: boolean;
  isEditing: boolean;
  onToggleEdit: () => void;
  onUpdateLine: (productId: string, patch: Partial<CartItemDraft>) => void;
  onStepQty: (productId: string, delta: number) => void;
  onRemoveLine: (productId: string) => void;
}): ReactElement {
  const lineTotal = line.negotiatedUnitPrice * line.orderedQty * line.uomFactor;
  const totalBaseUnits = line.orderedQty * line.uomFactor;
  const belowFloor = !isWalkIn && line.floorPrice !== null && line.negotiatedUnitPrice < line.floorPrice;

  return (
    <div className={`rounded-xl border px-3 py-2.5 transition ${belowFloor ? "border-destructive-border bg-destructive-subtle/40" : "border-border-subtle bg-card-subtle/40"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-foreground">{line.productName}</p>
          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
            {shortUomLabel(line.orderedUom)}
            {line.uomFactor > 1 ? ` (${totalBaseUnits} base)` : ""} · {formatRs(line.negotiatedUnitPrice)}
          </p>
        </div>
        <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-foreground">
          {formatRs(lineTotal)}
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-card p-0.5">
          <button type="button" aria-label={`Decrease ${line.productName}`} onClick={() => onStepQty(line.productId, -1)} className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-card-subtle hover:text-foreground">
            <SalesIcon name="minus" className="h-3 w-3" />
          </button>
          <span className="min-w-[1.5rem] text-center font-mono text-xs font-bold text-foreground">{line.orderedQty}</span>
          <button type="button" aria-label={`Increase ${line.productName}`} onClick={() => onStepQty(line.productId, 1)} className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-card-subtle hover:text-foreground">
            <SalesIcon name="plus" className="h-3 w-3" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {belowFloor && (
            <span className="rounded-full bg-destructive-subtle px-2 py-0.5 text-[10px] font-semibold text-destructive">PIN Req</span>
          )}
          {!isWalkIn && (
            <button type="button" onClick={onToggleEdit} aria-label={`Edit rate for ${line.productName}`} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium ${isEditing ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:bg-card-subtle hover:text-foreground"}`}>
              <SalesIcon name="edit" className="h-3 w-3" />
              Rate
            </button>
          )}
          <button type="button" aria-label={`Remove ${line.productName}`} onClick={() => onRemoveLine(line.productId)} className="rounded-lg p-1 text-muted-foreground hover:bg-destructive-subtle hover:text-destructive">
            <SalesIcon name="trash" className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {isEditing && !isWalkIn && (
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border-subtle pt-2">
          <div className="flex items-center gap-1.5">
            <label htmlFor={`rate-${line.productId}`} className="text-[11px] text-muted-foreground">Unit Rate</label>
            <input
              id={`rate-${line.productId}`}
              type="number"
              step="0.01"
              min="0.01"
              value={line.negotiatedUnitPrice}
              onChange={(e) => onUpdateLine(line.productId, { negotiatedUnitPrice: Math.max(0.01, Number(e.target.value) || 0.01) })}
              className="w-24 rounded-lg border border-input bg-input-background px-2 py-1 font-mono text-xs font-semibold text-foreground"
            />
          </div>
          {line.floorPrice !== null && (
            <span className={`font-mono text-[10px] font-semibold ${belowFloor ? "text-destructive" : "text-success"}`}>
              Floor {formatRs(line.floorPrice)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function CreditSummaryChip({ shop }: { shop: ShopCardDto }): ReactElement {
  const locked = shop.hasChequeBounceLock || !shop.allowCreditBilling;
  return (
    <div className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-[11px] font-medium ${
      locked ? "border-destructive-border bg-destructive-subtle text-destructive" : "border-border-subtle bg-card-subtle/60 text-muted-foreground"
    }`}>
      <span>{locked ? (shop.hasChequeBounceLock ? "Bounce Locked" : "Cash Only Account") : "Available Khata Credit"}</span>
      <span className="font-mono font-bold text-foreground">{formatRs(shop.availableCreditRs)}</span>
    </div>
  );
}

function CheckoutCtaGroup({
  permissions,
  isWalkIn,
  isVan,
  netTotal,
  disabled,
  onOpenCharge,
  onBookOrder,
}: {
  permissions: SalesPermissionsDto;
  isWalkIn: boolean;
  isVan: boolean;
  netTotal: number;
  disabled: boolean;
  onOpenCharge: () => void;
  onBookOrder: () => void;
}): ReactElement {
  const chargeLabel = isVan ? `Van Sale · ${formatRs(netTotal)}` : `Charge · ${formatRs(netTotal)}`;
  const bookOnly = !permissions.canDeskBill && permissions.canBookOrder && !isWalkIn;
  return (
    <div className="space-y-2">
      {permissions.canDeskBill && (
        <button
          type="button"
          disabled={disabled}
          onClick={onOpenCharge}
          className="flex h-12 w-full items-center justify-between rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground shadow-sm transition hover:bg-primary-hover disabled:opacity-45"
        >
          <span>{chargeLabel}</span>
          <kbd className="rounded-md bg-primary-foreground/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold">F4</kbd>
        </button>
      )}
      {!isWalkIn && permissions.canBookOrder && (
        <button
          type="button"
          disabled={disabled}
          onClick={onBookOrder}
          className={`w-full rounded-xl px-4 py-2.5 text-xs font-semibold transition disabled:opacity-45 ${
            bookOnly
              ? "h-12 bg-primary text-sm font-bold text-primary-foreground shadow-sm hover:bg-primary-hover"
              : "border border-border bg-background text-foreground hover:bg-card-subtle"
          }`}
        >
          Book Order (Soft-Lock Stock)
        </button>
      )}
    </div>
  );
}

export function ShopCartCheckoutRail({
  isWalkIn,
  shop,
  warehouse,
  permissions,
  cart,
  lastClearedCart,
  busy,
  onUpdateLine,
  onStepQty,
  onRemoveLine,
  onClearCart,
  onUndoClear,
  onOpenCharge,
  onBookOrder,
}: ShopCartCheckoutRailProps): ReactElement {
  const [editingId, setEditingId] = useState<string | null>(null);

  const netTotal = cart.reduce((acc, l) => acc + l.negotiatedUnitPrice * l.orderedQty * l.uomFactor, 0);
  const totalBaseUnits = cart.reduce((acc, l) => acc + l.orderedQty * l.uomFactor, 0);
  const isVan = warehouse?.warehouseType === "VAN_VEHICLE";

  return (
    <aside className="flex flex-col rounded-2xl border border-border-subtle bg-card shadow-sm lg:sticky lg:top-0 lg:max-h-[calc(100dvh-10.5rem)]">
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
        <div className="flex items-center gap-2">
          <SalesIcon name="receipt" className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-bold text-foreground">Current Bill</h2>
          <span className="rounded-full bg-primary-subtle px-2 py-0.5 font-mono text-[11px] font-bold text-primary">
            {cart.length}
          </span>
        </div>
        {cart.length > 0 && (
          <button type="button" onClick={onClearCart} className="text-xs font-semibold text-muted-foreground hover:text-destructive">
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {cart.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card-subtle/30 px-4 py-10 text-center">
            <SalesIcon name="package" className="h-7 w-7 text-muted-foreground/60" />
            <p className="mt-2 text-xs font-semibold text-foreground">Bill is empty</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">Tap any product card or scan a barcode to add items.</p>
            {lastClearedCart && lastClearedCart.length > 0 && (
              <button
                type="button"
                onClick={onUndoClear}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-foreground shadow-sm hover:bg-card-subtle"
              >
                <SalesIcon name="undo" className="h-3.5 w-3.5" />
                Undo Clear ({lastClearedCart.length} items)
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {cart.map((line) => (
              <CartLineRow
                key={line.productId}
                line={line}
                isWalkIn={isWalkIn}
                isEditing={editingId === line.productId}
                onToggleEdit={() => setEditingId((cur) => (cur === line.productId ? null : line.productId))}
                onUpdateLine={onUpdateLine}
                onStepQty={onStepQty}
                onRemoveLine={onRemoveLine}
              />
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-border-subtle bg-card-subtle/30 p-4">
        {!isWalkIn && shop && <CreditSummaryChip shop={shop} />}

        <div className="flex items-baseline justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Total Due</p>
            <p className="font-mono text-[11px] text-muted-foreground">
              {cart.length} line(s) · {totalBaseUnits} base unit(s)
            </p>
          </div>
          <p className="font-mono text-2xl font-bold tabular-nums text-foreground">{formatRs(netTotal)}</p>
        </div>

        <CheckoutCtaGroup
          permissions={permissions}
          isWalkIn={isWalkIn}
          isVan={isVan}
          netTotal={netTotal}
          disabled={busy || cart.length === 0}
          onOpenCharge={onOpenCharge}
          onBookOrder={onBookOrder}
        />
      </div>
    </aside>
  );
}
