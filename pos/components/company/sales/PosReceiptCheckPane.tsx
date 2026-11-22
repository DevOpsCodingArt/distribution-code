"use client";

import type { ReactElement } from "react";
import type { SalesPermissionsDto, SalesWarehouseDto, ShopCardDto } from "@/lib/company/sales/sales-types";
import { shortUomLabel } from "@/lib/core-engine/uom-engine";
import { type CartItemDraft, formatRs } from "./sales-format";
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

function CheckTicketLine({
  line,
  active,
  isWalkIn,
  onEdit,
  onRemove,
}: {
  line: CartItemDraft;
  active: boolean;
  isWalkIn: boolean;
  onEdit: () => void;
  onRemove: () => void;
}): ReactElement {
  const lineTotal = line.negotiatedUnitPrice * line.orderedQty * line.uomFactor;
  const belowFloor = !isWalkIn && line.floorPrice !== null && line.negotiatedUnitPrice < line.floorPrice;

  return (
    <div className={`group flex items-start justify-between gap-2 rounded-lg px-2 py-1.5 transition ${active ? "bg-primary-subtle/70" : "hover:bg-card-subtle/60"}`}>
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
        <p className="truncate text-xs font-semibold text-receipt-ink">{line.productName}</p>
        <p className="font-mono text-[10px] text-muted-foreground">
          {line.orderedQty} {shortUomLabel(line.orderedUom)} @ {formatRs(line.negotiatedUnitPrice)}
          {belowFloor ? " · PIN req" : ""}
        </p>
      </button>
      <div className="flex shrink-0 items-center gap-1.5">
        <span className="font-mono text-xs font-bold tabular-nums text-receipt-ink">{formatRs(lineTotal)}</span>
        <button type="button" aria-label={`Remove ${line.productName}`} onClick={onRemove} className="rounded p-0.5 text-muted-foreground opacity-70 hover:bg-destructive-subtle hover:text-destructive hover:opacity-100">
          <SalesIcon name="x" className="h-3 w-3" />
        </button>
      </div>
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
  const chargeText = isVan ? "Complete Van Sale" : "Place Sale · Charge";

  return (
    <div className="space-y-2 pt-2">
      {permissions.canDeskBill && (
        <button
          type="button"
          disabled={disabled}
          onClick={onOpenCharge}
          className="flex h-11 w-full items-center justify-between rounded-xl bg-primary px-3.5 text-xs font-bold text-primary-foreground shadow-sm transition hover:bg-primary-hover disabled:opacity-45"
        >
          <span>{chargeText} ({formatRs(netTotal)})</span>
          <kbd className="rounded bg-primary-foreground/20 px-1.5 py-0.5 font-mono text-[10px]">F4</kbd>
        </button>
      )}
      {!isWalkIn && permissions.canBookOrder && (
        <button
          type="button"
          disabled={disabled}
          onClick={onBookOrder}
          className={`w-full rounded-xl px-3.5 py-2 text-xs font-semibold transition disabled:opacity-45 ${
            bookOnly
              ? "h-11 bg-primary font-bold text-primary-foreground shadow-sm hover:bg-primary-hover"
              : "border border-receipt-border bg-background text-receipt-ink hover:bg-card-subtle"
          }`}
        >
          Book Order (Soft-Lock Stock)
        </button>
      )}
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
  selectedProductId,
  busy,
  onSelectLine,
  onRemoveLine,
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
  selectedProductId: string | null;
  busy: boolean;
  onSelectLine: (productId: string) => void;
  onRemoveLine: (productId: string) => void;
  onUndoClear: () => void;
  onOpenCharge: () => void;
  onBookOrder: () => void;
}): ReactElement {
  const netTotal = cart.reduce((acc, l) => acc + l.negotiatedUnitPrice * l.orderedQty * l.uomFactor, 0);
  const baseUnits = cart.reduce((acc, l) => acc + l.orderedQty * l.uomFactor, 0);
  const isVan = warehouse?.warehouseType === "VAN_VEHICLE";
  const creditLocked = Boolean(shop && (shop.hasChequeBounceLock || !shop.allowCreditBilling));

  return (
    <aside className="flex min-h-0 w-full shrink-0 flex-col bg-card-subtle/60 p-3 lg:w-[300px]">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-xl border border-b-0 border-receipt-border bg-receipt-paper text-receipt-ink shadow-sm">
        <div className="border-b border-dashed border-receipt-border px-3.5 py-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-receipt-ink">Check</span>
            <span className="rounded-full bg-primary-subtle px-2 py-0.5 font-mono text-[10px] font-bold text-primary">
              {cart.length} item(s)
            </span>
          </div>
          <p className="mt-1 truncate text-xs font-semibold text-receipt-ink">
            {isWalkIn ? "Walk-In Cash Desk (MRP)" : shop?.shopOrBuyerName}
          </p>
          {!isWalkIn && shop && (
            <p className={`mt-0.5 font-mono text-[10px] font-semibold ${creditLocked ? "text-destructive" : "text-muted-foreground"}`}>
              {shop.hasChequeBounceLock ? "Bounce Locked · Cash Only" : `Avail Credit: ${formatRs(shop.availableCreditRs)}`}
            </p>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2.5">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-8 text-center">
              <SalesIcon name="receipt" className="h-6 w-6 text-muted-foreground/50" />
              <p className="mt-2 text-xs font-semibold text-receipt-ink">Check is empty</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Select items on left or scan barcode.</p>
              {lastClearedCart && lastClearedCart.length > 0 && (
                <button
                  type="button"
                  onClick={onUndoClear}
                  className="mt-3 inline-flex items-center gap-1 rounded-full border border-receipt-border bg-background px-3 py-1 text-[11px] font-semibold text-receipt-ink hover:bg-card-subtle"
                >
                  <SalesIcon name="undo" className="h-3 w-3" />
                  Undo ({lastClearedCart.length})
                </button>
              )}
            </div>
          ) : (
            cart.map((line) => (
              <CheckTicketLine
                key={line.productId}
                line={line}
                active={selectedProductId === line.productId}
                isWalkIn={isWalkIn}
                onEdit={() => onSelectLine(line.productId)}
                onRemove={() => onRemoveLine(line.productId)}
              />
            ))
          )}
        </div>

        <div className="border-t border-dashed border-receipt-border px-3.5 py-3">
          <div className="flex items-baseline justify-between">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Total</p>
              <p className="font-mono text-[10px] text-muted-foreground">{baseUnits} base units</p>
            </div>
            <p className="font-mono text-xl font-bold tabular-nums text-receipt-ink">{formatRs(netTotal)}</p>
          </div>

          <CheckActionFooter
            permissions={permissions}
            isWalkIn={isWalkIn}
            isVan={isVan}
            netTotal={netTotal}
            disabled={busy || cart.length === 0}
            onOpenCharge={onOpenCharge}
            onBookOrder={onBookOrder}
          />
        </div>
      </div>
      <ReceiptSawtoothEdge />
    </aside>
  );
}
