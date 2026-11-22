"use client";

import { useState, type ReactElement } from "react";
import type { SalesOrderRowDto, SalesPermissionsDto } from "@/lib/company/sales/sales-types";
import { formatLockCountdown, formatQty, formatRs, ORDER_STATUS_META } from "./sales-format";
import { SalesIcon } from "./SalesIcons";

type QueueFilter = "ACTIVE" | "CREDIT_HOLD" | "ALL";

function OrderRowActions({
  order,
  permissions,
  busy,
  onOrderAction,
}: {
  order: SalesOrderRowDto;
  permissions: SalesPermissionsDto;
  busy: boolean;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
}): ReactElement | null {
  const canAct = order.fulfillmentStatus === "SOFT_LOCKED_PENDING" || order.fulfillmentStatus === "APPROVED_FOR_PICKING";
  if (!canAct) return null;
  const isHeld = order.creditGateStatus.startsWith("HELD_");

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {isHeld && permissions.canManageAllFleet && (
        <button type="button" disabled={busy} onClick={() => onOrderAction(order.id, "APPROVE_CREDIT_HOLD")} className="rounded-xl bg-success px-3 py-1.5 text-xs font-semibold text-success-foreground disabled:opacity-50">
          Approve Hold
        </button>
      )}
      {!isHeld && permissions.canDeskBill && (
        <button type="button" disabled={busy} onClick={() => onOrderAction(order.id, "CONVERT_TO_DESK_INVOICE")} className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
          Invoice at Desk
        </button>
      )}
      {permissions.canPreemptSoftLock && (
        <button type="button" disabled={busy} onClick={() => onOrderAction(order.id, "PREEMPT_SOFT_LOCK")} className="rounded-xl border border-warning-border bg-warning-subtle px-3 py-1.5 text-xs font-semibold text-warning disabled:opacity-50">
          Preempt
        </button>
      )}
      <button type="button" disabled={busy} onClick={() => onOrderAction(order.id, "CANCEL_RELEASE")} className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive-subtle disabled:opacity-50">
        Release
      </button>
    </div>
  );
}

export function OrderQueuePanel({
  orders,
  permissions,
  busy,
  onOrderAction,
}: {
  orders: SalesOrderRowDto[];
  permissions: SalesPermissionsDto;
  busy: boolean;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
}): ReactElement {
  const [filter, setFilter] = useState<QueueFilter>("ACTIVE");
  const [search, setSearch] = useState("");

  const q = search.trim().toLowerCase();
  const heldCount = orders.filter((o) => o.creditGateStatus.startsWith("HELD_")).length;
  const visible = orders.filter((o) => {
    if (filter === "ACTIVE" && o.fulfillmentStatus !== "SOFT_LOCKED_PENDING" && o.fulfillmentStatus !== "APPROVED_FOR_PICKING" && o.fulfillmentStatus !== "PACKED_ON_LOAD_SHEET") {
      return false;
    }
    if (filter === "CREDIT_HOLD" && !o.creditGateStatus.startsWith("HELD_")) return false;
    if (!q) return true;
    return (
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerCode.toLowerCase().includes(q) ||
      o.linesSummary.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          {(["ACTIVE", "CREDIT_HOLD", "ALL"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full px-3.5 py-1.5 transition ${
                filter === f ? "bg-foreground text-background shadow-sm" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {f === "ACTIVE" ? "Active Queue" : f === "CREDIT_HOLD" ? `Credit Holds (${heldCount})` : `All Orders (${orders.length})`}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <SalesIcon name="search" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="Filter order queue"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, shop, SKU..."
            className="w-full rounded-full border border-input bg-card py-2 pl-9 pr-3 text-xs text-foreground shadow-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-card p-12 text-center shadow-sm">
          <p className="text-sm font-semibold text-foreground">No orders in this queue view</p>
          <p className="mt-1 text-xs text-muted-foreground">Booked field, portal, and desk orders appear here with live stock locks.</p>
        </div>
      ) : (
        <div className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle bg-card shadow-sm">
          {visible.map((o) => {
            const meta = ORDER_STATUS_META[o.fulfillmentStatus];
            const isHeld = o.creditGateStatus.startsWith("HELD_");
            const canAct = o.fulfillmentStatus === "SOFT_LOCKED_PENDING" || o.fulfillmentStatus === "APPROVED_FOR_PICKING";
            return (
              <div key={o.id} className="flex flex-col gap-3 p-4 hover:bg-background/40 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-foreground">{o.orderNumber}</span>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${meta.tone}`}>{meta.label}</span>
                    {o.earliestLockExpiresAt && canAct && (
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${o.isLockExpired ? "border-destructive-border bg-destructive-subtle text-destructive" : "border-warning-border bg-warning-subtle text-warning"}`}>
                        <SalesIcon name="clock" className="h-3 w-3" />
                        {formatLockCountdown(o.earliestLockExpiresAt)}
                      </span>
                    )}
                    {isHeld && (
                      <span className="rounded-full border border-destructive-border bg-destructive-subtle px-2 py-0.5 text-[10px] font-bold text-destructive">
                        {o.creditGateStatus.replaceAll("_", " ")}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-foreground">
                    {o.customerName} <span className="font-mono font-normal text-muted-foreground">· {o.customerCode} · {o.warehouseName}</span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {o.linesSummary || `${o.lineCount} items`} · Reserved <strong className="font-mono text-foreground">{formatQty(o.totalReservedBaseQty)}</strong> · by {o.bookedByName}
                  </p>
                </div>

                <div className="flex flex-col items-start gap-2 lg:items-end">
                  <p className="font-mono text-base font-bold tabular-nums text-foreground">{formatRs(o.netPayableAmount)}</p>
                  <OrderRowActions order={o} permissions={permissions} busy={busy} onOrderAction={onOrderAction} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
