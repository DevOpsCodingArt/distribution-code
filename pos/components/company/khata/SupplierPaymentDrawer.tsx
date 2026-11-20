"use client";

import { useState, type ReactElement } from "react";
import { supplierPaymentSchema, validateFinanceSchema } from "@/lib/company/finance/finance-schemas";
import type { SupplierKhataRowDto } from "@/lib/company/finance/finance-types";
import { formatRs } from "../finance/finance-format";

interface SupplierPaymentDrawerProps {
  open: boolean;
  suppliers: SupplierKhataRowDto[];
  initialSupplierId: string | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}

function Err({ msg }: { msg?: string }): ReactElement | null {
  return msg ? <p className="mt-1 text-xs font-medium text-destructive">{msg}</p> : null;
}

export function SupplierPaymentDrawer({
  open,
  suppliers,
  initialSupplierId,
  busy,
  onClose,
  onSubmit,
}: SupplierPaymentDrawerProps): ReactElement | null {
  const [supplierId, setSupplierId] = useState(() => initialSupplierId ?? suppliers[0]?.id ?? "");
  const [paymentMode, setPaymentMode] = useState<"CASH" | "BANK_TRANSFER_QR">("CASH");
  const [amountPaid, setAmountPaid] = useState("");
  const [bankReferenceOrTxnId, setBankReferenceOrTxnId] = useState("");
  const [narration, setNarration] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateFinanceSchema(supplierPaymentSchema, {
      supplierId,
      paymentMode,
      amountPaid,
      bankReferenceOrTxnId,
      narration,
    });
    if (!check.ok) {
      setFieldErrors(check.fieldErrors);
      setBannerErr(check.firstError);
      return;
    }
    setFieldErrors({});
    setBannerErr(null);
    const res = await onSubmit({ kind: "SUPPLIER_PAYMENT", ...check.data });
    if (!res.ok) setBannerErr(res.error ?? "Failed to post supplier payment.");
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close supplier payment drawer"
        disabled={busy}
        onClick={() => !busy && onClose()}
        className="fixed inset-0 bg-foreground/25"
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-foreground">Pay Supplier</h2>
            <p className="text-xs text-muted-foreground">Posts DR Accounts Payable (2001) / CR Cash or Bank.</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
          >
            Close
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {bannerErr && (
              <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2.5 text-xs font-medium text-destructive">
                {bannerErr}
              </div>
            )}

            <div>
              <label htmlFor="sp-sup" className="block text-xs font-semibold text-foreground">Supplier *</label>
              <select
                id="sp-sup"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
              >
                <option value="">Select supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.supplierName} ({s.supplierCode}) · Payable {formatRs(s.currentPayableBalance)}
                  </option>
                ))}
              </select>
              <Err msg={fieldErrors.supplierId} />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="sp-mode" className="block text-xs font-semibold text-foreground">Paid From *</label>
                <select
                  id="sp-mode"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as "CASH" | "BANK_TRANSFER_QR")}
                  className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
                >
                  <option value="CASH">Cash in Safe (1001)</option>
                  <option value="BANK_TRANSFER_QR">Bank Transfer (1010)</option>
                </select>
              </div>
              <div>
                <label htmlFor="sp-amt" className="block text-xs font-semibold text-foreground">Amount (Rs.) *</label>
                <input
                  id="sp-amt"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  placeholder="50000.00"
                  className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground"
                />
                <Err msg={fieldErrors.amountPaid} />
              </div>
            </div>

            <div>
              <label htmlFor="sp-ref" className="block text-xs font-semibold text-foreground">
                Bank Reference {paymentMode === "BANK_TRANSFER_QR" ? "*" : "(Optional)"}
              </label>
              <input
                id="sp-ref"
                value={bankReferenceOrTxnId}
                onChange={(e) => setBankReferenceOrTxnId(e.target.value)}
                placeholder="IBFT-445210"
                className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground"
              />
              <Err msg={fieldErrors.bankReferenceOrTxnId} />
            </div>

            <div>
              <label htmlFor="sp-note" className="block text-xs font-semibold text-foreground">Note</label>
              <input
                id="sp-note"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="Settled against GRN stock purchase"
                className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
              />
              <Err msg={fieldErrors.narration} />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3.5">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
            >
              Post Payout
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
