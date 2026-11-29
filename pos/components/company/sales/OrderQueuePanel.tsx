"use client";

import { useState, type ReactElement } from "react";
import type { SalesOrderRowDto, SalesPermissionsDto } from "@/lib/company/sales/sales-types";
import { formatLockCountdown, formatQty, formatRs, ORDER_STATUS_META } from "./sales-format";
import { SalesIcon } from "./SalesIcons";
import type { PrintDocumentTarget } from "./SalesPrintPreviewModal";

type QueueFilter = "ACTIVE" | "CREDIT_HOLD" | "ALL";

function OrderDetailActions({
  order,
  permissions,
  busy,
  onOrderAction,
  onPrintDoc,
}: {
  order: SalesOrderRowDto;
  permissions: SalesPermissionsDto;
  busy: boolean;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
}): ReactElement {
  const isHeld = order.creditGateStatus.startsWith("HELD_");
  const canAct = order.fulfillmentStatus === "SOFT_LOCKED_PENDING" || order.fulfillmentStatus === "APPROVED_FOR_PICKING";

  return (
    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
      <button
        type="button"
        onClick={() => onPrintDoc({ orderId: order.id, defaultFormat: "A4" })}
        className="inline-flex min-h-11 md:min-h-0 items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-subtle"
      >
        <SalesIcon name="printer" className="h-3.5 w-3.5" />
        Print Order / Challan
      </button>

      {canAct && isHeld && (permissions.canApproveCreditHold || permissions.canManageAllFleet) && (
        <button type="button" disabled={busy} onClick={() => onOrderAction(order.id, "APPROVE_CREDIT_HOLD")} className="min-h-11 md:min-h-0 rounded-xl bg-success px-4 py-2 text-xs font-semibold text-success-foreground disabled:opacity-50">
          {permissions.canApproveCreditHold ? "Approve Credit Hold" : "Approve Hold (PIN)"}
        </button>
      )}
      {canAct && !isHeld && permissions.canDeskBill && (
        <button type="button" disabled={busy} onClick={() => onOrderAction(order.id, "CONVERT_TO_DESK_INVOICE")} className="min-h-11 md:min-h-0 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
          Convert to Desk Invoice
        </button>
      )}
      {canAct && permissions.canPreemptSoftLock && (
        <button type="button" disabled={busy} onClick={() => onOrderAction(order.id, "PREEMPT_SOFT_LOCK")} className="min-h-11 md:min-h-0 rounded-xl border border-warning-border bg-warning-subtle px-4 py-2 text-xs font-semibold text-warning disabled:opacity-50">
          POS Priority Preempt
        </button>
      )}
      {canAct && (
        <button type="button" disabled={busy} onClick={() => onOrderAction(order.id, "CANCEL_RELEASE")} className="min-h-11 md:min-h-0 rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-2 text-xs font-semibold text-destructive disabled:opacity-50">
          Cancel &amp; Release Lock
        </button>
      )}
    </div>
  );
}

function OrderDetailInspector({
  order,
  permissions,
  busy,
  onOrderAction,
  onPrintDoc,
}: {
  order: SalesOrderRowDto | null;
  permissions: SalesPermissionsDto;
  busy: boolean;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
}): ReactElement {
  if (!order) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
        <SalesIcon name="layers" className="h-8 w-8 text-muted-foreground/50" />
        <p className="mt-2 text-sm font-semibold text-foreground">Select an Order</p>
        <p className="mt-1 text-xs text-muted-foreground">Pick any order on the left to inspect its stock lock and run billing or override actions.</p>
      </div>
    );
  }

  const meta = ORDER_STATUS_META[order.fulfillmentStatus];
  const isHeld = order.creditGateStatus.startsWith("HELD_");

  return (
    <div className="flex flex-1 flex-col justify-between p-5">
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border-subtle pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-base font-bold text-foreground">{order.orderNumber}</h2>
              <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${meta.tone}`}>{meta.label}</span>
              {isHeld && (
                <span className="rounded-full border border-destructive-border bg-destructive-subtle px-2.5 py-0.5 text-[10px] font-bold text-destructive">
                  {order.creditGateStatus.replaceAll("_", " ")}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Booked {order.createdAt.slice(0, 10)} via {order.orderChannel.replaceAll("_", " ")} by <strong className="text-foreground">{order.bookedByName}</strong>
            </p>
          </div>
          <p className="font-mono text-xl font-bold tabular-nums text-foreground">{formatRs(order.netPayableAmount)}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-border-subtle bg-card-subtle/40 p-3.5 text-xs">
          <div>
            <p className="text-[10px] uppercase text-muted-foreground">Shop / Buyer</p>
            <p className="mt-0.5 font-semibold text-foreground">{order.customerName}</p>
            <p className="font-mono text-[11px] text-muted-foreground">{order.customerCode}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-muted-foreground">Source Warehouse</p>
            <p className="mt-0.5 font-semibold text-foreground">{order.warehouseName}</p>
            <p className="font-mono text-[11px] text-muted-foreground">Reserved: {formatQty(order.totalReservedBaseQty)} base</p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-muted-foreground">Soft-Lock Window</p>
            <p className={`mt-0.5 font-mono font-semibold ${order.isLockExpired ? "text-destructive" : "text-warning"}`}>
              {formatLockCountdown(order.earliestLockExpiresAt)}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-muted-foreground">Credit Gate</p>
            <p className={`mt-0.5 font-semibold ${isHeld ? "text-destructive" : "text-success"}`}>
              {order.creditGateStatus.replaceAll("_", " ")}
            </p>
          </div>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Items Summary ({order.lineCount})</p>
          <p className="mt-1 rounded-xl border border-border-subtle bg-background p-3 text-xs text-foreground">
            {order.linesSummary || `${order.lineCount} line item(s)`}
          </p>
        </div>
      </div>

      <OrderDetailActions
        order={order}
        permissions={permissions}
        busy={busy}
        onOrderAction={onOrderAction}
        onPrintDoc={onPrintDoc}
      />
    </div>
  );
}

export function OrderQueuePanel({
  orders,
  permissions,
  busy,
  onOrderAction,
  onPrintDoc,
}: {
  orders: SalesOrderRowDto[];
  permissions: SalesPermissionsDto;
  busy: boolean;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
}): ReactElement {
  const [filter, setFilter] = useState<QueueFilter>("ACTIVE");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const q = search.trim().toLowerCase();
  const heldCount = orders.filter((o) => o.creditGateStatus.startsWith("HELD_")).length;
  const visible = orders.filter((o) => {
    if (filter === "ACTIVE" && o.fulfillmentStatus !== "SOFT_LOCKED_PENDING" && o.fulfillmentStatus !== "APPROVED_FOR_PICKING" && o.fulfillmentStatus !== "PACKED_ON_LOAD_SHEET") return false;
    if (filter === "CREDIT_HOLD" && !o.creditGateStatus.startsWith("HELD_")) return false;
    if (!q) return true;
    return o.orderNumber.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q) || o.linesSummary.toLowerCase().includes(q);
  });

  const activeOrder = visible.find((o) => o.id === selectedId) ?? visible[0] ?? null;

  return (
    <div className="flex min-h-[480px] flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:flex-row">
      {/* Left Master List */}
      <div className="flex w-full shrink-0 flex-col border-b border-border lg:w-[44%] lg:border-b-0 lg:border-r">
        <div className="space-y-2 border-b border-border-subtle bg-card-subtle/30 p-3">
          <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-[11px] font-semibold no-scrollbar">
            {(["ACTIVE", "CREDIT_HOLD", "ALL"] as const).map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={`min-h-11 md:min-h-0 shrink-0 rounded-full px-3.5 py-1 transition ${filter === f ? "bg-primary text-primary-foreground" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}>
                {f === "ACTIVE" ? "Active Queue" : f === "CREDIT_HOLD" ? `Credit Holds (${heldCount})` : `All (${orders.length})`}
              </button>
            ))}
          </div>
          <div className="relative">
            <SalesIcon name="search" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input type="search" enterKeyHint="search" aria-label="Search orders" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search order #, shop, SKU..." className="min-h-11 md:min-h-0 w-full rounded-lg border border-input bg-input-background py-1.5 pl-8 pr-3 text-base md:text-xs text-foreground placeholder:text-muted-foreground" />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-border-subtle">
          {visible.length === 0 ? (
            <p className="p-8 text-center text-xs text-muted-foreground">No orders in this queue view.</p>
          ) : (
            visible.map((o) => {
              const selected = activeOrder?.id === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSelectedId(o.id)}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition ${
                    selected ? "bg-primary text-primary-foreground" : "hover:bg-card-subtle/60"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-bold">{o.orderNumber} · {o.customerName}</p>
                    <p className={`mt-0.5 truncate text-[11px] ${selected ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                      {ORDER_STATUS_META[o.fulfillmentStatus].label} · {o.earliestLockExpiresAt ? formatLockCountdown(o.earliestLockExpiresAt) : o.warehouseName}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-bold tabular-nums">{formatRs(o.netPayableAmount)}</span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Detail Inspector */}
      <div className="flex min-w-0 flex-1 overflow-y-auto">
        <OrderDetailInspector order={activeOrder} permissions={permissions} busy={busy} onOrderAction={onOrderAction} onPrintDoc={onPrintDoc} />
      </div>
    </div>
  );
}
