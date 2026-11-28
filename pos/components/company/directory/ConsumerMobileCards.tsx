"use client";

import Image from "next/image";
import type { ReactElement } from "react";
import type { DirectConsumerDto } from "@/lib/company/directory/types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatRs } from "./directory-client";

export function ConsumerMobileCards({
  consumers,
  busy,
  onEdit,
  onToggleActive,
}: {
  consumers: DirectConsumerDto[];
  busy: boolean;
  onEdit: (c: DirectConsumerDto) => void;
  onToggleActive: (c: DirectConsumerDto) => Promise<void>;
}): ReactElement {
  if (consumers.length === 0) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-card p-8 text-center text-xs text-muted-foreground md:hidden">
        No consumers match your filters.
      </div>
    );
  }

  return (
    <div className="space-y-2.5 md:hidden">
      {consumers.map((c) => {
        const thumbKey = c.photoUrl ?? c.portalAvatarUrl;
        return (
          <div key={c.id} className="space-y-2.5 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs shadow-xs">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                {thumbKey ? (
                  <Image
                    unoptimized
                    src={buildMediaViewUrl(thumbKey)}
                    alt={c.fullName}
                    width={40}
                    height={40}
                    className="h-10 w-10 shrink-0 rounded-xl border border-border object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted font-mono text-xs font-bold text-muted-foreground">
                    {c.fullName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">{c.fullName}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{c.customerCode}</p>
                </div>
              </div>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${c.buyerTier === "VIP_MEMBER" ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-card-subtle text-foreground"}`}>
                {c.buyerTier}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-card-subtle/60 px-3 py-2">
              <div>
                <a href={`tel:${c.phone}`} className="font-mono font-semibold text-primary underline">
                  {c.phone}
                </a>
                {c.address ? <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">{c.address}</p> : null}
              </div>
              <div className="text-right font-mono">
                <p className="font-bold text-foreground">
                  {c.allowCreditBilling ? formatRs(c.creditLimitAmount) : "Cash Only"}
                </p>
                <p className="text-[10px] text-primary">{c.loyaltyPointsBalance} pts</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${c.isVerifiedActive ? "border-success/30 bg-success/10 text-success" : "border-border bg-muted text-muted-foreground"}`}>
                {c.isVerifiedActive ? "ACTIVE" : "INACTIVE"}
              </span>
              {c.hasPortalLogin && <span className="rounded-full border border-info/30 bg-info/10 px-2 py-0.5 text-[10px] font-semibold text-info">PORTAL</span>}
              {c.hasChequeBounceLock && <span className="rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">BOUNCE HOLD</span>}
              {c.documentPhotoUrl && (
                <a href={buildMediaViewUrl(c.documentPhotoUrl)} target="_blank" rel="noreferrer" className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary underline">
                  KYC DOC
                </a>
              )}
            </div>

            <div className="flex items-center gap-2 border-t border-border-subtle pt-2.5">
              <button
                type="button"
                onClick={() => onEdit(c)}
                className="min-h-11 flex-1 rounded-xl border border-border bg-card-subtle px-3 text-xs font-semibold text-foreground active:bg-muted"
              >
                Edit
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onToggleActive(c)}
                className="min-h-11 flex-1 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground active:bg-muted disabled:opacity-50"
              >
                {c.isVerifiedActive ? "Suspend" : "Activate"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
