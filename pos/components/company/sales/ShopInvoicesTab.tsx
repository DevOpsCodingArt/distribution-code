"use client";

import { useState, type ReactElement } from "react";
import type {
  SalesOrderRowDto,
  SalesPermissionsDto,
  ShopCardDto,
  ShopInvoiceRowDto,
} from "@/lib/company/sales/sales-types";
import { EPOD_STATUS_META, formatRs, ORDER_STATUS_META } from "./sales-format";
import { SalesIcon } from "./SalesIcons";

type InvoiceFilter = "ALL" | "UNPAID" | "IN_TRANSIT" | "DELIVERED";

function ShopLedgerMetrics({ shop }: { shop: ShopCardDto }): ReactElement {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div className="rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
        <p className="text-[11px] font-medium text-muted-foreground">Outstanding Khata</p>
        <p className={`mt-1 font-mono text-lg font-bold tabular-nums ${shop.hasChequeBounceLock ? "text-destructive" : "text-foreground"}`}>
          {formatRs(shop.currentOutstandingBalance)}
        </p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">Limit: {formatRs(shop.creditLimitAmount)}</p>
      </div>
      <div className="rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
        <p className="text-[11px] font-medium text-muted-foreground">Available Credit</p>
        <p className="mt-1 font-mono text-lg font-bold tabular-nums text-primary">{formatRs(shop.availableCreditRs)}</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{shop.allowCreditBilling ? `Aging limit ${shop.creditAgingLimitDays}d` : "Cash Only"}</p>
      </div>
      <div className="rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
        <p className="text-[11px] font-medium text-muted-foreground">Open Unpaid Bills</p>
        <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">{shop.openUnpaidBillsCount}</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">Max allowed: {shop.maxOpenUnpaidBills}</p>
      </div>
      <div className="rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
        <p className="text-[11px] font-medium text-muted-foreground">Account Risk</p>
        <p className={`mt-1 text-base font-bold ${shop.hasChequeBounceLock ? "text-destructive" : shop.overdueBillsCount > 0 ? "text-warning" : "text-success"}`}>
          {shop.hasChequeBounceLock ? "Bounce Locked" : shop.overdueBillsCount > 0 ? `${shop.overdueBillsCount} Overdue` : "Good Standing"}
        </p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{shop.beatName ?? "Unassigned Beat"}</p>
      </div>
    </div>
  );
}

export function ShopInvoicesTab({
  shop,
  invoices,
  orders,
  permissions,
  busy,
  onOrderAction,
  onOpenPay,
}: {
  shop: ShopCardDto | null;
  invoices: ShopInvoiceRowDto[];
  orders: SalesOrderRowDto[];
  permissions: SalesPermissionsDto;
  busy: boolean;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE") => void;
  onOpenPay: () => void;
}): ReactElement {
  const [filter, setFilter] = useState<InvoiceFilter>("ALL");
  const activeOrders = orders.filter(
    (o) => o.fulfillmentStatus === "SOFT_LOCKED_PENDING" || o.fulfillmentStatus === "APPROVED_FOR_PICKING"
  );
  const visibleInvoices = invoices.filter((inv) => {
    if (filter === "UNPAID") return Number(inv.balanceDueOnKhata) > 0.005;
    if (filter === "IN_TRANSIT") return inv.epodStatus === "IN_TRANSIT";
    if (filter === "DELIVERED") return inv.epodStatus === "COUNTER_HANDOVER" || inv.epodStatus.startsWith("DELIVERED_");
    return true;
  });

  return (
    <div className="space-y-5">
      {shop && <ShopLedgerMetrics shop={shop} />}

      {activeOrders.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border-subtle bg-background/60 px-4 py-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Open Soft-Locked Orders ({activeOrders.length})
            </span>
          </div>
          <div className="divide-y divide-border-subtle">
            {activeOrders.map((o) => {
              const meta = ORDER_STATUS_META[o.fulfillmentStatus];
              const isHeld = o.creditGateStatus.startsWith("HELD_");
              return (
                <div key={o.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-foreground">{o.orderNumber}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.tone}`}>{meta.label}</span>
                      {isHeld && <span className="rounded-full border border-destructive-border bg-destructive-subtle px-2 py-0.5 text-[10px] font-semibold text-destructive">Credit Hold</span>}
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                      {o.createdAt.slice(0, 10)} · {formatRs(o.netPayableAmount)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {permissions.canDeskBill && !isHeld && (
                      <button type="button" disabled={busy} onClick={() => onOrderAction(o.id, "CONVERT_TO_DESK_INVOICE")} className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
                        Convert to Desk Bill
                      </button>
                    )}
                    <button type="button" disabled={busy} onClick={() => onOrderAction(o.id, "CANCEL_RELEASE")} className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-1.5 text-xs font-semibold text-destructive disabled:opacity-50">
                      Release Lock
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-background/60 px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
            {(["ALL", "UNPAID", "IN_TRANSIT", "DELIVERED"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-full px-3 py-1 transition ${filter === f ? "bg-foreground text-background" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}
              >
                {f === "ALL" ? `All Invoices (${invoices.length})` : f === "UNPAID" ? "Unpaid" : f === "IN_TRANSIT" ? "In Transit" : "Delivered"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {permissions.canCollectKhata && shop && (
              <button type="button" onClick={onOpenPay} className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover">
                + Record Payment
              </button>
            )}
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle">
              <SalesIcon name="printer" className="h-3.5 w-3.5" />
              Print
            </button>
          </div>
        </div>

        {visibleInvoices.length === 0 ? (
          <p className="p-10 text-center text-xs text-muted-foreground">No invoices match this filter for this shop.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border-subtle bg-card-subtle/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Invoice #</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Delivery / e-POD</th>
                <th className="px-4 py-2.5 text-right">Net Total</th>
                <th className="px-4 py-2.5 text-right">Paid</th>
                <th className="px-4 py-2.5 text-right">Khata Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {visibleInvoices.map((inv) => {
                const ep = EPOD_STATUS_META[inv.epodStatus];
                const paid = Number(inv.cashPaidAmount) + Number(inv.cardOrQrPaidAmount);
                const due = Number(inv.balanceDueOnKhata);
                return (
                  <tr key={inv.id} className="hover:bg-background/50">
                    <td className="px-4 py-3 font-mono font-semibold text-foreground">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3 font-mono text-muted-foreground">{inv.invoiceDate}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${ep.tone}`}>{ep.label}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-foreground">{formatRs(inv.netPayableAmount)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-success">{formatRs(paid)}</td>
                    <td className={`px-4 py-3 text-right font-mono font-bold tabular-nums ${due > 0 ? "text-warning" : "text-muted-foreground"}`}>
                      {formatRs(due)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
