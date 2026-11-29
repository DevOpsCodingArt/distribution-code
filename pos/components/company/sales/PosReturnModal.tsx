"use client";

import { useEffect, useState, type ReactElement } from "react";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";
import type { ShopInvoiceRowDto } from "@/lib/company/sales/sales-types";
import { formatRs, salesApi } from "./sales-format";

interface ReturnableLine {
  productId: string;
  productName: string;
  skuCode: string;
  orderedBaseQty: string;
  lineNetTotal: string;
}

export function PosReturnModal({
  invoice,
  busy,
  onClose,
  onSubmit,
}: {
  invoice: ShopInvoiceRowDto | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  const [lines, setLines] = useState<ReturnableLine[]>([]);
  const [qtyByProd, setQtyByProd] = useState<Record<string, string>>({});
  const [refundMode, setRefundMode] = useState<"CASH" | "KHATA_CREDIT_NOTE">("CASH");
  const [restockBucket, setRestockBucket] = useState<"SALEABLE" | "QUARANTINE_INSPECTION">("SALEABLE");
  const [reason, setReason] = useState("");
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const loading = Boolean(invoice && loadedId !== invoice.id);

  useEffect(() => {
    if (!invoice) return;
    let cancelled = false;
    void salesApi<{ lines?: ReturnableLine[] }>(`/api/company/sales/print?invoiceId=${encodeURIComponent(invoice.id)}`)
      .then((doc) => {
        if (cancelled) return;
        const fetched = doc.lines ?? [];
        setLines(fetched);
        const init: Record<string, string> = {};
        for (const l of fetched) init[l.productId] = "0";
        setQtyByProd(init);
        setErr(null);
        setRefundMode(Number(invoice.balanceDueOnKhata) > 0.005 ? "KHATA_CREDIT_NOTE" : "CASH");
      })
      .catch((e) => {
        if (!cancelled) setErr(e instanceof Error ? e.message : "Failed to load invoice lines.");
      })
      .finally(() => {
        if (!cancelled) setLoadedId(invoice.id);
      });
    return () => { cancelled = true; };
  }, [invoice]);

  if (!invoice) return null;

  async function handleFormSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const chosen = lines
      .map((l) => ({ productId: l.productId, returnBaseQty: Number(qtyByProd[l.productId] || 0) }))
      .filter((x) => x.returnBaseQty > 0);
    if (chosen.length === 0) {
      setErr("Enter return quantity > 0 for at least one item.");
      return;
    }
    setErr(null);
    const res = await onSubmit({
      action: "COUNTER_RETURN_REFUND",
      invoiceId: invoice!.id,
      refundMode,
      restockBucket,
      reason: reason.trim() || undefined,
      lines: chosen.map((c) => ({ productId: c.productId, returnBaseQty: c.returnBaseQty.toFixed(4) })),
    });
    if (!res.ok) setErr(res.error ?? "Failed to record return.");
  }

  return (
    <ResponsiveSheet
      open={Boolean(invoice)}
      title={`Return / Refund — ${invoice.invoiceNumber}`}
      subtitle={`Net Billed: ${formatRs(invoice.netPayableAmount)} · Khata Due: ${formatRs(invoice.balanceDueOnKhata)}`}
      onClose={onClose}
      closeDisabled={busy}
      mobileFullScreen
      desktopWidthClass="md:max-w-lg"
    >
      <form onSubmit={(e) => void handleFormSubmit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden text-xs">
        <ResponsiveSheetBody className="space-y-4">
          {err && <p role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 font-medium text-destructive">{err}</p>}
          {loading ? (
            <div className="py-6" />
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Items to Return (Base Qty)</p>
              {lines.map((l) => (
                <div key={l.productId} className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-card-subtle/40 p-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">{l.productName}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {l.skuCode} · Max {Number(l.orderedBaseQty)} · {formatRs(l.lineNetTotal)}
                    </p>
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={Number(l.orderedBaseQty)}
                    step="0.01"
                    aria-label={`Return qty for ${l.productName}`}
                    value={qtyByProd[l.productId] ?? "0"}
                    onChange={(e) => setQtyByProd((prev) => ({ ...prev, [l.productId]: e.target.value }))}
                    className="min-h-11 md:min-h-0 w-24 rounded-lg border border-input bg-input-background px-2.5 py-1.5 text-right font-mono font-bold text-foreground"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ret-mode" className="mb-1 block font-semibold text-foreground">Refund Mode</label>
              <select id="ret-mode" value={refundMode} onChange={(e) => setRefundMode(e.target.value as "CASH" | "KHATA_CREDIT_NOTE")} className="min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2">
                <option value="CASH">Cash Refund (Shift / Safe)</option>
                <option value="KHATA_CREDIT_NOTE">Credit Note to Khata</option>
              </select>
            </div>
            <div>
              <label htmlFor="ret-bkt" className="mb-1 block font-semibold text-foreground">Return Stock Condition</label>
              <select id="ret-bkt" value={restockBucket} onChange={(e) => setRestockBucket(e.target.value as "SALEABLE" | "QUARANTINE_INSPECTION")} className="min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2">
                <option value="SALEABLE">Good Condition (Saleable)</option>
                <option value="QUARANTINE_INSPECTION">Damaged / Quarantine</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ret-rsn" className="mb-1 block font-semibold text-foreground">Return Reason</label>
            <input id="ret-rsn" type="text" maxLength={240} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Unopened surplus stock / seal issue" className="min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2" />
          </div>
        </ResponsiveSheetBody>

        <ResponsiveSheetFooter>
          <button type="button" onClick={onClose} disabled={busy} className="min-h-11 md:min-h-9 rounded-xl border border-border bg-muted px-4 text-xs font-semibold">Cancel</button>
          <button type="submit" disabled={busy || loading || lines.length === 0} className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-destructive px-5 text-xs font-semibold text-destructive-foreground disabled:opacity-50">
            {busy ? "Processing..." : "Issue Return & Refund"}
          </button>
        </ResponsiveSheetFooter>
      </form>
    </ResponsiveSheet>
  );
}
