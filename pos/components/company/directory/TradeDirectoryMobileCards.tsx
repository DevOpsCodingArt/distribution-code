"use client";

import Image from "next/image";
import type { ReactElement } from "react";
import type { RouteBeatDto, TradeAccountDto } from "@/lib/company/directory/types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { b2bTierBadgeClass, formatRs } from "./directory-client";

export function TradeAccountsMobileCards({
  accounts,
  busy,
  onEdit,
  onToggleActive,
}: {
  accounts: TradeAccountDto[];
  busy: boolean;
  onEdit: (acc: TradeAccountDto) => void;
  onToggleActive: (acc: TradeAccountDto) => Promise<void>;
}): ReactElement {
  if (accounts.length === 0) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-card p-8 text-center text-xs text-muted-foreground md:hidden">
        No trade accounts match your filters.
      </div>
    );
  }

  return (
    <div className="space-y-2.5 md:hidden">
      {accounts.map((acc) => {
        const thumbKey = acc.shopPhotoUrl ?? acc.portalAvatarUrl;
        return (
          <div key={acc.id} className="space-y-2.5 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs shadow-xs">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                {thumbKey ? (
                  <Image
                    unoptimized
                    src={buildMediaViewUrl(thumbKey)}
                    alt={acc.shopOrBuyerName}
                    width={40}
                    height={40}
                    className="h-10 w-10 shrink-0 rounded-xl border border-border object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted font-mono text-xs font-bold text-muted-foreground">
                    {acc.shopOrBuyerName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">{acc.shopOrBuyerName}</p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                    {acc.customerCode}{acc.ownerContactName ? ` · ${acc.ownerContactName}` : ""}
                  </p>
                </div>
              </div>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${b2bTierBadgeClass(acc.buyerTier)}`}>
                {acc.buyerTier}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-card-subtle/60 px-3 py-2">
              <div className="min-w-0">
                <a href={`tel:${acc.phone}`} className="font-mono font-semibold text-primary underline">
                  {acc.phone}
                </a>
                <p className="truncate text-[11px] text-muted-foreground">
                  {acc.routeBeatLabel ?? "Unassigned Beat"} (#{acc.visitSequenceOrder})
                </p>
              </div>
              <div className="text-right font-mono">
                <p className="font-bold text-foreground">
                  {acc.allowCreditBilling ? formatRs(acc.creditLimitAmount) : "Cash Only"}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {acc.creditAgingLimitDays}d · {acc.maxOpenUnpaidBills} bills
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${acc.isVerifiedActive ? "border-success/30 bg-success/10 text-success" : "border-border bg-muted text-muted-foreground"}`}>
                {acc.isVerifiedActive ? "ACTIVE" : "INACTIVE"}
              </span>
              {acc.hasPortalLogin && <span className="rounded-full border border-info/30 bg-info/10 px-2 py-0.5 text-[10px] font-semibold text-info">PORTAL</span>}
              {acc.hasChequeBounceLock && <span className="rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">BOUNCE HOLD</span>}
              {acc.documentPhotoUrl && (
                <a href={buildMediaViewUrl(acc.documentPhotoUrl)} target="_blank" rel="noreferrer" className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary underline">
                  KYC DOC
                </a>
              )}
            </div>

            <div className="flex items-center gap-2 border-t border-border-subtle pt-2.5">
              <button
                type="button"
                onClick={() => onEdit(acc)}
                className="min-h-11 flex-1 rounded-xl border border-border bg-card-subtle px-3 text-xs font-semibold text-foreground active:bg-muted"
              >
                View / Edit
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onToggleActive(acc)}
                className="min-h-11 flex-1 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground active:bg-muted disabled:opacity-50"
              >
                {acc.isVerifiedActive ? "Suspend" : "Activate"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function RouteBeatsMobileCards({
  beats,
  onEdit,
}: {
  beats: RouteBeatDto[];
  onEdit: (bt: RouteBeatDto) => void;
}): ReactElement {
  if (beats.length === 0) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-card p-8 text-center text-xs text-muted-foreground md:hidden">
        No route beats created yet.
      </div>
    );
  }

  return (
    <div className="space-y-2.5 md:hidden">
      {beats.map((bt) => (
        <div key={bt.id} className="space-y-2.5 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-bold text-primary">{bt.beatCode}</p>
              <p className="text-sm font-bold text-foreground">{bt.beatName}</p>
              <p className="text-[11px] text-muted-foreground">{bt.cityOrZone} · {bt.branchName}</p>
            </div>
            <span className="rounded-full bg-card-subtle px-2.5 py-0.5 font-mono text-[10px] font-semibold text-foreground">
              {bt.scheduledDayOfWeek ?? "—"}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-card-subtle/60 px-3 py-2 text-[11px]">
            <div>
              <p className="text-foreground">OT: <strong>{bt.assignedOrderTakerName ?? "—"}</strong></p>
              <p className="text-muted-foreground">Driver: {bt.assignedDriverName ?? "—"}</p>
            </div>
            <span className="font-mono text-xs font-bold text-foreground">{bt.linkedAccountsCount} shop(s)</span>
          </div>

          <button
            type="button"
            onClick={() => onEdit(bt)}
            className="min-h-11 w-full rounded-xl border border-border bg-card-subtle px-3 text-xs font-semibold text-foreground active:bg-muted"
          >
            Edit Route Beat
          </button>
        </div>
      ))}
    </div>
  );
}
