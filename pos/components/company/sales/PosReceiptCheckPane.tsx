"use client";

import { useState, type ReactElement } from "react";
import type { SalesPermissionsDto, SalesWarehouseDto, ShopCardDto } from "@/lib/company/sales/sales-types";
import { PosCheckLineItem } from "./PosCheckLineItem";
import {
  calcCartTotals,
  type CartItemDraft,
  type DiscountMode,
  formatRs,
  TIER_LABELS,
} from "./sales-format";
import { SalesIcon } from "./SalesIcons";

function ReceiptSawtoothEdge(): ReactElement {
  return (
    <svg aria-hidden="true" viewBox="0 0 320 12" preserveAspectRatio="none" className="h-3 w-full shrink-0 text-receipt-paper">
      <polygon
        fill="currentColor"
        points="0,0 320,0 320,2 310,12 300,2 290,12 280,2 270,12 260,2 250,12 240,2 230,12 220,2 210,12 200,2 190,12 180,2 170,12 160,2 150,12 140,2 130,12 120,2 110,12 100,2 90,12 80,2 70,12 60,2 50,12 40,2 30,12 20,2 10,12 0,2"
      />
    </svg>
  );
}

function BillDiscountRow({
  mode,
  value,
  computedAmount,
  onChangeMode,
  onChangeValue,
}: {
  mode: DiscountMode;
  value: string;
  computedAmount: number;
  onChangeMode: (m: DiscountMode) => void;
  onChangeValue: (v: string) => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const activeMode = mode === "NONE" ? "FLAT_RS" : mode;
  return (
    <div className="rounded-xl border border-border-subtle bg-background/80 p-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-[10px]"
      >
        <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-muted-foreground">
          <SalesIcon name="tag" className="h-3 w-3 text-primary" />
          Total Bill Discount
        </span>
        <span className="inline-flex items-center gap-1.5">
          {computedAmount > 0 && (
            <span className="font-mono font-bold text-success">-{formatRs(computedAmount)}</span>
          )}
          <SalesIcon
            name="chevronDown"
            className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${open ? "rotate-180 text-primary" : ""}`}
          />
        </span>
      </button>
      {open && (
        <div className="mt-1.5 flex items-center gap-1.5">
          <div className="flex shrink-0 rounded-lg border border-border bg-card p-0.5 text-[10px] font-bold">
            {(["FLAT_RS", "PERCENT"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeMode(m)}
                className={`rounded-md px-2 py-1 transition ${activeMode === m && (mode !== "NONE" || value !== "")
                  ? "bg-primary text-primary-foreground"
                  : activeMode === m
                    ? "bg-primary-subtle text-primary"
                    : "text-muted-foreground hover:text-foreground"
                  }`}
              >
                {m === "FLAT_RS" ? "Rs." : "%"}
              </button>
            ))}
          </div>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            max={activeMode === "PERCENT" ? "99.99" : undefined}
            step="0.01"
            aria-label="Total bill discount"
            value={value}
            onChange={(e) => {
              const next = e.target.value;
              onChangeMode(next ? activeMode : "NONE");
              onChangeValue(next);
            }}
            placeholder={activeMode === "PERCENT" ? "Bill % off" : "Bill Rs. off"}
            className="min-h-10 md:min-h-0 min-w-0 flex-1 rounded-lg border border-input bg-input-background px-2.5 py-1 font-mono text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
          />
          {value !== "" && (
            <button
              type="button"
              aria-label="Clear bill discount"
              onClick={() => { onChangeMode("NONE"); onChangeValue(""); }}
              className="rounded-md p-1 text-muted-foreground hover:bg-card-subtle hover:text-foreground"
            >
              <SalesIcon name="x" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function CheckActionFooter({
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
  const bookOnly = !permissions.canDeskBill && permissions.canBookOrder && !isWalkIn;
  const chargeText = isVan ? "Complete Van Sale" : "Complete Sale · Charge";

  return (
    <div className="space-y-2 pt-2">
      {permissions.canDeskBill && (
        <button
          type="button"
          disabled={disabled}
          onClick={onOpenCharge}
          className="flex h-11 w-full items-center justify-between rounded-xl bg-success px-3.5 text-xs font-bold text-success-foreground shadow-card transition hover:opacity-95 disabled:opacity-45 cursor-pointer"
        >
          <span>{chargeText} ({formatRs(netTotal)})</span>
          <kbd className="rounded bg-success-foreground/20 px-1.5 py-0.5 font-mono text-[10px]">F4</kbd>
        </button>
      )}
      {!isWalkIn && permissions.canBookOrder && (
        <button
          type="button"
          disabled={disabled}
          onClick={onBookOrder}
          className={`min-h-11 md:min-h-0 w-full rounded-xl px-3.5 py-2 text-xs font-bold transition disabled:opacity-45 cursor-pointer ${bookOnly
            ? "h-11 bg-primary text-primary-foreground shadow-card hover:bg-primary-hover"
            : "bg-primary text-primary-foreground shadow-card hover:bg-primary-hover"
            }`}
        >
          Book Order (Soft-Lock Stock)
        </button>
      )}
    </div>
  );
}

function CheckHeader({
  cartCount,
  isWalkIn,
  shop,
}: {
  cartCount: number;
  isWalkIn: boolean;
  shop: ShopCardDto | null;
}): ReactElement {
  const creditLocked = Boolean(shop && (shop.hasChequeBounceLock || !shop.allowCreditBilling));
  const tierText = isWalkIn ? "MRP Locked" : shop ? TIER_LABELS[shop.buyerTier] : "Locked";

  return (
    <div className="border-b border-sidebar-border bg-sidebar px-3.5 py-3 text-sidebar-foreground">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-sidebar-foreground">Check / Bill</span>
          <span className="rounded-full bg-primary px-2 py-0.5 font-mono text-[10px] font-bold text-primary-foreground">
            {cartCount} item(s)
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-sidebar-border bg-sidebar-accent px-2 py-0.5 font-mono text-[10px] font-semibold text-sidebar-foreground">
          <SalesIcon name="lock" className="h-2.5 w-2.5 text-success" />
          {tierText}
        </span>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <p className="truncate text-xs font-semibold text-sidebar-foreground">
          {isWalkIn ? "Walk-In Cash Desk" : shop?.shopOrBuyerName}
        </p>
        {!isWalkIn && shop && (
          <span className={`shrink-0 font-mono text-[10px] font-semibold ${creditLocked ? "text-destructive" : "text-sidebar-muted"}`}>
            {shop.hasChequeBounceLock ? "Bounce Locked" : `Credit: ${formatRs(shop.availableCreditRs)}`}
          </span>
        )}
      </div>
    </div>
  );
}

function CheckTotalsBreakdown({
  totals,
  billDiscountType,
  billDiscountValue,
}: {
  totals: ReturnType<typeof calcCartTotals>;
  billDiscountType: DiscountMode;
  billDiscountValue: string;
}): ReactElement {
  return (
    <div className="space-y-1 text-xs">
      <div className="flex justify-between text-[11px] text-muted-foreground">
        <span>Gross Subtotal ({totals.baseUnits} base)</span>
        <span className="font-mono tabular-nums">{formatRs(totals.grossTotal)}</span>
      </div>
      {totals.itemDiscountTotal > 0 && (
        <div className="flex justify-between text-[11px] text-success">
          <span>Item Discounts</span>
          <span className="font-mono font-semibold tabular-nums">-{formatRs(totals.itemDiscountTotal)}</span>
        </div>
      )}
      {totals.billDiscount > 0 && (
        <div className="flex justify-between text-[11px] text-success">
          <span>Bill Discount{billDiscountType === "PERCENT" ? ` (${billDiscountValue || 0}%)` : ""}</span>
          <span className="font-mono font-semibold tabular-nums">-{formatRs(totals.billDiscount)}</span>
        </div>
      )}
      <div className="flex items-baseline justify-between border-t border-dashed border-receipt-border pt-1.5">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Net Payable</p>
          {totals.totalDiscount > 0 && (
            <p className="font-mono text-[10px] font-semibold text-success">Saved {formatRs(totals.totalDiscount)}</p>
          )}
        </div>
        <p className="font-mono text-xl font-bold tabular-nums text-receipt-ink">{formatRs(totals.netTotal)}</p>
      </div>
    </div>
  );
}

export function PosReceiptCheckPane({
  isWalkIn,
  shop,
  warehouse,
  permissions,
  cart,
  lastClearedCart,
  expandedProductId,
  billDiscountType,
  billDiscountValue,
  busy,
  onToggleExpandLine,
  onUpdateLine,
  onRemoveLine,
  onBillDiscountTypeChange,
  onBillDiscountValueChange,
  onUndoClear,
  onOpenCharge,
  onBookOrder,
}: {
  isWalkIn: boolean;
  shop: ShopCardDto | null;
  warehouse: SalesWarehouseDto | null;
  permissions: SalesPermissionsDto;
  cart: CartItemDraft[];
  lastClearedCart: CartItemDraft[] | null;
  expandedProductId: string | null;
  billDiscountType: DiscountMode;
  billDiscountValue: string;
  busy: boolean;
  onToggleExpandLine: (productId: string) => void;
  onUpdateLine: (productId: string, patch: Partial<CartItemDraft>) => void;
  onRemoveLine: (productId: string) => void;
  onBillDiscountTypeChange: (m: DiscountMode) => void;
  onBillDiscountValueChange: (v: string) => void;
  onUndoClear: () => void;
  onOpenCharge: () => void;
  onBookOrder: () => void;
}): ReactElement {
  const totals = calcCartTotals(cart, billDiscountType, billDiscountValue, isWalkIn);
  const isVan = warehouse?.warehouseType === "VAN_VEHICLE";

  return (
    <aside className="flex min-h-0 w-full shrink-0 flex-col bg-surface-recessed p-3 lg:w-[410px] xl:w-[445px]">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-xl border border-b-0 border-border bg-receipt-paper text-receipt-ink shadow-elevated">
        <CheckHeader cartCount={cart.length} isWalkIn={isWalkIn} shop={shop} />

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-8 text-center">
              <SalesIcon name="receipt" className="h-7 w-7 text-muted-foreground/50" />
              <p className="mt-2 text-xs font-semibold text-receipt-ink">Check is empty</p>
              <p className="mt-0.5 max-w-[240px] text-[11px] text-muted-foreground">
                Click any product on the left or scan a barcode to add it straight to the bill.
              </p>
              {lastClearedCart && lastClearedCart.length > 0 && (
                <button type="button" onClick={onUndoClear} className="mt-3 inline-flex items-center gap-1 rounded-full border border-receipt-border bg-background px-3 py-1 text-[11px] font-semibold text-receipt-ink hover:bg-card-subtle">
                  <SalesIcon name="undo" className="h-3 w-3" />
                  Undo ({lastClearedCart.length})
                </button>
              )}
            </div>
          ) : (
            cart.map((line) => (
              <PosCheckLineItem
                key={line.productId}
                line={line}
                expanded={expandedProductId === line.productId}
                isWalkIn={isWalkIn}
                canApplyDiscount={permissions.canApplyDiscount}
                onToggleExpand={() => onToggleExpandLine(line.productId)}
                onUpdate={(patch) => onUpdateLine(line.productId, patch)}
                onRemove={() => onRemoveLine(line.productId)}
              />
            ))
          )}
        </div>

        <div className="space-y-2.5 border-t border-border bg-surface-recessed/70 px-3.5 py-3">
          {cart.length > 0 && permissions.canApplyDiscount && (
            <BillDiscountRow
              mode={billDiscountType}
              value={billDiscountValue}
              computedAmount={totals.billDiscount}
              onChangeMode={onBillDiscountTypeChange}
              onChangeValue={onBillDiscountValueChange}
            />
          )}
          <CheckTotalsBreakdown totals={totals} billDiscountType={billDiscountType} billDiscountValue={billDiscountValue} />
          <CheckActionFooter
            permissions={permissions}
            isWalkIn={isWalkIn}
            isVan={isVan}
            netTotal={totals.netTotal}
            disabled={busy || cart.length === 0 || totals.hasInvalidDiscount}
            onOpenCharge={onOpenCharge}
            onBookOrder={onBookOrder}
          />
        </div>
      </div>
      <ReceiptSawtoothEdge />
    </aside>
  );
}
