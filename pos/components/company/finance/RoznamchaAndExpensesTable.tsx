"use client";

import type { ReactElement } from "react";
import type { RoznamchaEntryDto } from "@/lib/company/finance/finance-types";
import { formatRs, formatShortDate, SOURCE_TYPE_LABELS } from "./finance-format";
import { RoznamchaMobileCards } from "./FinanceMobileCards";

export function RoznamchaAndExpensesTable({
  entries,
  emptyTitle,
  emptyNote,
  onSelectEntry,
}: {
  entries: RoznamchaEntryDto[];
  emptyTitle: string;
  emptyNote: string;
  onSelectEntry: (entry: RoznamchaEntryDto) => void;
}): ReactElement {
  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center shadow-sm">
        <p className="text-sm font-bold text-foreground">{emptyTitle}</p>
        <p className="mt-1 text-xs text-muted-foreground">{emptyNote}</p>
      </div>
    );
  }

  return (
    <>
      <RoznamchaMobileCards entries={entries} onSelectEntry={onSelectEntry} />
      <div className="hidden md:block overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-sm">
      <table className="w-full text-left">
        <thead className="bg-card-subtle text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5">Date</th>
            <th className="px-4 py-2.5">Voucher #</th>
            <th className="px-4 py-2.5">Source</th>
            <th className="px-4 py-2.5">Narration</th>
            <th className="px-4 py-2.5 text-right">Cash / Bank In (+)</th>
            <th className="px-4 py-2.5 text-right">Cash / Bank Out (-)</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const cashIn = Number(entry.cashInRs);
            const cashOut = Number(entry.cashOutRs);
            return (
              <tr key={entry.id} className="border-t border-border-subtle transition-colors hover:bg-card-subtle">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                  {formatShortDate(entry.entryDate)}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onSelectEntry(entry)}
                    className="font-mono text-xs font-semibold text-primary hover:underline"
                  >
                    {entry.voucherNumber}
                  </button>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="rounded-full border border-border bg-card-subtle px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                      {SOURCE_TYPE_LABELS[entry.sourceType]}
                    </span>
                    {entry.isVoided && (
                      <span className="rounded-full border border-destructive-border bg-destructive-subtle px-2 py-0.5 text-[10px] font-bold text-destructive">
                        Voided
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-foreground">
                  <p className="font-medium">{entry.narration}</p>
                  <p className="text-[11px] text-muted-foreground">By {entry.createdByName}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-bold text-success">
                  {cashIn > 0 ? `+${formatRs(entry.cashInRs)}` : "-"}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-bold text-destructive">
                  {cashOut > 0 ? `-${formatRs(entry.cashOutRs)}` : "-"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </>
  );
}
