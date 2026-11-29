"use client";

import Link from "next/link";
import { useRef, useState, type ReactElement } from "react";
import { PrintableOrderSheet, type PrintPaperFormat } from "@/components/company/sales/PrintableOrderSheet";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";
import type { PrintableOrderDocDto, PrintableSalesDocDto } from "@/lib/company/sales/print-document-types";
import type { PortalOrderRowDto, PortalOrdersPayload } from "@/lib/portal/portal-types";
import { printElementInIframe } from "@/lib/ui/print-document";
import { toast } from "@/lib/ui/toast";
import {
  formatQty,
  formatRs,
  formatShortDate,
  PORTAL_ORDER_STATUS_META,
  portalApi,
} from "./portal-api";

const TIMELINE_STEPS = ["Reserved", "Approved", "In Transit", "Delivered"];

function OrderProgressBar({ step }: { step: number }): ReactElement {
  if (step < 0) {
    return (
      <div className="rounded-lg border border-destructive-border bg-destructive-subtle px-2.5 py-1.5 text-[11px] font-semibold text-destructive">
        Order Cancelled / Rejected
      </div>
    );
  }
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {TIMELINE_STEPS.map((label, idx) => {
        const active = step >= idx + 1;
        return (
          <div key={label} className="space-y-1">
            <div className={`h-1.5 rounded-full ${active ? "bg-primary" : "bg-muted"}`} />
            <p className={`text-[10px] font-semibold ${active ? "text-primary" : "text-muted-foreground"}`}>
              {label}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export function PortalOrdersShell({
  initialData,
}: {
  initialData: PortalOrdersPayload;
}): ReactElement {
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "DELIVERED">("ALL");
  const [receiptDoc, setReceiptDoc] = useState<PrintableOrderDocDto | null>(null);
  const [paperFormat, setPaperFormat] = useState<PrintPaperFormat>("A4");
  const [busyId, setBusyId] = useState<string | null>(null);
  const printRef = useRef<HTMLDivElement | null>(null);

  const visible = initialData.orders.filter((o) => {
    if (statusFilter === "ACTIVE") {
      return o.fulfillmentStatus !== "DELIVERED_FULL" && o.fulfillmentStatus !== "CANCELLED_OR_REJECTED";
    }
    if (statusFilter === "DELIVERED") {
      return o.fulfillmentStatus === "DELIVERED_FULL" || o.fulfillmentStatus === "DELIVERED_PARTIAL";
    }
    return true;
  });

  async function openReceipt(order: PortalOrderRowDto): Promise<void> {
    setBusyId(order.id);
    try {
      const doc = await portalApi<PrintableSalesDocDto>(`/api/portal/orders/${order.id}/receipt`);
      if (doc.kind === "ORDER_OR_INVOICE") {
        setReceiptDoc(doc);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load receipt.");
    } finally {
      setBusyId(null);
    }
  }

  async function handlePrint(): Promise<void> {
    if (!receiptDoc || !printRef.current) return;
    await printElementInIframe(printRef.current, {
      title: receiptDoc.invoiceNumber ?? receiptDoc.orderNumber,
      preset: paperFormat === "THERMAL_80MM" ? "THERMAL_80MM" : "A4_PORTRAIT",
    });
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
            My Orders &amp; Tracking
          </h1>
          <p className="text-xs text-muted-foreground">
            Track order status, delivery e-POD OTP codes, and printable invoices.
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          {(["ALL", "ACTIVE", "DELIVERED"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`min-h-11 md:min-h-8 rounded-full border px-3.5 transition ${
                statusFilter === f
                  ? "border-primary bg-primary-subtle text-primary"
                  : "border-border-subtle bg-card text-muted-foreground"
              }`}
            >
              {f === "ALL" ? `All (${initialData.orders.length})` : f === "ACTIVE" ? "In Progress" : "Delivered"}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center space-y-3">
          <p className="text-sm font-bold text-foreground">No orders found</p>
          <Link
            href="/portal"
            className="inline-flex min-h-11 md:min-h-9 items-center rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground"
          >
            Start Shopping
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((order) => {
            const meta = PORTAL_ORDER_STATUS_META[order.fulfillmentStatus];
            const isHeld = order.creditGateStatus.startsWith("HELD_");
            return (
              <div
                key={order.id}
                className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-foreground">{order.orderNumber}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.tone}`}>
                        {meta.label}
                      </span>
                      {isHeld && (
                        <span className="rounded-full border border-warning-border bg-warning-subtle px-2 py-0.5 text-[10px] font-bold text-warning">
                          Credit Hold
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatShortDate(order.createdAt)} · {order.warehouseName}
                      {order.invoiceNumber ? ` · Invoice ${order.invoiceNumber}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-base font-bold text-foreground">
                      {formatRs(order.netPayableAmount)}
                    </p>
                    {order.balanceDueOnKhata && Number(order.balanceDueOnKhata) > 0 && (
                      <p className="font-mono text-[11px] text-warning">
                        Due: {formatRs(order.balanceDueOnKhata)}
                      </p>
                    )}
                  </div>
                </div>

                <OrderProgressBar step={meta.step} />

                {order.deliveryOtpCode && order.epodStatus === "IN_TRANSIT" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary-subtle px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-primary">
                      Share this Delivery OTP with your driver at doorstep:
                    </span>
                    <span className="rounded-lg bg-primary px-3 py-1 font-mono text-sm font-bold tracking-widest text-primary-foreground">
                      {order.deliveryOtpCode}
                    </span>
                  </div>
                )}

                <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-card-subtle/50 text-xs">
                  {order.lines.map((line) => (
                    <div key={line.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">{line.productName}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {formatQty(line.orderedQty)} {line.orderedUom.replaceAll("_", " ")} × {formatRs(line.unitPrice)}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono font-bold text-foreground">
                        {formatRs(line.lineNetTotal)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => void openReceipt(order)}
                    className="min-h-11 md:min-h-9 rounded-xl border border-border bg-background px-4 text-xs font-semibold text-foreground hover:bg-card-subtle disabled:opacity-50"
                  >
                    {busyId === order.id ? "Loading..." : "View / Print Receipt"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ResponsiveSheet
        open={Boolean(receiptDoc)}
        title={receiptDoc ? `Receipt — ${receiptDoc.invoiceNumber ?? receiptDoc.orderNumber}` : "Receipt"}
        onClose={() => setReceiptDoc(null)}
        variant="dialog"
        desktopWidthClass="md:max-w-3xl"
      >
        <ResponsiveSheetBody className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              {(["A4", "THERMAL_80MM"] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setPaperFormat(fmt)}
                  className={`min-h-10 md:min-h-8 rounded-lg border px-3 ${
                    paperFormat === fmt
                      ? "border-primary bg-primary-subtle text-primary"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {fmt === "A4" ? "A4 Invoice" : "80mm Thermal"}
                </button>
              ))}
            </div>
          </div>
          {receiptDoc && (
            <div ref={printRef} className="overflow-x-auto rounded-xl border border-border bg-receipt-paper p-3">
              <PrintableOrderSheet
                doc={receiptDoc}
                format={paperFormat}
                showKhataBalance={initialData.customer.isB2b}
              />
            </div>
          )}
        </ResponsiveSheetBody>
        <ResponsiveSheetFooter>
          <button
            type="button"
            onClick={() => setReceiptDoc(null)}
            className="min-h-11 md:min-h-9 rounded-xl border border-border bg-background px-4 text-xs font-semibold"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => void handlePrint()}
            className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            Print / Save PDF
          </button>
        </ResponsiveSheetFooter>
      </ResponsiveSheet>
    </section>
  );
}
