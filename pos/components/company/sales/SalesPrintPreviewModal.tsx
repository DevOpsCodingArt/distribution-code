"use client";

import { useEffect, useRef, useState, type ReactElement, type RefObject } from "react";
import type { PrintableSalesDocDto } from "@/lib/company/sales/print-document-query";
import { printElementInIframe, type PrintPagePreset } from "@/lib/ui/print-document";
import { toast } from "@/lib/ui/toast";
import { PrintableLoadSheet } from "./PrintableLoadSheet";
import { PrintableOrderSheet, type PrintPaperFormat } from "./PrintableOrderSheet";
import { salesApi } from "./sales-format";
import { SalesIcon } from "./SalesIcons";

export interface PrintDocumentTarget {
  orderId?: string;
  invoiceId?: string;
  loadSheetId?: string;
  defaultFormat?: PrintPaperFormat;
}

function resolvePrintPreset(doc: PrintableSalesDocDto | null, format: PrintPaperFormat): PrintPagePreset {
  if (!doc || doc.kind === "LOAD_SHEET") return "A4_PORTRAIT";
  return format === "THERMAL_80MM" ? "THERMAL_80MM" : "A4_PORTRAIT";
}

function PrintOptionsBar({
  format,
  showKhata,
  isWalkIn,
  onFormatChange,
  onToggleKhata,
}: {
  format: PrintPaperFormat;
  showKhata: boolean;
  isWalkIn: boolean;
  onFormatChange: (f: PrintPaperFormat) => void;
  onToggleKhata: (v: boolean) => void;
}): ReactElement {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-card-subtle/40 px-5 py-2.5 text-xs">
      <div className="flex items-center rounded-lg border border-border-subtle bg-card p-0.5 font-semibold">
        {(["A4", "THERMAL_80MM"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => onFormatChange(f)}
            className={`rounded-md px-3 py-1 ${format === f ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {f === "A4" ? "A4 Bill / Challan" : "80mm Thermal"}
          </button>
        ))}
      </div>

      {!isWalkIn && (
        <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-foreground">
          <input type="checkbox" checked={showKhata} onChange={(e) => onToggleKhata(e.target.checked)} className="accent-primary" />
          Include Previous Remaining
        </label>
      )}
    </div>
  );
}

function PrintDocumentCanvas({
  printAreaRef,
  doc,
  errorMsg,
  format,
  showKhata,
}: {
  printAreaRef: RefObject<HTMLDivElement | null>;
  doc: PrintableSalesDocDto | null;
  errorMsg: string | null;
  format: PrintPaperFormat;
  showKhata: boolean;
}): ReactElement {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-background p-4 sm:p-5">
      {errorMsg && (
        <p className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-3 text-xs font-semibold text-destructive">{errorMsg}</p>
      )}
      <div ref={printAreaRef}>
        {doc?.kind === "LOAD_SHEET" && <PrintableLoadSheet doc={doc} />}
        {doc?.kind === "ORDER_OR_INVOICE" && (
          <PrintableOrderSheet doc={doc} format={format} showKhataBalance={showKhata} />
        )}
      </div>
    </div>
  );
}

export function SalesPrintPreviewModal({
  target,
  onClose,
}: {
  target: PrintDocumentTarget | null;
  onClose: () => void;
}): ReactElement | null {
  const [doc, setDoc] = useState<PrintableSalesDocDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [format, setFormat] = useState<PrintPaperFormat>(() => target?.defaultFormat ?? "A4");
  const [showKhata, setShowKhata] = useState(true);
  const [printing, setPrinting] = useState(false);
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!target) return;
    let active = true;
    const qs = new URLSearchParams();
    if (target.orderId) qs.set("orderId", target.orderId);
    if (target.invoiceId) qs.set("invoiceId", target.invoiceId);
    if (target.loadSheetId) qs.set("loadSheetId", target.loadSheetId);

    void salesApi<PrintableSalesDocDto>(`/api/company/sales/print?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setDoc(res);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : "Failed to load printable document.");
      });
    return () => {
      active = false;
    };
  }, [target]);

  if (!target) return null;

  const heading = doc ? (doc.kind === "LOAD_SHEET" ? `Load Sheet ${doc.loadSheetNumber}` : `Print ${doc.invoiceNumber ?? doc.orderNumber}`) : "Print Preview";

  async function handlePrintNow(): Promise<void> {
    if (!doc || printing) return;
    setPrinting(true);
    const ok = await printElementInIframe(printAreaRef.current, {
      title: heading,
      preset: resolvePrintPreset(doc, format),
    });
    setPrinting(false);
    if (!ok) toast.error("Could not open browser print dialog. Check popup/print settings.");
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4">
      <button type="button" aria-label="Close print preview" onClick={onClose} className="fixed inset-0 bg-foreground/45" />
      <dialog
        open
        aria-label="Printable sales document"
        className="relative inset-auto z-10 m-0 flex h-[90dvh] max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-card p-0 text-foreground shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border-subtle px-5 py-3.5">
          <div className="flex items-center gap-2">
            <SalesIcon name="printer" className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">{heading}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!doc || printing}
              onClick={() => void handlePrintNow()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover disabled:opacity-50"
            >
              <SalesIcon name="printer" className="h-3.5 w-3.5" />
              {printing ? "Preparing..." : "Print Now"}
            </button>
            <button type="button" onClick={onClose} aria-label="Close preview" className="rounded-lg p-1.5 text-muted-foreground hover:bg-card-subtle hover:text-foreground">
              <SalesIcon name="x" className="h-4 w-4" />
            </button>
          </div>
        </div>

        {doc?.kind === "ORDER_OR_INVOICE" && (
          <PrintOptionsBar format={format} showKhata={showKhata} isWalkIn={doc.customer.isWalkIn} onFormatChange={setFormat} onToggleKhata={setShowKhata} />
        )}

        <PrintDocumentCanvas printAreaRef={printAreaRef} doc={doc} errorMsg={errorMsg} format={format} showKhata={showKhata} />
      </dialog>
    </div>
  );
}
