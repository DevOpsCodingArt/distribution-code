"use client";

import type { ReactElement } from "react";
import type { PrintableOrderDocDto } from "@/lib/company/sales/print-document-query";
import { shortUomLabel } from "@/lib/core-engine/uom-engine";
import { formatQty, formatRs } from "./sales-format";

export type PrintPaperFormat = "A4" | "A4_SINGLE" | "THERMAL_80MM";
export type ClassicCopySlot = "PARTY" | "ORDER_TAKER" | "OFFICE";

const COPY_LEGEND: ReadonlyArray<{ id: ClassicCopySlot; top: string; sub: string }> = [
  { id: "PARTY", top: "Original", sub: "Party Copy" },
  { id: "ORDER_TAKER", top: "Duplicate", sub: "Order Taker" },
  { id: "OFFICE", top: "Triplicate", sub: "Office Copy" },
];

function ClassicBillHeader({
  doc,
  copySlot,
}: {
  doc: PrintableOrderDocDto;
  copySlot: ClassicCopySlot;
}): ReactElement {
  const docTitle = doc.invoiceNumber ? "TAX / SALE / CASH / CREDIT INVOICE" : "SALES ORDER / DELIVERY CHALLAN";
  const addressLine = [doc.brand.branchAddress, doc.brand.branchCity].filter(Boolean).join(", ");
  const subTitle = doc.brand.receiptHeaderText || `Auth. Distributor · ${doc.brand.branchName}`;

  return (
    <div className="px-3 pb-2 pt-2.5">
      <div className="flex items-start justify-between gap-2 text-[9px] leading-tight">
        <div className="font-mono font-bold">
          <span>NTN / TIN No. : </span>
          <span>{doc.brand.taxRegistrationNumber ?? "—"}</span>
          {doc.brand.salesTaxNumber && <p className="font-normal">STRN : {doc.brand.salesTaxNumber}</p>}
        </div>

        <div className="text-right">
          <div className="inline-grid grid-cols-3 border border-receipt-border text-center text-[8px] leading-tight">
            {COPY_LEGEND.map((c, idx) => {
              const active = copySlot === c.id;
              return (
                <div
                  key={c.id}
                  className={`px-1.5 py-0.5 ${idx > 0 ? "border-l border-receipt-border" : ""} ${
                    active ? "bg-receipt-ink font-bold text-receipt-paper" : "text-receipt-ink"
                  }`}
                >
                  <div>{c.top}</div>
                  <div className="whitespace-nowrap">{c.sub}</div>
                </div>
              );
            })}
          </div>
          {doc.brand.branchPhone && (
            <p className="mt-0.5 font-mono text-[9px] font-bold">Mob. : {doc.brand.branchPhone}</p>
          )}
        </div>
      </div>

      <div className="mt-1 text-center">
        <p className="text-[9px] font-bold uppercase tracking-wider">{docTitle}</p>
        <h2 className="mt-0.5 text-lg font-black uppercase tracking-tight leading-none">
          {doc.brand.displayBrandName}
        </h2>
        <p className="mt-0.5 text-[10px] font-semibold">{subTitle}</p>
        {addressLine && <p className="text-[9px] font-medium">{addressLine}</p>}
      </div>
    </div>
  );
}

function ClassicBillPartyStrip({ doc }: { doc: PrintableOrderDocDto }): ReactElement {
  return (
    <div className="grid grid-cols-12 border-y-2 border-receipt-border text-[10px]">
      <div className="col-span-7 border-r border-receipt-border px-2.5 py-2">
        <div className="flex items-baseline gap-1.5 border-b border-receipt-border pb-0.5">
          <span className="font-bold">M/s.</span>
          <span className="truncate font-bold">{doc.customer.name}</span>
          <span className="ml-auto shrink-0 font-mono text-[9px]">({doc.customer.code})</span>
        </div>
        <div className="mt-1 truncate border-b border-receipt-border pb-0.5 text-[9px]">
          {doc.customer.address || doc.customer.beatName || "Counter / Local Delivery"}
        </div>
        <div className="mt-1 flex items-center justify-between border-b border-receipt-border pb-0.5 font-mono text-[9px]">
          <span>Ph: {doc.customer.phone}</span>
          {doc.customer.beatName && <span>Beat: {doc.customer.beatName}</span>}
        </div>
        <div className="mt-1.5 border border-receipt-border px-1.5 py-0.5 text-[9px]">
          <span className="font-bold">Party NTN / Code : </span>
          <span className="font-mono">{doc.customer.taxRegistrationNo ?? doc.customer.code}</span>
          {doc.loadSheetNumber && <span className="ml-2 font-mono">· LS: {doc.loadSheetNumber}</span>}
        </div>
      </div>

      <div className="col-span-5 flex flex-col justify-between px-2.5 py-2 font-mono text-[9px]">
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
  const paid = Number(doc.totals.cashPaidAmount) + Number(doc.totals.cardOrQrPaidAmount);
  const fillerHeight = Math.max(24, (9 - doc.lines.length) * 24);
  const hasItemDisc = Number(doc.totals.itemDiscountAmount) > 0;
  const hasBillDisc = Number(doc.totals.billDiscountAmount) > 0;
  const discLabel = hasItemDisc && hasBillDisc ? "Disc. (Item+Bill)" : hasBillDisc ? "Bill Discount" : "Discount";

  return (
    <table className="w-full border-collapse text-left text-[10px]">
      <thead>
        <tr className="border-b border-receipt-border text-[9px] font-bold uppercase">
          <th className="w-8 border-r border-receipt-border px-1.5 py-1.5 text-center">S.No.</th>
          <th className="border-r border-receipt-border px-2 py-1.5">Particulars</th>
          <th className="w-14 border-r border-receipt-border px-1.5 py-1.5 text-right">Qty.</th>
          <th className="w-16 border-r border-receipt-border px-1.5 py-1.5 text-right">Rate</th>
          <th className="w-14 border-r border-receipt-border px-1.5 py-1.5 text-right">Disc.</th>
          <th className="w-20 px-1.5 py-1.5 text-right">Amount</th>
        </tr>
      </thead>
      <tbody>
        {doc.lines.map((l, idx) => (
          <tr key={l.id} className="align-top">
            <td className="border-r border-receipt-border px-1.5 py-1 text-center font-mono">{idx + 1}</td>
            <td className="border-r border-receipt-border px-2 py-1">
              <p className="font-semibold leading-tight">{l.productName}</p>
              <p className="font-mono text-[8px] text-muted-foreground">
                {l.skuCode} · {shortUomLabel(l.orderedUom)}{l.batchLotNumber ? ` · ${l.batchLotNumber}` : ""}
              </p>
            </td>
            <td className="border-r border-receipt-border px-1.5 py-1 text-right font-mono">
              {formatQty(l.orderedQty)} {shortUomLabel(l.orderedUom)}
            </td>
            <td className="border-r border-receipt-border px-1.5 py-1 text-right font-mono tabular-nums">
              {Number(l.standardUnitPrice).toFixed(2)}
            </td>
            <td className="border-r border-receipt-border px-1.5 py-1 text-right font-mono tabular-nums">
              {Number(l.lineDiscountAmount) > 0 ? `-${Number(l.lineDiscountAmount).toFixed(2)}` : "—"}
            </td>
            <td className="px-1.5 py-1 text-right font-mono font-bold tabular-nums">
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
          <td colSpan={3} rowSpan={4} className="border-r border-receipt-border px-2 py-1.5 align-bottom text-[9px]">
            <div className="space-y-0.5 font-mono">
              <p>Paid Now: <strong>{formatRs(paid)}</strong> · Bill Due: <strong>{formatRs(doc.totals.balanceDueOnKhata)}</strong></p>
              {showKhataBalance && !doc.customer.isWalkIn && (
                <p>Total Shop Khata: <strong>{formatRs(doc.customer.currentKhataBalance)}</strong></p>
              )}
              {doc.driverName && <p>Driver: {doc.driverName}{doc.vehiclePlateNumber ? ` (${doc.vehiclePlateNumber})` : ""}</p>}
            </div>
          </td>
          <td colSpan={2} className="border-r border-b border-receipt-border px-2 py-1 font-bold">Amount</td>
          <td className="border-b border-receipt-border px-1.5 py-1 text-right font-mono tabular-nums">{Number(doc.totals.grossAmount).toFixed(2)}</td>
        </tr>
        <tr>
          <td colSpan={2} className="border-r border-b border-receipt-border px-2 py-1 font-bold">{discLabel}</td>
          <td className="border-b border-receipt-border px-1.5 py-1 text-right font-mono tabular-nums">
            {Number(doc.totals.discountAmount) > 0 ? `-${Number(doc.totals.discountAmount).toFixed(2)}` : "0.00"}
          </td>
        </tr>
        <tr>
          <td colSpan={2} className="border-r border-b border-receipt-border px-2 py-1 font-bold">Tax / VAT</td>
          <td className="border-b border-receipt-border px-1.5 py-1 text-right font-mono tabular-nums">{Number(doc.totals.taxAmount).toFixed(2)}</td>
        </tr>
        <tr className="border-t-2 border-receipt-border font-bold">
          <td colSpan={2} className="border-r border-receipt-border px-2 py-1.5 text-[11px]">Net Amount</td>
          <td className="px-1.5 py-1.5 text-right font-mono text-[11px] font-black tabular-nums">{formatRs(doc.totals.netPayableAmount)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

function ClassicBillFooter({ doc }: { doc: PrintableOrderDocDto }): ReactElement {
  const terms = doc.brand.invoiceTermsText || doc.brand.receiptFooterText || "1. Goods once sold will not be taken back.";
  return (
    <div className="grid grid-cols-12 border-t-2 border-receipt-border text-[9px]">
      <div className="col-span-7 flex flex-col justify-between border-r border-receipt-border px-2.5 py-2">
        <div>
          <p className="font-bold">Note</p>
          <p className="mt-0.5 leading-snug">{terms}</p>
        </div>
        <p className="mt-4 font-bold">E. &amp; O.E.</p>
      </div>
      <div className="col-span-5 divide-y divide-receipt-border">
        <div className="px-2 py-1.5">
          <div className="flex justify-between gap-2">
            <span className="font-bold">Bill Prepared by</span>
            <span className="truncate font-mono">{doc.bookedByName}</span>
          </div>
          <p className="mt-3 text-right text-[8px] text-muted-foreground">Sign ____________________</p>
        </div>
        <div className="px-2 py-1.5">
          <div className="flex justify-between gap-2">
            <span className="font-bold">Authorised</span>
            <span className="text-[8px] text-muted-foreground">Name _______________</span>
          </div>
          <p className="mt-3 text-right text-[8px] text-muted-foreground">Sign ____________________</p>
        </div>
      </div>
    </div>
  );
}

function Thermal80mmOrderSlip({
  doc,
  copySlot,
  showKhataBalance,
}: {
  doc: PrintableOrderDocDto;
  copySlot: ClassicCopySlot;
  showKhataBalance: boolean;
}): ReactElement {
  const paid = Number(doc.totals.cashPaidAmount) + Number(doc.totals.cardOrQrPaidAmount);
  const label = COPY_LEGEND.find((c) => c.id === copySlot)?.sub ?? "Party Copy";
  return (
    <div className="pos-print-80mm mx-auto w-full max-w-[320px] rounded-xl border border-receipt-border bg-receipt-paper p-4 font-mono text-[11px] text-receipt-ink">
      <div className="border-b border-dashed border-receipt-border pb-2 text-center">
        <p className="text-sm font-bold uppercase">{doc.brand.displayBrandName}</p>
        <p className="text-[10px] text-muted-foreground">{doc.brand.branchName}</p>
        <p className="mt-1 text-[10px] font-bold uppercase">{label}</p>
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
        <div className="flex justify-between"><span>Gross</span><span>{formatRs(doc.totals.grossAmount)}</span></div>
        {Number(doc.totals.discountAmount) > 0 && (
          <div className="flex justify-between"><span>Discount</span><span>-{formatRs(doc.totals.discountAmount)}</span></div>
        )}
        <div className="flex justify-between border-y border-dashed border-receipt-border py-1 text-xs font-bold">
          <span>NET AMOUNT</span>
          <span>{formatRs(doc.totals.netPayableAmount)}</span>
        </div>
        <div className="flex justify-between"><span>Paid Now</span><span>{formatRs(paid)}</span></div>
        <div className="flex justify-between font-bold"><span>Bill Due</span><span>{formatRs(doc.totals.balanceDueOnKhata)}</span></div>
        {showKhataBalance && !doc.customer.isWalkIn && (
          <div className="flex justify-between border-t border-dashed border-receipt-border pt-1">
            <span>Total Khata</span>
            <span>{formatRs(doc.customer.currentKhataBalance)}</span>
          </div>
        )}
      </div>
      <p className="border-t border-dashed border-receipt-border pt-2 text-center text-[9px] text-muted-foreground">
        {doc.brand.invoiceTermsText ?? doc.brand.receiptFooterText ?? "Goods once sold will not be taken back. E. & O.E."}
      </p>
    </div>
  );
}

export function PrintableOrderSheet({
  doc,
  format,
  copySlot,
  showKhataBalance,
}: {
  doc: PrintableOrderDocDto;
  format: PrintPaperFormat;
  copySlot: ClassicCopySlot;
  showKhataBalance: boolean;
}): ReactElement {
  if (format === "THERMAL_80MM") {
    return <Thermal80mmOrderSlip doc={doc} copySlot={copySlot} showKhataBalance={showKhataBalance} />;
  }

  return (
    <div className="border-2 border-receipt-border bg-receipt-paper text-receipt-ink">
      <ClassicBillHeader doc={doc} copySlot={copySlot} />
      <ClassicBillPartyStrip doc={doc} />
      <ClassicBillLedgerTable doc={doc} showKhataBalance={showKhataBalance} />
      <ClassicBillFooter doc={doc} />
    </div>
  );
}
