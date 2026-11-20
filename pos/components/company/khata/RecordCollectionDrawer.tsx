"use client";

import { useState, type ReactElement } from "react";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
import { recordCollectionSchema, validateFinanceSchema } from "@/lib/company/finance/finance-schemas";
import type { CustomerKhataRowDto, PaymentMode } from "@/lib/company/finance/finance-types";
import { formatRs, PAYMENT_MODE_OPTIONS } from "../finance/finance-format";

interface RecordCollectionDrawerProps {
  open: boolean;
  customers: CustomerKhataRowDto[];
  initialCustomerId: string | null;
  canVerifyOfficeFinance: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}

interface CollectionDraft {
  customerId: string;
  paymentMode: PaymentMode;
  amountCollected: string;
  bankReferenceOrTxnId: string;
  narration: string;
  bankName: string;
  branchName: string;
  chequeNumber: string;
  chequeMaturityDate: string;
  chequePhotoUrl: string | null;
}

function Err({ msg }: { msg?: string }): ReactElement | null {
  return msg ? <p className="mt-1 text-xs font-medium text-destructive">{msg}</p> : null;
}

function PdcFieldsSection({
  draft,
  setDraft,
  fieldErrors,
  locked,
  setMediaBusy,
}: {
  draft: CollectionDraft;
  setDraft: React.Dispatch<React.SetStateAction<CollectionDraft>>;
  fieldErrors: Record<string, string>;
  locked: boolean;
  setMediaBusy: (b: boolean) => void;
}): ReactElement {
  return (
    <div className="space-y-3 rounded-xl border border-warning-border bg-warning-subtle/40 p-3.5">
      <p className="text-xs font-bold text-foreground">Post-Dated Cheque (PDC) Vault Details</p>
      <p className="text-[11px] text-muted-foreground">
        PDC enters the Cheque Vault. Customer Khata balance reduces only after bank clearance.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="kh-pdc-bank" className="block text-xs font-semibold text-foreground">Bank Name *</label>
          <input
            id="kh-pdc-bank"
            value={draft.bankName}
            onChange={(e) => setDraft((d) => ({ ...d, bankName: e.target.value }))}
            placeholder="Meezan Bank / HBL"
            className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
          />
          <Err msg={fieldErrors.bankName} />
        </div>
        <div>
          <label htmlFor="kh-pdc-branch" className="block text-xs font-semibold text-foreground">Branch</label>
          <input
            id="kh-pdc-branch"
            value={draft.branchName}
            onChange={(e) => setDraft((d) => ({ ...d, branchName: e.target.value }))}
            placeholder="Shahrah-e-Faisal"
            className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
          />
        </div>
        <div>
          <label htmlFor="kh-pdc-num" className="block text-xs font-semibold text-foreground">Cheque # *</label>
          <input
            id="kh-pdc-num"
            value={draft.chequeNumber}
            onChange={(e) => setDraft((d) => ({ ...d, chequeNumber: e.target.value }))}
            placeholder="00482911"
            className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground"
          />
          <Err msg={fieldErrors.chequeNumber} />
        </div>
        <div>
          <label htmlFor="kh-pdc-date" className="block text-xs font-semibold text-foreground">Maturity Date *</label>
          <input
            id="kh-pdc-date"
            type="date"
            value={draft.chequeMaturityDate}
            onChange={(e) => setDraft((d) => ({ ...d, chequeMaturityDate: e.target.value }))}
            className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
          />
          <Err msg={fieldErrors.chequeMaturityDate} />
        </div>
      </div>
      <ImageUploadField
        id="kh-pdc-scan"
        label="Cheque Front Scan (Private R2)"
        category="CHEQUE"
        value={draft.chequePhotoUrl}
        onChange={(key) => setDraft((d) => ({ ...d, chequePhotoUrl: key }))}
        onBusyChange={setMediaBusy}
        disabled={locked}
        captureEnvironment
        helperText="Optional high-clarity cheque photo stored privately per tenant."
      />
    </div>
  );
}

export function RecordCollectionDrawer({
  open,
  customers,
  initialCustomerId,
  canVerifyOfficeFinance,
  busy,
  onClose,
  onSubmit,
}: RecordCollectionDrawerProps): ReactElement | null {
  const [draft, setDraft] = useState<CollectionDraft>(() => ({
    customerId: initialCustomerId ?? customers[0]?.id ?? "",
    paymentMode: "CASH",
    amountCollected: "",
    bankReferenceOrTxnId: "",
    narration: "",
    bankName: "",
    branchName: "",
    chequeNumber: "",
    chequeMaturityDate: "",
    chequePhotoUrl: null,
  }));
  const [mediaBusy, setMediaBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  if (!open) return null;
  const locked = busy || mediaBusy;
  const selectedCustomer = customers.find((c) => c.id === draft.customerId) ?? null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateFinanceSchema(recordCollectionSchema, draft);
    if (!check.ok) {
      setFieldErrors(check.fieldErrors);
      setBannerErr(check.firstError);
      return;
    }
    setFieldErrors({});
    setBannerErr(null);
    const res = await onSubmit(check.data);
    if (!res.ok) setBannerErr(res.error ?? "Failed to record collection.");
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close collection drawer"
        disabled={locked}
        onClick={() => !locked && onClose()}
        className="fixed inset-0 bg-foreground/25"
      />
      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-foreground">Record Customer Collection</h2>
            <p className="text-xs text-muted-foreground">
              {canVerifyOfficeFinance
                ? "Posts immediately to Roznamcha & reduces customer Khata (FIFO)."
                : "Logs provisional field receipt pending EOD cashier handover."}
            </p>
          </div>
          <button
            type="button"
            disabled={locked}
            onClick={onClose}
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground disabled:opacity-50"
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
              <label htmlFor="kh-col-cust" className="block text-xs font-semibold text-foreground">Customer *</label>
              <select
                id="kh-col-cust"
                value={draft.customerId}
                onChange={(e) => setDraft((d) => ({ ...d, customerId: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shopOrBuyerName} ({c.customerCode}) · Due {formatRs(c.currentOutstandingBalance)}
                  </option>
                ))}
              </select>
              <Err msg={fieldErrors.customerId} />
              {selectedCustomer && (
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                  Current Khata: {formatRs(selectedCustomer.currentOutstandingBalance)} · Open Bills: {selectedCustomer.openUnpaidBillsCount}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="kh-col-mode" className="block text-xs font-semibold text-foreground">Payment Mode *</label>
                <select
                  id="kh-col-mode"
                  value={draft.paymentMode}
                  onChange={(e) => setDraft((d) => ({ ...d, paymentMode: e.target.value as PaymentMode }))}
                  className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
                >
                  {PAYMENT_MODE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="kh-col-amt" className="block text-xs font-semibold text-foreground">Amount (Rs.) *</label>
                <input
                  id="kh-col-amt"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={draft.amountCollected}
                  onChange={(e) => setDraft((d) => ({ ...d, amountCollected: e.target.value }))}
                  placeholder="25000.00"
                  className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground"
                />
                <Err msg={fieldErrors.amountCollected} />
              </div>
            </div>

            {draft.paymentMode !== "CHEQUE_PDC" && (
              <div>
                <label htmlFor="kh-col-ref" className="block text-xs font-semibold text-foreground">
                  Reference / Txn ID {(draft.paymentMode === "BANK_TRANSFER_QR" || draft.paymentMode === "MOBILE_WALLET") ? "*" : "(Optional)"}
                </label>
                <input
                  id="kh-col-ref"
                  value={draft.bankReferenceOrTxnId}
                  onChange={(e) => setDraft((d) => ({ ...d, bankReferenceOrTxnId: e.target.value }))}
                  placeholder="RAAST-998120 / Slip #"
                  className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground"
                />
                <Err msg={fieldErrors.bankReferenceOrTxnId} />
              </div>
            )}

            {draft.paymentMode === "CHEQUE_PDC" && (
              <PdcFieldsSection
                draft={draft}
                setDraft={setDraft}
                fieldErrors={fieldErrors}
                locked={locked}
                setMediaBusy={setMediaBusy}
              />
            )}

            <div>
              <label htmlFor="kh-col-note" className="block text-xs font-semibold text-foreground">Narration / Note</label>
              <input
                id="kh-col-note"
                value={draft.narration}
                onChange={(e) => setDraft((d) => ({ ...d, narration: e.target.value }))}
                placeholder="Received against pending invoices"
                className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground"
              />
              <Err msg={fieldErrors.narration} />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3.5">
            <button
              type="button"
              disabled={locked}
              onClick={onClose}
              className="rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={locked}
              className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
            >
              Save Collection
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
