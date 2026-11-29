"use client";

import type { ReactElement } from "react";
import type { EodHandoverRowDto, RoznamchaEntryDto } from "@/lib/company/finance/finance-types";
import { formatRs, formatShortDate, SOURCE_TYPE_LABELS } from "./finance-format";

export function RoznamchaMobileCards({
  entries,
  onSelectEntry,
}: {
  entries: RoznamchaEntryDto[];
  onSelectEntry: (entry: RoznamchaEntryDto) => void;
}): ReactElement {
  return (
    <div className="space-y-2.5 md:hidden">
      {entries.map((entry) => {
        const cashIn = Number(entry.cashInRs);
        const cashOut = Number(entry.cashOutRs);
        return (
          <button
            key={entry.id}
            type="button"
            onClick={() => onSelectEntry(entry)}
            className="flex w-full flex-col gap-2 rounded-2xl border border-border-subtle bg-card p-3.5 text-left text-xs shadow-xs active:bg-card-subtle"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono font-bold text-primary">{entry.voucherNumber}</span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {formatShortDate(entry.entryDate)}
                </span>
              </div>
              <span className="shrink-0 rounded-full border border-border bg-card-subtle px-2 py-0.5 text-[10px] font-semibold text-foreground">
                {SOURCE_TYPE_LABELS[entry.sourceType]}{entry.isVoided ? " · Voided" : ""}
              </span>
            </div>

            <p className="line-clamp-2 font-medium text-foreground">{entry.narration}</p>

            <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-2">
              <span className="truncate text-[11px] text-muted-foreground">
                By {entry.createdByName}
              </span>
              <div className="flex items-center gap-2 font-mono text-sm font-bold tabular-nums">
                {cashIn > 0 ? (
                  <span className="text-success">+{formatRs(entry.cashInRs)}</span>
                ) : null}
                {cashOut > 0 ? (
                  <span className="text-destructive">-{formatRs(entry.cashOutRs)}</span>
                ) : null}
                {cashIn <= 0 && cashOut <= 0 ? (
                  <span className="text-muted-foreground">GL Voucher →</span>
                ) : null}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function EodHandoverMobileCards({
  handovers,
}: {
  handovers: EodHandoverRowDto[];
}): ReactElement {
  if (handovers.length === 0) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-card p-6 text-center text-xs text-muted-foreground md:hidden">
        No EOD cash handovers posted yet.
      </div>
    );
  }
  return (
    <div className="space-y-2.5 md:hidden">
      {handovers.map((h) => {
        const shortNum = Number(h.shortagePostedToStaffLedger);
        return (
          <div key={h.id} className="space-y-2 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono font-bold text-foreground">{h.handoverNumber}</p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">{h.fieldStaffName}</p>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">
                {formatShortDate(h.routeDate)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-card-subtle/60 px-3 py-2 font-mono">
              <div>
                <p className="font-sans text-[10px] text-muted-foreground">Expected</p>
                <p className="font-semibold text-foreground">{formatRs(h.systemExpectedCash)}</p>
              </div>
              <div>
                <p className="font-sans text-[10px] text-muted-foreground">Handed Over</p>
                <p className="font-bold text-success">{formatRs(h.physicalCashHandedOver)}</p>
              </div>
              <div>
                <p className="font-sans text-[10px] text-muted-foreground">Shortage</p>
                <p className={`font-bold ${shortNum > 0 ? "text-destructive" : "text-muted-foreground"}`}>
                  {formatRs(h.shortagePostedToStaffLedger)}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">Verified by {h.verifiedByName}</p>
          </div>
        );
      })}
    </div>
  );
}
