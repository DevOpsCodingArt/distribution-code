"use client";

import type { ReactElement } from "react";
import type { ShopInvoiceRowDto } from "@/lib/company/sales/sales-types";
import { EPOD_STATUS_META, formatRs } from "./sales-format";
import { SalesIcon } from "./SalesIcons";
import type { PrintDocumentTarget } from "./SalesPrintPreviewModal";

export function Shop360MobileCards({
  invoices,
  canReturn,
  onReturnInvoice,
  onPrintDoc,
}: {
  invoices: ShopInvoiceRowDto[];
  canReturn: boolean;
  onReturnInvoice: (inv: ShopInvoiceRowDto) => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
}): ReactElement {
  return (
    <div className="divide-y divide-border-subtle md:hidden">
      {invoices.map((inv) => {
        const ep = EPOD_STATUS_META[inv.epodStatus];
        const paid = Number(inv.cashPaidAmount) + Number(inv.cardOrQrPaidAmount);
        const due = Number(inv.balanceDueOnKhata);
        return (
          <div key={inv.id} className="space-y-2.5 p-3.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-bold text-foreground">
                  {inv.invoiceNumber}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {inv.invoiceDate}
                </p>
              </div>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ep.tone}`}>
                {ep.label}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl bg-card-subtle/60 px-3 py-2 font-mono">
              <div>
                <p className="font-sans text-[10px] uppercase text-muted-foreground">Total</p>
                <p className="font-bold tabular-nums text-foreground">
                  {formatRs(inv.netPayableAmount)}
                </p>
              </div>
              <div>
                <p className="font-sans text-[10px] uppercase text-muted-foreground">Paid</p>
                <p className="font-semibold tabular-nums text-success">
                  {formatRs(paid)}
                </p>
              </div>
              <div>
                <p className="font-sans text-[10px] uppercase text-muted-foreground">Khata Due</p>
                <p className={`font-bold tabular-nums ${due > 0 ? "text-warning" : "text-muted-foreground"}`}>
                  {formatRs(due)}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              {canReturn && (inv.epodStatus === "COUNTER_HANDOVER" || inv.epodStatus.startsWith("DELIVERED_")) && (
                <button
                  type="button"
                  onClick={() => onReturnInvoice(inv)}
                  className="inline-flex min-h-11 items-center rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 text-xs font-semibold text-destructive"
                >
                  Return
                </button>
              )}
              <button
                type="button"
                onClick={() => onPrintDoc({ invoiceId: inv.id, defaultFormat: "A4" })}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-background px-4 text-xs font-semibold text-foreground active:bg-card-subtle"
              >
                <SalesIcon name="printer" className="h-3.5 w-3.5" />
                Print Invoice
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
