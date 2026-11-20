"use client";

import Image from "next/image";
import { useState, type ReactElement } from "react";
import { pdcTransitionSchema, validateFinanceSchema } from "@/lib/company/finance/finance-schemas";
import type { ChequeVaultRowDto, PdcChequeStatus } from "@/lib/company/finance/finance-types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatRs, formatShortDate, PDC_STATUS_META } from "./finance-format";

type PdcFilter = "ALL" | "ACTIVE" | "CLEARED" | "BOUNCED";

function MaturityBadge({ chq }: { chq: ChequeVaultRowDto }): ReactElement | null {
  if (chq.status === "CLEARED" || chq.status === "BOUNCED_DISHONORED" || chq.status === "RETURNED_TO_CUSTOMER") {
    return null;
  }
  const d = chq.daysUntilMaturity;
  const cls =
    d < 0
      ? "border-destructive-border bg-destructive-subtle text-destructive"
      : d <= 3
        ? "border-warning-border bg-warning-subtle text-warning"
        : "border-border bg-card-subtle text-muted-foreground";
  const text = d < 0 ? `Past Due (${Math.abs(d)}d)` : d === 0 ? "Due Today" : `In ${d}d`;
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{text}</span>;
}

function ChequeActions({
  chq,
  canWrite,
  busy,
  onRunAction,
  onStartBounce,
}: {
  chq: ChequeVaultRowDto;
  canWrite: boolean;
  busy: boolean;
  onRunAction: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
  onStartBounce: (id: string) => void;
}): ReactElement | null {
  if (!canWrite) return null;
  const st: PdcChequeStatus = chq.status;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {st === "COLLECTED_IN_FIELD" && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void onRunAction({ chequeId: chq.id, action: "RECEIVE_IN_SAFE" })}
          className="rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
        >
          Receive in Safe
        </button>
      )}
      {(st === "COLLECTED_IN_FIELD" || st === "IN_CASHIER_SAFE") && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void onRunAction({ chequeId: chq.id, action: "DEPOSIT_IN_BANK" })}
          className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle disabled:opacity-50"
        >
          Deposit in Bank
        </button>
      )}
      {st === "DEPOSITED_IN_BANK" && (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onRunAction({ chequeId: chq.id, action: "MARK_CLEARED" })}
            className="rounded-full bg-success px-3 py-1.5 text-xs font-semibold text-success-foreground disabled:opacity-50"
          >
            Mark Cleared
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onStartBounce(chq.id)}
            className="rounded-full border border-destructive-border bg-destructive-subtle px-3 py-1.5 text-xs font-semibold text-destructive disabled:opacity-50"
          >
            Mark Bounced
          </button>
        </>
      )}
      {(st === "COLLECTED_IN_FIELD" || st === "IN_CASHIER_SAFE" || st === "BOUNCED_DISHONORED") && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void onRunAction({ chequeId: chq.id, action: "RETURN_TO_CUSTOMER" })}
          className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          Return
        </button>
      )}
    </div>
  );
}

export function ChequeVaultPanel({
  cheques,
  canWrite,
  busy,
  onTransition,
}: {
  cheques: ChequeVaultRowDto[];
  canWrite: boolean;
  busy: boolean;
  onTransition: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
}): ReactElement {
  const [filter, setFilter] = useState<PdcFilter>("ACTIVE");
  const [bouncingId, setBouncingId] = useState<string | null>(null);
  const [bounceReason, setBounceReason] = useState("");
  const [bouncePenaltyRs, setBouncePenaltyRs] = useState("0");
  const [bounceErr, setBounceErr] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  const visible = cheques.filter((c) => {
    if (filter === "ACTIVE") {
      return c.status === "COLLECTED_IN_FIELD" || c.status === "IN_CASHIER_SAFE" || c.status === "DEPOSITED_IN_BANK";
    }
    if (filter === "CLEARED") return c.status === "CLEARED";
    if (filter === "BOUNCED") return c.status === "BOUNCED_DISHONORED";
    return true;
  });

  async function submitBounce(e: React.FormEvent<HTMLFormElement>, chequeId: string): Promise<void> {
    e.preventDefault();
    const check = validateFinanceSchema(pdcTransitionSchema, {
      chequeId,
      action: "MARK_BOUNCED",
      bounceReason,
      bouncePenaltyRs,
    });
    if (!check.ok) {
      setBounceErr(check.firstError);
      return;
    }
    setBounceErr(null);
    const res = await onTransition(check.data);
    if (res.ok) {
      setBouncingId(null);
      setBounceReason("");
      setBouncePenaltyRs("0");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
        {(["ACTIVE", "CLEARED", "BOUNCED", "ALL"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3 py-1 transition-colors ${
              filter === f
                ? "border-primary bg-primary-subtle text-primary"
                : "border-border-subtle bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {f === "ACTIVE" ? "Active Vault" : f === "CLEARED" ? "Cleared" : f === "BOUNCED" ? "Bounced" : "All Cheques"}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center shadow-sm">
          <p className="text-sm font-bold text-foreground">No PDC cheques in this view</p>
          <p className="mt-1 text-xs text-muted-foreground">Record a PDC cheque from Party Ledgers to track safe custody and bank clearance.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((chq) => {
            const meta = PDC_STATUS_META[chq.status];
            return (
              <div key={chq.id} className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-foreground">#{chq.chequeNumber}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.tone}`}>{meta.label}</span>
                      <MaturityBadge chq={chq} />
                    </div>
                    <p className="text-sm font-semibold text-foreground">
                      {chq.customerName} <span className="font-mono text-xs text-muted-foreground">({chq.customerCode})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {chq.bankName}{chq.branchName ? ` · ${chq.branchName}` : ""} · Maturity {formatShortDate(chq.chequeMaturityDate)}
                    </p>
                    {chq.bounceReason && (
                      <p className="text-xs font-medium text-destructive">
                        Bounce Reason: {chq.bounceReason} (Penalty: {formatRs(chq.bouncePenaltyChargedRs)})
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col items-start gap-2 lg:items-end">
                    <p className="font-mono text-lg font-bold text-foreground">{formatRs(chq.chequeAmount)}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {chq.chequePhotoUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewKey(chq.chequePhotoUrl)}
                          className="rounded-full border border-border bg-card-subtle px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
                        >
                          View Scan
                        </button>
                      )}
                      <ChequeActions
                        chq={chq}
                        canWrite={canWrite}
                        busy={busy}
                        onRunAction={onTransition}
                        onStartBounce={(id) => {
                          setBouncingId(id);
                          setBounceErr(null);
                        }}
                      />
                    </div>
                  </div>
                </div>

                {bouncingId === chq.id && (
                  <form
                    onSubmit={(e) => void submitBounce(e, chq.id)}
                    className="mt-3 space-y-3 rounded-xl border border-destructive-border bg-destructive-subtle/40 p-3.5"
                  >
                    <p className="text-xs font-bold text-destructive">
                      Confirm Dishonored Cheque — activates Gate-Stop Freeze on {chq.customerName}
                    </p>
                    {bounceErr && <p className="text-xs font-medium text-destructive">{bounceErr}</p>}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label htmlFor={`br-${chq.id}`} className="block text-xs font-semibold text-foreground">Bounce Reason *</label>
                        <input
                          id={`br-${chq.id}`}
                          value={bounceReason}
                          onChange={(e) => setBounceReason(e.target.value)}
                          placeholder="Insufficient funds / signature mismatch"
                          className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground"
                        />
                      </div>
                      <div>
                        <label htmlFor={`bp-${chq.id}`} className="block text-xs font-semibold text-foreground">Penalty (Rs.)</label>
                        <input
                          id={`bp-${chq.id}`}
                          type="number"
                          min="0"
                          step="0.01"
                          value={bouncePenaltyRs}
                          onChange={(e) => setBouncePenaltyRs(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-1.5 font-mono text-xs text-foreground"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setBouncingId(null)}
                        className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-full bg-destructive px-4 py-1.5 text-xs font-semibold text-destructive-foreground disabled:opacity-50"
                      >
                        Confirm Bounce & Freeze
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}

      {previewKey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close cheque preview"
            onClick={() => setPreviewKey(null)}
            className="fixed inset-0 bg-foreground/40"
          />
          <div className="relative z-10 max-w-2xl rounded-2xl border border-border bg-card p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-bold text-foreground">Private Cheque Scan (R2)</p>
              <button type="button" onClick={() => setPreviewKey(null)} className="rounded-full border border-border px-3 py-1 text-xs font-semibold">
                Close
              </button>
            </div>
            <Image
              src={buildMediaViewUrl(previewKey)}
              alt="Scanned cheque front"
              width={720}
              height={360}
              unoptimized
              className="max-h-[70vh] w-auto rounded-xl border border-border-subtle object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
