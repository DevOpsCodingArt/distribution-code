"use client";

import Image from "next/image";
import type { ReactElement } from "react";
import type { RouteBeatDto, TradeAccountDto } from "@/lib/company/directory/types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { b2bTierBadgeClass, formatRs } from "./directory-client";
import { RouteBeatsMobileCards, TradeAccountsMobileCards } from "./TradeDirectoryMobileCards";

export function TradeAccountsTable({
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
  return (
    <>
      <TradeAccountsMobileCards
        accounts={accounts}
        busy={busy}
        onEdit={onEdit}
        onToggleActive={onToggleActive}
      />
      <div className="hidden md:block overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/50 text-[11px] uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Code &amp; Business</th>
              <th className="px-3 py-2">Tier &amp; Channel</th>
              <th className="px-3 py-2">Phone / Beat</th>
              <th className="px-3 py-2 text-right">Credit Limit</th>
              <th className="px-3 py-2">Portal / Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {accounts.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">No trade accounts match your filters.</td></tr>
            ) : (
              accounts.map((acc) => {
                const thumbKey = acc.shopPhotoUrl ?? acc.portalAvatarUrl;
                return (
                  <tr key={acc.id} className="hover:bg-muted/30">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2.5">
                        {thumbKey ? (
                          <Image
                            unoptimized
                            src={buildMediaViewUrl(thumbKey)}
                            alt={acc.shopOrBuyerName}
                            width={32}
                            height={32}
                            className="h-8 w-8 shrink-0 rounded border border-border object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-muted text-[11px] font-bold text-muted-foreground">
                            {acc.shopOrBuyerName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-foreground">{acc.shopOrBuyerName}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {acc.customerCode} {acc.ownerContactName ? `· ${acc.ownerContactName}` : ""}
                          </div>
                          {acc.portalEmail && (
                            <div className="text-[11px] text-muted-foreground">{acc.portalEmail}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${b2bTierBadgeClass(acc.buyerTier)}`}>
                        {acc.buyerTier}
                      </span>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">{acc.channelType}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-mono">{acc.phone}</div>
                      <div className="text-[11px] text-muted-foreground">{acc.routeBeatLabel ?? "Unassigned Beat"} (#{acc.visitSequenceOrder})</div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      <div>{acc.allowCreditBilling ? formatRs(acc.creditLimitAmount) : "Cash Only"}</div>
                      <div className="text-[11px] text-muted-foreground">{acc.creditAgingLimitDays}d · {acc.maxOpenUnpaidBills} bills</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${acc.isVerifiedActive ? "border-success/30 bg-success/10 text-success" : "border-border bg-muted text-muted-foreground"}`}>
                          {acc.isVerifiedActive ? "ACTIVE" : "INACTIVE"}
                        </span>
                        {acc.hasPortalLogin && <span className="rounded border border-info/30 bg-info/10 px-1.5 py-0.5 text-[10px] font-semibold text-info">PORTAL</span>}
                        {acc.documentPhotoUrl && (
                          <a
                            href={buildMediaViewUrl(acc.documentPhotoUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:underline"
                          >
                            KYC DOC
                          </a>
                        )}
                        {acc.hasChequeBounceLock && <span className="rounded border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">BOUNCE HOLD</span>}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => onEdit(acc)} className="rounded border border-border bg-card-subtle px-2 py-1 text-[11px] font-semibold hover:bg-muted">Edit</button>
                        <button type="button" disabled={busy} onClick={() => void onToggleActive(acc)} className="rounded border border-border bg-card-subtle px-2 py-1 text-[11px] font-semibold hover:bg-muted disabled:opacity-50">
                          {acc.isVerifiedActive ? "Suspend" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function RouteBeatsTable({
  beats,
  onEdit,
}: {
  beats: RouteBeatDto[];
  onEdit: (bt: RouteBeatDto) => void;
}): ReactElement {
  return (
    <>
      <RouteBeatsMobileCards beats={beats} onEdit={onEdit} />
      <div className="hidden md:block overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/50 text-[11px] uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Beat Code &amp; Name</th>
              <th className="px-3 py-2">City / Branch</th>
              <th className="px-3 py-2">Schedule</th>
              <th className="px-3 py-2">Order Taker / Driver</th>
              <th className="px-3 py-2 text-right">Shops</th>
              <th className="px-3 py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {beats.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">No route beats created yet.</td></tr>
            ) : (
              beats.map((bt) => (
                <tr key={bt.id} className="hover:bg-muted/30">
                  <td className="px-3 py-2"><div className="font-mono font-semibold">{bt.beatCode}</div><div className="text-foreground">{bt.beatName}</div></td>
                  <td className="px-3 py-2"><div>{bt.cityOrZone}</div><div className="text-[11px] text-muted-foreground">{bt.branchName}</div></td>
                  <td className="px-3 py-2 font-mono">{bt.scheduledDayOfWeek ?? "—"}</td>
                  <td className="px-3 py-2 text-[11px]"><div>OT: {bt.assignedOrderTakerName ?? "—"}</div><div className="text-muted-foreground">Drv: {bt.assignedDriverName ?? "—"}</div></td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">{bt.linkedAccountsCount}</td>
                  <td className="px-3 py-2 text-right">
                    <button type="button" onClick={() => onEdit(bt)} className="rounded border border-border bg-card-subtle px-2 py-1 text-[11px] font-semibold hover:bg-muted">Edit</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
