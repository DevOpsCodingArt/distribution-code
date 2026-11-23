"use client";

import Image from "next/image";
import type { ReactElement } from "react";
import type { PrintableLoadSheetDocDto } from "@/lib/company/sales/print-document-query";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatQty, formatRs } from "./sales-format";

export function PrintableLoadSheet({ doc }: { doc: PrintableLoadSheetDocDto }): ReactElement {
  return (
    <div className="pos-print-a4 rounded-xl border border-receipt-border bg-receipt-paper p-6 text-xs text-receipt-ink">
      <div className="flex items-start justify-between gap-4 border-b-2 border-receipt-border pb-3">
        <div className="flex items-start gap-3">
          {doc.brand.primaryLogoUrl && (
            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-receipt-border">
              <Image src={buildMediaViewUrl(doc.brand.primaryLogoUrl)} alt={doc.brand.displayBrandName} fill unoptimized sizes="48px" className="object-contain p-1" />
            </div>
          )}
          <div>
            <h2 className="text-base font-bold text-receipt-ink">{doc.brand.displayBrandName}</h2>
            <p className="text-[11px] text-muted-foreground">{doc.brand.branchName}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs font-bold uppercase tracking-wider text-receipt-ink">ROUTE LOAD SHEET &amp; PICK LIST</p>
          <p className="font-mono text-sm font-bold">{doc.loadSheetNumber}</p>
          <p className="font-mono text-[10px] text-muted-foreground">Dispatch Date: {doc.dispatchDate}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-receipt-border p-3 text-[11px] sm:grid-cols-4">
        <div><p className="text-[10px] uppercase text-muted-foreground">Driver</p><p className="font-bold">{doc.driverName}</p></div>
        <div><p className="text-[10px] uppercase text-muted-foreground">Vehicle / Beat</p><p className="font-mono font-bold">{doc.vehiclePlateNumber ?? "—"} · {doc.beatName ?? "Mixed"}</p></div>
        <div><p className="text-[10px] uppercase text-muted-foreground">Warehouse</p><p className="font-bold">{doc.warehouseName}</p></div>
        <div><p className="text-[10px] uppercase text-muted-foreground">Total COD Due</p><p className="font-mono font-bold">{formatRs(doc.totalCodDueRs)}</p></div>
      </div>

      <div className="mt-4">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">1. Consolidated Warehouse SKU Pick List</p>
        <table className="mt-1.5 w-full border-collapse text-left text-[11px]">
          <thead>
            <tr className="border-y border-receipt-border bg-card-subtle/40 text-[10px] uppercase text-muted-foreground">
              <th className="px-2 py-1.5">SKU</th>
              <th className="px-2 py-1.5">Product</th>
              <th className="px-2 py-1.5 text-right">Packs to Load</th>
              <th className="px-2 py-1.5 text-right">Total Base Units</th>
              <th className="px-2 py-1.5 text-center">Loaded ✓</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-receipt-border">
            {doc.pickingSummary.map((item) => (
              <tr key={item.skuCode}>
                <td className="px-2 py-1.5 font-mono text-[10px]">{item.skuCode}</td>
                <td className="px-2 py-1.5 font-semibold">{item.productName}</td>
                <td className="px-2 py-1.5 text-right font-mono">{item.uomSummary}</td>
                <td className="px-2 py-1.5 text-right font-mono font-bold">{formatQty(item.totalBaseQty)}</td>
                <td className="px-2 py-1.5 text-center font-mono">[ &nbsp; ]</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          2. Shop Delivery Stops &amp; COD Collection Sheet ({doc.stops.length} Stops)
        </p>
        <table className="mt-1.5 w-full border-collapse text-left text-[11px]">
          <thead>
            <tr className="border-y border-receipt-border bg-card-subtle/40 text-[10px] uppercase text-muted-foreground">
              <th className="px-2 py-1.5">#</th>
              <th className="px-2 py-1.5">Invoice / Order</th>
              <th className="px-2 py-1.5">Shop &amp; Address</th>
              <th className="px-2 py-1.5 text-right">Bill Total</th>
              <th className="px-2 py-1.5 text-right">COD Due</th>
              <th className="px-2 py-1.5 text-center">Receiver Sign / Cash</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-receipt-border">
            {doc.stops.map((st) => (
              <tr key={st.invoiceNumber}>
                <td className="px-2 py-2 font-mono font-bold">{st.stopNumber}</td>
                <td className="px-2 py-2 font-mono text-[10px]">
                  <p className="font-bold">{st.invoiceNumber}</p>
                  <p className="text-muted-foreground">{st.orderNumber}</p>
                </td>
                <td className="px-2 py-2">
                  <p className="font-semibold">{st.customerName} ({st.customerCode})</p>
                  <p className="font-mono text-[10px] text-muted-foreground">{st.phone}{st.address ? ` · ${st.address}` : ""}</p>
                </td>
                <td className="px-2 py-2 text-right font-mono">{formatRs(st.netPayableAmount)}</td>
                <td className="px-2 py-2 text-right font-mono font-bold">{formatRs(st.codDueRs)}</td>
                <td className="px-2 py-2 text-center font-mono text-[10px] text-muted-foreground">________________</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-8 grid grid-cols-3 gap-6 border-t border-dashed border-receipt-border pt-4 text-center text-[10px] text-muted-foreground">
        {["Warehouse Dispatcher Sign", "Driver Acceptance Sign", "EOD Cashier Verification"].map((label) => (
          <div key={label}>
            <div className="mb-1 h-8 border-b border-receipt-border" />
            {label}
          </div>
        ))}
      </div>
    </div>
  );
}
