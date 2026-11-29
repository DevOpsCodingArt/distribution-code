"use client";

import Image from "next/image";
import type { ReactElement } from "react";
import type { PrintableOrderDocDto } from "@/lib/company/sales/print-document-query";
import { shortUomLabel } from "@/lib/core-engine/uom-engine";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatQty, formatRs } from "./sales-format";

export type PrintPaperFormat = "A4" | "THERMAL_80MM";

function formatTaxLine(ntn: string | null, strn: string | null): string {
  return [ntn ? `NTN: ${ntn}` : null, strn ? `STRN: ${strn}` : null].filter(Boolean).join(" · ");
}

function ClassicBillHeader({ doc }: { doc: PrintableOrderDocDto }): ReactElement {
  const docTitle = doc.invoiceNumber ? "TAX / SALE / CASH / CREDIT INVOICE" : "SALES ORDER / DELIVERY CHALLAN";
  const addressLine = [doc.brand.branchAddress, doc.brand.branchCity, doc.brand.branchPhone ? `Ph: ${doc.brand.branchPhone}` : null]
    .filter(Boolean)
    .join(" · ");
  const taxLine = formatTaxLine(doc.brand.taxRegistrationNumber, doc.brand.salesTaxNumber);
  const subTitle = doc.brand.receiptHeaderText || `Auth. Distributor · ${doc.brand.branchName}`;
  const logoSrc = doc.brand.primaryLogoUrl ? buildMediaViewUrl(doc.brand.primaryLogoUrl) : "";

  return (
    <div className="px-4 pb-3 pt-3.5 text-center">
      <p className="text-[10px] font-bold uppercase tracking-wider">{docTitle}</p>
      <div className="mt-1.5 flex items-center justify-center gap-3">
        {logoSrc ? (
          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-sm border border-receipt-border bg-receipt-paper">
            <Image src={logoSrc} alt={doc.brand.displayBrandName} fill unoptimized sizes="44px" className="object-contain p-0.5" />
          </div>
        ) : null}
        <h2 className="text-xl font-black uppercase tracking-tight leading-none">
          {doc.brand.displayBrandName}
        </h2>
      </div>
      <p className="mt-1 text-[11px] font-semibold">{subTitle}</p>
      {addressLine && <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">{addressLine}</p>}
      {taxLine && <p className="mt-0.5 font-mono text-[10px] font-semibold text-receipt-ink">{taxLine}</p>}
    </div>
  );
}

function ClassicBillPartyStrip({ doc }: { doc: PrintableOrderDocDto }): ReactElement {
  return (
    <div className="grid grid-cols-12 border-y-2 border-receipt-border text-[11px]">
      <div className="col-span-7 border-r border-receipt-border px-3 py-2.5">
        <div className="flex items-baseline gap-1.5 border-b border-receipt-border pb-0.5">
          <span className="font-bold">M/s.</span>
          <span className="truncate font-bold">{doc.customer.name}</span>
          <span className="ml-auto shrink-0 font-mono text-[10px]">({doc.customer.code})</span>
        </div>
        <div className="mt-1 truncate border-b border-receipt-border pb-0.5 text-[10px]">
          {doc.customer.address || doc.customer.beatName || "Counter / Local Delivery"}
        </div>
        <div className="mt-1 flex items-center justify-between border-b border-receipt-border pb-0.5 font-mono text-[10px]">
          <span>Ph: {doc.customer.phone}</span>
          {doc.customer.beatName && <span>Beat: {doc.customer.beatName}</span>}
        </div>
        <div className="mt-1.5 border border-receipt-border px-2 py-0.5 text-[10px]">
          <span className="font-bold">Party NTN / Code : </span>
          <span className="font-mono">{doc.customer.taxRegistrationNo ?? doc.customer.code}</span>
          {doc.loadSheetNumber && <span className="ml-2 font-mono">· LS: {doc.loadSheetNumber}</span>}
        </div>
      </div>

      <div className="col-span-5 flex flex-col justify-between px-3 py-2.5 font-mono text-[10px]">
        <div className="space-y-1.5">
          <div className="flex justify-between gap-1 border-b border-dotted border-receipt-border pb-0.5">
            <span className="font-sans font-bold">Order No.</span>
            <span className="font-bold">{doc.orderNumber}</span>
          </div>
          <div className="flex justify-between gap-1 border-b border-dotted border-receipt-border pb-0.5">
            <span className="font-sans font-bold">Bill No.</span>
            <span className="font-bold">{doc.invoiceNumber ?? "PENDING"}</span>
          </div>
          <div className="flex justify-between gap-1 border-b border-dotted border-receipt-border pb-0.5">
            <span className="font-sans font-bold">Date</span>
            <span>{doc.documentDate}</span>
          </div>
          <div className="flex justify-between gap-1">
            <span className="font-sans font-bold">Godown</span>
            <span className="truncate font-sans">{doc.warehouseName}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ClassicBillLedgerTable({
  doc,
  showKhataBalance,
}: {
  doc: PrintableOrderDocDto;
  showKhataBalance: boolean;
}): ReactElement {
  const fillerHeight = Math.max(24, (9 - doc.lines.length) * 26);
  const hasItemDisc = Number(doc.totals.itemDiscountAmount) > 0;
  const hasBillDisc = Number(doc.totals.billDiscountAmount) > 0;
  const discLabel = hasItemDisc && hasBillDisc ? "Disc. (Item+Bill)" : hasBillDisc ? "Bill Discount" : "Discount";
  const showPrev = showKhataBalance && !doc.customer.isWalkIn;
  const finalTotal = showPrev ? doc.totals.grandTotalWithPrevious : doc.totals.netPayableAmount;

  return (
    <table className="w-full border-collapse text-left text-[11px]">
      <thead>
        <tr className="border-b border-receipt-border text-[10px] font-bold uppercase">
          <th className="w-10 border-r border-receipt-border px-2 py-2 text-center">S.No.</th>
          <th className="border-r border-receipt-border px-2.5 py-2">Particulars</th>
          <th className="w-16 border-r border-receipt-border px-2 py-2 text-right">Qty.</th>
          <th className="w-20 border-r border-receipt-border px-2 py-2 text-right">Rate</th>
          <th className="w-16 border-r border-receipt-border px-2 py-2 text-right">Disc.</th>
          <th className="w-24 px-2 py-2 text-right">Amount</th>
        </tr>
      </thead>
      <tbody>
        {doc.lines.map((l, idx) => (
          <tr key={l.id} className="align-top">
            <td className="border-r border-receipt-border px-2 py-1.5 text-center font-mono">{idx + 1}</td>
            <td className="border-r border-receipt-border px-2.5 py-1.5">
              <p className="font-semibold leading-tight">{l.productName}</p>
              <p className="font-mono text-[9px] text-muted-foreground">
                {l.skuCode} · {shortUomLabel(l.orderedUom)}{l.batchLotNumber ? ` · ${l.batchLotNumber}` : ""}
              </p>
            </td>
            <td className="border-r border-receipt-border px-2 py-1.5 text-right font-mono">
              {formatQty(l.orderedQty)} {shortUomLabel(l.orderedUom)}
            </td>
            <td className="border-r border-receipt-border px-2 py-1.5 text-right font-mono tabular-nums">
              {Number(l.standardUnitPrice).toFixed(2)}
            </td>
            <td className="border-r border-receipt-border px-2 py-1.5 text-right font-mono tabular-nums">
              {Number(l.lineDiscountAmount) > 0 ? `-${Number(l.lineDiscountAmount).toFixed(2)}` : "—"}
            </td>
            <td className="px-2 py-1.5 text-right font-mono font-bold tabular-nums">
              {Number(l.lineNetTotal).toFixed(2)}
            </td>
          </tr>
        ))}
        <tr style={{ height: `${fillerHeight}px` }}>
          <td className="border-r border-receipt-border" />
          <td className="border-r border-receipt-border" />
          <td className="border-r border-receipt-border" />
          <td className="border-r border-receipt-border" />
          <td className="border-r border-receipt-border" />
          <td />
        </tr>
      </tbody>
      <tfoot>
        <tr className="border-t border-receipt-border">
          <td colSpan={3} rowSpan={showPrev ? 5 : 4} className="border-r border-receipt-border" />
          <td colSpan={2} className="border-r border-b border-receipt-border px-2.5 py-1 font-bold">Amount</td>
          <td className="border-b border-receipt-border px-2 py-1 text-right font-mono tabular-nums">{Number(doc.totals.grossAmount).toFixed(2)}</td>
        </tr>
        <tr>
          <td colSpan={2} className="border-r border-b border-receipt-border px-2.5 py-1 font-bold">{discLabel}</td>
          <td className="border-b border-receipt-border px-2 py-1 text-right font-mono tabular-nums">
            {Number(doc.totals.discountAmount) > 0 ? `-${Number(doc.totals.discountAmount).toFixed(2)}` : "0.00"}
          </td>
        </tr>
        <tr>
          <td colSpan={2} className="border-r border-b border-receipt-border px-2.5 py-1 font-bold">Tax / VAT</td>
          <td className="border-b border-receipt-border px-2 py-1 text-right font-mono tabular-nums">{Number(doc.totals.taxAmount).toFixed(2)}</td>
        </tr>
        {showPrev && (
          <tr>
            <td colSpan={2} className="border-r border-b border-receipt-border px-2.5 py-1 font-bold">Previous Remaining</td>
            <td className="border-b border-receipt-border px-2 py-1 text-right font-mono tabular-nums">{Number(doc.totals.previousRemainingAmount).toFixed(2)}</td>
          </tr>
        )}
        <tr className="border-t-2 border-receipt-border font-bold">
          <td colSpan={2} className="border-r border-receipt-border px-2.5 py-1.5 text-xs">Total</td>
          <td className="px-2 py-1.5 text-right font-mono text-xs font-black tabular-nums">{formatRs(finalTotal)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

function ClassicBillFooter({ doc }: { doc: PrintableOrderDocDto }): ReactElement {
  const termsText = doc.brand.invoiceTermsText?.trim() ?? "";
  const footerText = doc.brand.receiptFooterText?.trim() ?? "";

  return (
    <div className="border-t-2 border-receipt-border text-[10px]">
      {termsText ? (
        <div className="border-b border-receipt-border px-3 py-1.5 text-[9.5px] leading-snug text-muted-foreground whitespace-pre-line">
          <span className="font-bold text-receipt-ink">Terms: </span>
          {termsText}
        </div>
      ) : null}
      <div className="grid grid-cols-2 divide-x divide-receipt-border">
        <div className="px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold">Bill Prepared by</span>
            <span className="truncate font-mono">{doc.bookedByName}</span>
          </div>
          <p className="mt-6 text-right text-[9px] text-muted-foreground">Sign ________________________</p>
        </div>
        <div className="px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold">Authorised / Receiver</span>
            <span className="text-[9px] text-muted-foreground">Name __________________</span>
          </div>
          <p className="mt-6 text-right text-[9px] text-muted-foreground">Sign ________________________</p>
        </div>
      </div>
      {footerText ? (
        <div className="border-t border-receipt-border px-3 py-1.5 text-center text-[9.5px] font-medium text-muted-foreground whitespace-pre-line">
          {footerText}
        </div>
      ) : null}
    </div>
  );
}

function Thermal80mmOrderSlip({
  doc,
  showKhataBalance,
}: {
  doc: PrintableOrderDocDto;
  showKhataBalance: boolean;
}): ReactElement {
  const showPrev = showKhataBalance && !doc.customer.isWalkIn;
  const finalTotal = showPrev ? doc.totals.grandTotalWithPrevious : doc.totals.netPayableAmount;
  const thermalLogoKey = doc.brand.secondaryLogoUrl ?? doc.brand.primaryLogoUrl;
  const thermalLogoSrc = thermalLogoKey ? buildMediaViewUrl(thermalLogoKey) : "";
  const taxLine = formatTaxLine(doc.brand.taxRegistrationNumber, doc.brand.salesTaxNumber);
  const headerText = doc.brand.receiptHeaderText?.trim() ?? "";
  const footerText = doc.brand.receiptFooterText?.trim() ?? "";

  return (
    <div className="pos-print-80mm mx-auto w-full max-w-[320px] rounded-xl border border-receipt-border bg-receipt-paper p-4 font-mono text-[11px] text-receipt-ink">
      <div className="border-b border-dashed border-receipt-border pb-2 text-center">
        {thermalLogoSrc ? (
          <div className="relative mx-auto mb-1.5 h-10 w-24 overflow-hidden">
            <Image src={thermalLogoSrc} alt={doc.brand.displayBrandName} fill unoptimized sizes="96px" className="object-contain" />
          </div>
        ) : null}
        <p className="text-sm font-bold uppercase">{doc.brand.displayBrandName}</p>
        <p className="text-[10px] text-muted-foreground">{doc.brand.branchName}</p>
        {headerText ? <p className="mt-0.5 text-[10px] text-receipt-ink whitespace-pre-line">{headerText}</p> : null}
        {taxLine ? <p className="mt-0.5 text-[9.5px] font-semibold text-muted-foreground">{taxLine}</p> : null}
      </div>
      <div className="space-y-0.5 border-b border-dashed border-receipt-border py-2 text-[10px]">
        <p><strong>Doc:</strong> {doc.invoiceNumber ?? doc.orderNumber} ({doc.documentDate})</p>
        <p><strong>M/s:</strong> {doc.customer.name} ({doc.customer.code})</p>
        <p><strong>Ph:</strong> {doc.customer.phone}{doc.customer.beatName ? ` · ${doc.customer.beatName}` : ""}</p>
        <p><strong>Staff:</strong> {doc.bookedByName}</p>
      </div>
      <div className="divide-y divide-dashed divide-receipt-border border-b border-dashed border-receipt-border py-1.5">
        {doc.lines.map((l) => (
          <div key={l.id} className="py-1">
            <div className="flex justify-between gap-2 font-sans text-[11px] font-semibold">
              <span className="truncate">{l.productName}</span>
              <span className="shrink-0 font-mono">{formatRs(l.lineNetTotal)}</span>
            </div>
            <p className="text-[10px] text-muted-foreground">
              {formatQty(l.orderedQty)} {shortUomLabel(l.orderedUom)} @ {formatRs(l.standardUnitPrice)}
              {Number(l.lineDiscountAmount) > 0 ? ` (-${formatRs(l.lineDiscountAmount)})` : ""}
            </p>
          </div>
        ))}
      </div>
      <div className="space-y-1 py-2 text-[11px]">
        <div className="flex justify-between"><span>Amount</span><span>{formatRs(doc.totals.grossAmount)}</span></div>
        {Number(doc.totals.discountAmount) > 0 && (
          <div className="flex justify-between"><span>Discount</span><span>-{formatRs(doc.totals.discountAmount)}</span></div>
        )}
        <div className="flex justify-between"><span>Tax / VAT</span><span>{formatRs(doc.totals.taxAmount)}</span></div>
        {showPrev && (
          <div className="flex justify-between"><span>Previous Remaining</span><span>{formatRs(doc.totals.previousRemainingAmount)}</span></div>
        )}
        <div className="flex justify-between border-t border-dashed border-receipt-border pt-1.5 text-xs font-bold">
          <span>TOTAL</span>
          <span>{formatRs(finalTotal)}</span>
        </div>
      </div>
      {footerText ? (
        <div className="border-t border-dashed border-receipt-border pt-2 text-center text-[10px] text-muted-foreground whitespace-pre-line">
          {footerText}
        </div>
      ) : null}
    </div>
  );
}

export function PrintableOrderSheet({
  doc,
  format,
  showKhataBalance,
}: {
  doc: PrintableOrderDocDto;
  format: PrintPaperFormat;
  showKhataBalance: boolean;
}): ReactElement {
  if (format === "THERMAL_80MM") {
    return <Thermal80mmOrderSlip doc={doc} showKhataBalance={showKhataBalance} />;
  }

  return (
    <div className="pos-print-a4 mx-auto max-w-[680px] border-2 border-receipt-border bg-receipt-paper text-receipt-ink">
      <ClassicBillHeader doc={doc} />
      <ClassicBillPartyStrip doc={doc} />
      <ClassicBillLedgerTable doc={doc} showKhataBalance={showKhataBalance} />
      <ClassicBillFooter doc={doc} />
    </div>
  );
}
