"use client";

import Image from "next/image";
import { useState, type ReactElement } from "react";
import type {
  SalesOrderRowDto,
  SalesPermissionsDto,
  ShopCardDto,
  ShopInvoiceRowDto,
} from "@/lib/company/sales/sales-types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { computeCreditPct, EPOD_STATUS_META, formatRs, ORDER_STATUS_META, TIER_LABELS } from "./sales-format";
import { SalesIcon } from "./SalesIcons";
import type { PrintDocumentTarget } from "./SalesPrintPreviewModal";
import { Shop360MobileCards } from "./Shop360MobileCards";

type InvoiceFilter = "ALL" | "UNPAID" | "IN_TRANSIT" | "DELIVERED";

function ShopCreditCard({
  shop,
  canCollectKhata,
  onOpenPay,
}: {
  shop: ShopCardDto;
  canCollectKhata: boolean;
  onOpenPay: () => void;
}): ReactElement {
  const pct = computeCreditPct(shop.currentOutstandingBalance, shop.creditLimitAmount);
  const barTone = shop.hasChequeBounceLock || pct >= 90 ? "bg-destructive" : pct >= 70 ? "bg-warning" : "bg-primary";
  const statusLabel = shop.hasChequeBounceLock ? "Bounce Locked" : shop.allowCreditBilling ? "Credit Active" : "Cash Only";

  return (
    <div className="space-y-3 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between border-b border-border-subtle pb-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Khata &amp; Credit Control</h2>
        {canCollectKhata && (
          <button type="button" onClick={onOpenPay} className="min-h-11 md:min-h-0 rounded-lg bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary-hover">
            + Record Payment
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <p className="text-[10px] uppercase text-muted-foreground">Outstanding Khata</p>
          <p className={`mt-0.5 font-mono text-lg font-bold tabular-nums ${shop.hasChequeBounceLock ? "text-destructive" : "text-foreground"}`}>
            {formatRs(shop.currentOutstandingBalance)}
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-muted-foreground">Available Credit</p>
          <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-primary">{formatRs(shop.availableCreditRs)}</p>
        </div>
      </div>
      <div>
        <div className="flex justify-between font-mono text-[11px] text-muted-foreground">
          <span>Limit {formatRs(shop.creditLimitAmount)} · {shop.creditAgingLimitDays}d aging</span>
          <span className="font-semibold text-foreground">{pct}%</span>
        </div>
        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted">
          <div className={`h-full rounded-full ${barTone}`} style={{ width: `${pct}%` }} />
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Open Bills: <strong className="font-mono text-foreground">{shop.openUnpaidBillsCount}/{shop.maxOpenUnpaidBills}</strong> · Overdue: <strong className="font-mono text-foreground">{shop.overdueBillsCount}</strong> · {statusLabel}
      </p>
    </div>
  );
}

function ShopOpenOrdersCard({
  activeOrders,
  canDeskBill,
  busy,
  onOrderAction,
  onPrintDoc,
}: {
  activeOrders: SalesOrderRowDto[];
  canDeskBill: boolean;
  busy: boolean;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE") => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
}): ReactElement {
  return (
    <div className="flex flex-col rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between border-b border-border-subtle pb-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Open Soft-Locked Orders ({activeOrders.length})
        </h2>
      </div>
      <div className="mt-2.5 flex-1 space-y-2 overflow-y-auto">
        {activeOrders.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">No pending soft-locked orders for this shop.</p>
        ) : (
          activeOrders.map((o) => {
            const meta = ORDER_STATUS_META[o.fulfillmentStatus];
            const isHeld = o.creditGateStatus.startsWith("HELD_");
            return (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-card-subtle/50 px-3 py-2 text-xs">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-foreground">{o.orderNumber}</span>
                    <span className={`rounded-full border px-2 py-0.2 text-[10px] font-semibold ${meta.tone}`}>{meta.label}</span>
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground">{o.createdAt.slice(0, 10)} · {formatRs(o.netPayableAmount)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => onPrintDoc({ orderId: o.id, defaultFormat: "A4" })} className="inline-flex min-h-11 md:min-h-0 items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-card-subtle">
                    <SalesIcon name="printer" className="h-3 w-3" />
                    Print
                  </button>
                  {canDeskBill && !isHeld && (
                    <button type="button" disabled={busy} onClick={() => onOrderAction(o.id, "CONVERT_TO_DESK_INVOICE")} className="min-h-11 md:min-h-0 rounded-lg bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground disabled:opacity-50">Bill Now</button>
                  )}
                  <button type="button" disabled={busy} onClick={() => onOrderAction(o.id, "CANCEL_RELEASE")} className="min-h-11 md:min-h-0 rounded-lg border border-destructive-border bg-destructive-subtle px-3 py-1 text-[11px] font-semibold text-destructive disabled:opacity-50">Release</button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function ShopProfileBento({
  shop,
  activeOrders,
  permissions,
  busy,
  onOrderAction,
  onOpenPay,
  onPrintDoc,
}: {
  shop: ShopCardDto;
  activeOrders: SalesOrderRowDto[];
  permissions: SalesPermissionsDto;
  busy: boolean;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE") => void;
  onOpenPay: () => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
}): ReactElement {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="space-y-3 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-border-subtle pb-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Shop Details</h2>
          <span className="rounded-full bg-primary-subtle px-2.5 py-0.5 text-[10px] font-semibold text-primary">{TIER_LABELS[shop.buyerTier]}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div><p className="text-[10px] uppercase text-muted-foreground">Shop Name</p><p className="mt-0.5 font-semibold text-foreground">{shop.shopOrBuyerName}</p></div>
          <div><p className="text-[10px] uppercase text-muted-foreground">Customer Code</p><p className="mt-0.5 font-mono font-semibold text-foreground">{shop.customerCode}</p></div>
          <div><p className="text-[10px] uppercase text-muted-foreground">Owner / Contact</p><p className="mt-0.5 font-medium text-foreground">{shop.ownerContactName ?? "—"}</p></div>
          <div><p className="text-[10px] uppercase text-muted-foreground">Channel</p><p className="mt-0.5 font-medium text-foreground">{shop.channelType.replaceAll("_", " ")}</p></div>
          <div><p className="text-[10px] uppercase text-muted-foreground">Phone</p><p className="mt-0.5 font-mono text-foreground">{shop.phone}</p></div>
          <div><p className="text-[10px] uppercase text-muted-foreground">WhatsApp</p><p className="mt-0.5 font-mono text-foreground">{shop.whatsappPhone ?? shop.phone}</p></div>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-border-subtle pb-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Route Beat &amp; Address</h2>
          <span className="font-mono text-[10px] text-muted-foreground">Last order: {shop.lastOrderDate ?? "None"}</span>
        </div>
        <div className="flex items-start gap-3.5 text-xs">
          <div className="relative flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-card-subtle">
            {shop.shopPhotoUrl ? (
              <Image src={buildMediaViewUrl(shop.shopPhotoUrl)} alt={shop.shopOrBuyerName} fill unoptimized sizes="96px" className="object-cover" />
            ) : (
              <SalesIcon name="store" className="h-6 w-6 text-muted-foreground/60" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div><p className="text-[10px] uppercase text-muted-foreground">Assigned Beat</p><p className="mt-0.5 font-semibold text-foreground">{shop.beatName ?? "Unassigned Beat"}</p></div>
            <div><p className="text-[10px] uppercase text-muted-foreground">Address</p><p className="mt-0.5 text-muted-foreground">{shop.address ?? "No street address recorded yet."}</p></div>
          </div>
        </div>
      </div>

      <ShopCreditCard shop={shop} canCollectKhata={permissions.canCollectKhata} onOpenPay={onOpenPay} />
      <ShopOpenOrdersCard activeOrders={activeOrders} canDeskBill={permissions.canDeskBill} busy={busy} onOrderAction={onOrderAction} onPrintDoc={onPrintDoc} />
    </div>
  );
}

export function ShopDetailsAndInvoicesView({
  shop,
  invoices,
  orders,
  permissions,
  busy,
  onOrderAction,
  onOpenPay,
  onReturnInvoice,
  onPrintDoc,
}: {
  shop: ShopCardDto | null;
  invoices: ShopInvoiceRowDto[];
  orders: SalesOrderRowDto[];
  permissions: SalesPermissionsDto;
  busy: boolean;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE") => void;
  onOpenPay: () => void;
  onReturnInvoice: (inv: ShopInvoiceRowDto) => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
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
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
      {shop && (
        <ShopProfileBento
          shop={shop}
          activeOrders={activeOrders}
          permissions={permissions}
          busy={busy}
          onOrderAction={onOrderAction}
          onOpenPay={onOpenPay}
          onPrintDoc={onPrintDoc}
        />
      )}

      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-card-subtle/30 px-3.5 py-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs font-semibold no-scrollbar">
            {(["ALL", "UNPAID", "IN_TRANSIT", "DELIVERED"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`min-h-11 md:min-h-0 shrink-0 rounded-full px-3.5 py-1 transition ${filter === f ? "bg-primary text-primary-foreground" : "border border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}
              >
                {f === "ALL" ? `All Invoices (${invoices.length})` : f === "UNPAID" ? "Unpaid" : f === "IN_TRANSIT" ? "In Transit" : "Delivered"}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => window.print()} className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle">
            <SalesIcon name="printer" className="h-3.5 w-3.5" />
            Print Statement
          </button>
        </div>

        {visibleInvoices.length === 0 ? (
          <p className="p-8 text-center text-xs text-muted-foreground">No invoices match this filter.</p>
        ) : (
          <>
            <Shop360MobileCards
              invoices={visibleInvoices}
              canReturn={permissions.canDeskBill}
              onReturnInvoice={onReturnInvoice}
              onPrintDoc={onPrintDoc}
            />
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
            <thead className="border-b border-border-subtle bg-card-subtle/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Invoice #</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Delivery / e-POD</th>
                <th className="px-4 py-2.5 text-right">Net Total</th>
                <th className="px-4 py-2.5 text-right">Paid</th>
                <th className="px-4 py-2.5 text-right">Khata Due</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {visibleInvoices.map((inv) => {
                const ep = EPOD_STATUS_META[inv.epodStatus];
                const paid = Number(inv.cashPaidAmount) + Number(inv.cardOrQrPaidAmount);
                const due = Number(inv.balanceDueOnKhata);
                const canRet = permissions.canDeskBill && (inv.epodStatus === "COUNTER_HANDOVER" || inv.epodStatus.startsWith("DELIVERED_"));
                return (
                  <tr key={inv.id} className="hover:bg-card-subtle/40">
                    <td className="px-4 py-2.5 font-mono font-semibold text-foreground">{inv.invoiceNumber}</td>
                    <td className="px-4 py-2.5 font-mono text-muted-foreground">{inv.invoiceDate}</td>
                    <td className="px-4 py-2.5"><span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ep.tone}`}>{ep.label}</span></td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-foreground">{formatRs(inv.netPayableAmount)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">{formatRs(paid)}</td>
                    <td className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${due > 0 ? "text-warning" : "text-muted-foreground"}`}>{formatRs(due)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canRet && (
                          <button type="button" onClick={() => onReturnInvoice(inv)} className="rounded-lg border border-destructive-border bg-destructive-subtle px-2.5 py-1 text-[11px] font-semibold text-destructive">
                            Return
                          </button>
                        )}
                        <button type="button" onClick={() => onPrintDoc({ invoiceId: inv.id, defaultFormat: "A4" })} className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-card-subtle">
                          <SalesIcon name="printer" className="h-3 w-3" />
                          Print
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
