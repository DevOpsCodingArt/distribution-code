"use client";

import { useState, type ReactElement } from "react";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";
import type {
  PortalClaimCategory,
  PortalClaimsPayload,
} from "@/lib/portal/portal-types";
import { toast } from "@/lib/ui/toast";
import {
  CLAIM_CATEGORY_LABELS,
  formatQty,
  formatRs,
  formatShortDate,
  portalApi,
} from "./portal-api";

export function PortalClaimsShell({
  initialData,
}: {
  initialData: PortalClaimsPayload;
}): ReactElement {
  const [data, setData] = useState<PortalClaimsPayload>(initialData);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedLineKey, setSelectedLineKey] = useState(() => {
    const first = initialData.eligibleLines[0];
    return first ? `${first.invoiceId}|${first.productId}|${first.batchId}` : "";
  });
  const [category, setCategory] = useState<PortalClaimCategory>("TRANSIT_DAMAGE_LEAKAGE");
  const [qty, setQty] = useState("1");
  const [notes, setNotes] = useState("");
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const activeEligible = data.eligibleLines.find(
    (l) => `${l.invoiceId}|${l.productId}|${l.batchId}` === selectedLineKey
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (!activeEligible) {
      setErr("Select an invoiced batch line to file a claim.");
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      const res = await portalApi<{ claimId: string; rmaNumber: string }>("/api/portal/claims", {
        method: "POST",
        body: JSON.stringify({
          invoiceId: activeEligible.invoiceId,
          productId: activeEligible.productId,
          batchId: activeEligible.batchId,
          claimCategory: category,
          claimedBaseQty: Number(qty),
          notes,
          photoKey,
        }),
      });
      const fresh = await portalApi<PortalClaimsPayload>("/api/portal/claims");
      setData(fresh);
      setSheetOpen(false);
      setNotes("");
      setPhotoKey(null);
      toast.success(`Claim ${res.rmaNumber} submitted for warehouse inspection.`);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Failed to submit claim.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
            My Claims &amp; Returns (RMA)
          </h1>
          <p className="text-xs text-muted-foreground">
            Submit damaged, short, or expired batch claims with photo evidence and track credit notes.
          </p>
        </div>
        <button
          type="button"
          disabled={data.eligibleLines.length === 0}
          onClick={() => {
            setErr(null);
            setSheetOpen(true);
          }}
          className="min-h-11 md:min-h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-45"
        >
          + Submit New Claim
        </button>
      </div>

      {data.claims.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center space-y-2">
          <p className="text-sm font-bold text-foreground">No claims submitted yet</p>
          <p className="text-xs text-muted-foreground">
            {data.eligibleLines.length > 0
              ? "Click Submit New Claim to report damaged, short, or expired stock from your delivered invoices."
              : "Claims become available once your orders are invoiced."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.claims.map((clm) => (
            <div key={clm.id} className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs space-y-3 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-foreground">{clm.rmaNumber}</span>
                    <span className="rounded-full border border-border bg-card-subtle px-2 py-0.5 text-[10px] font-bold text-foreground">
                      {clm.status.replaceAll("_", " ")}
                    </span>
                    <span className="rounded-full border border-warning-border bg-warning-subtle px-2 py-0.5 text-[10px] font-semibold text-warning">
                      {CLAIM_CATEGORY_LABELS[clm.claimCategory]}
                    </span>
                  </div>
                  <p className="mt-0.5 text-muted-foreground">
                    Filed {formatShortDate(clm.createdAt)}
                    {clm.originalInvoiceNumber ? ` · Invoice ${clm.originalInvoiceNumber}` : ""}
                    {clm.generatedCreditNoteNumber ? ` · Credit Note ${clm.generatedCreditNoteNumber}` : ""}
                  </p>
                </div>
                <div className="text-right font-mono">
                  <p className="font-bold text-foreground">Claimed {formatRs(clm.totalClaimedGrossAmount)}</p>
                  {Number(clm.approvedNetCreditAmount) > 0 && (
                    <p className="font-bold text-success">Approved {formatRs(clm.approvedNetCreditAmount)}</p>
                  )}
                </div>
              </div>

              <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-card-subtle/50">
                {clm.lines.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <div>
                      <p className="font-semibold text-foreground">{l.productName}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Batch {l.batchLotNumber} · Claimed {formatQty(l.claimedBaseQty)} · {l.inspectionDisposition.replaceAll("_", " ")}
                      </p>
                    </div>
                    {l.photoKeys.length > 0 && (
                      <span className="rounded-full border border-primary/30 bg-primary-subtle px-2 py-0.5 text-[10px] font-semibold text-primary">
                        {l.photoKeys.length} photo(s) attached
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {clm.rejectionOrInspectionNotes && (
                <p className="text-muted-foreground">Notes: {clm.rejectionOrInspectionNotes}</p>
              )}
            </div>
          ))}
        </div>
      )}

      <ResponsiveSheet
        open={sheetOpen}
        title="Submit Stock Claim (RMA)"
        subtitle="Select the purchased invoice batch and attach optional photo evidence."
        onClose={() => setSheetOpen(false)}
        closeDisabled={busy}
        desktopWidthClass="md:max-w-lg"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden text-xs">
          <ResponsiveSheetBody className="space-y-3.5">
            {err && (
              <p role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 font-semibold text-destructive">
                {err}
              </p>
            )}

            <div>
              <label htmlFor="clm-line" className="mb-1 block font-semibold text-foreground">
                Invoiced Product &amp; Batch *
              </label>
              <select
                id="clm-line"
                value={selectedLineKey}
                onChange={(e) => setSelectedLineKey(e.target.value)}
                className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-foreground"
              >
                {data.eligibleLines.map((l) => {
                  const key = `${l.invoiceId}|${l.productId}|${l.batchId}`;
                  return (
                    <option key={key} value={key}>
                      {l.invoiceNumber} · {l.productName} (Batch {l.batchLotNumber}, Max {formatQty(l.orderedBaseQty)})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="clm-cat" className="mb-1 block font-semibold text-foreground">
                  Claim Reason *
                </label>
                <select
                  id="clm-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PortalClaimCategory)}
                  className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-foreground"
                >
                  {(Object.keys(CLAIM_CATEGORY_LABELS) as PortalClaimCategory[]).map((k) => (
                    <option key={k} value={k}>{CLAIM_CATEGORY_LABELS[k]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="clm-qty" className="mb-1 block font-semibold text-foreground">
                  Affected Base Qty *
                </label>
                <input
                  id="clm-qty"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max={activeEligible?.orderedBaseQty ?? undefined}
                  step="0.01"
                  required
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 font-mono text-foreground"
                />
              </div>
            </div>

            <div>
              <label htmlFor="clm-notes" className="mb-1 block font-semibold text-foreground">
                Description / Notes
              </label>
              <textarea
                id="clm-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Describe damage, leakage, or expiry issue..."
                className="w-full rounded-xl border border-input bg-input-background px-3 py-2 text-foreground"
              />
            </div>

            <ImageUploadField
              id="portal-claim-photo"
              label="Evidence Photo (Optional)"
              category="CLAIM"
              value={photoKey}
              onChange={setPhotoKey}
              onBusyChange={setMediaBusy}
              disabled={busy}
              captureEnvironment
            />
          </ResponsiveSheetBody>

          <ResponsiveSheetFooter>
            <button
              type="button"
              disabled={busy}
              onClick={() => setSheetOpen(false)}
              className="min-h-11 md:min-h-9 rounded-xl border border-border bg-background px-4 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || mediaBusy || !activeEligible}
              className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
            >
              {busy ? "Submitting..." : "Submit Claim"}
            </button>
          </ResponsiveSheetFooter>
        </form>
      </ResponsiveSheet>
    </section>
  );
}
