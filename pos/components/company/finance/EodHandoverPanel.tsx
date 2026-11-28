"use client";

import { useState, type ReactElement } from "react";
import { eodHandoverSchema, validateFinanceSchema } from "@/lib/company/finance/finance-schemas";
import type { EodHandoverRowDto, StaffPendingCashDto } from "@/lib/company/finance/finance-types";
import { formatRs, formatShortDate, PKR_DENOMS } from "./finance-format";
import { EodHandoverMobileCards } from "./FinanceMobileCards";

function makeZeroDenoms(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of PKR_DENOMS) out[String(d)] = 0;
  return out;
}

export function EodHandoverPanel({
  staffPendingCash,
  staffPicker,
  handovers,
  canWrite,
  busy,
  onSubmitHandover,
}: {
  staffPendingCash: StaffPendingCashDto[];
  staffPicker: Array<{ id: string; fullName: string }>;
  handovers: EodHandoverRowDto[];
  canWrite: boolean;
  busy: boolean;
  onSubmitHandover: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement {
  const [fieldStaffUserId, setFieldStaffUserId] = useState(() => staffPendingCash[0]?.userId ?? staffPicker[0]?.id ?? "");
  const [routeDate, setRouteDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [denoms, setDenoms] = useState<Record<string, number>>(makeZeroDenoms);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const pendingMatch = staffPendingCash.find((s) => s.userId === fieldStaffUserId) ?? null;
  const expectedRs = Number(pendingMatch?.expectedCashRs ?? "0");
  const physicalRs = PKR_DENOMS.reduce((acc, d) => acc + d * (denoms[String(d)] ?? 0), 0);
  const diffRs = expectedRs - physicalRs;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateFinanceSchema(eodHandoverSchema, {
      fieldStaffUserId,
      routeDate,
      denominations: denoms,
    });
    if (!check.ok) {
      setErrMsg(check.firstError);
      return;
    }
    setErrMsg(null);
    const res = await onSubmitHandover({ kind: "EOD_HANDOVER", ...check.data });
    if (res.ok) setDenoms(makeZeroDenoms());
    else setErrMsg(res.error ?? "Handover submission failed.");
  }

  return (
    <div className="space-y-5">
      {canWrite && (
        <form onSubmit={(e) => void handleSubmit(e)} className="rounded-2xl border border-border-subtle bg-card p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">End-of-Day (EOD) Cash Handover & Denomination Count</h2>
              <p className="text-xs text-muted-foreground">
                Reconciles provisional field cash receipts into Office Safe (1001) and posts any shortage to Staff Ledger (1250).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select field staff"
                value={fieldStaffUserId}
                onChange={(e) => setFieldStaffUserId(e.target.value)}
                className="rounded-xl border border-input bg-input-background px-3 py-2 text-xs font-semibold text-foreground"
              >
                <option value="">Select staff...</option>
                {staffPicker.map((s) => {
                  const p = staffPendingCash.find((x) => x.userId === s.id);
                  return (
                    <option key={s.id} value={s.id}>
                      {s.fullName}{p ? ` · Pending ${formatRs(p.expectedCashRs)}` : ""}
                    </option>
                  );
                })}
              </select>
              <input
                aria-label="Route Date"
                type="date"
                value={routeDate}
                onChange={(e) => setRouteDate(e.target.value)}
                className="rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>

          {errMsg && (
            <div className="mt-3 rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2 text-xs font-medium text-destructive">
              {errMsg}
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
            {PKR_DENOMS.map((d) => {
              const count = denoms[String(d)] ?? 0;
              return (
                <div key={d} className="rounded-xl border border-border-subtle bg-card-subtle p-2.5">
                  <label htmlFor={`denom-${d}`} className="block font-mono text-xs font-bold text-foreground">
                    {d === 1 ? "Coins Rs.1" : `Rs. ${d}`}
                  </label>
                  <input
                    id={`denom-${d}`}
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="100000"
                    value={count}
                    onChange={(e) => {
                      const v = Math.max(0, Math.floor(Number(e.target.value) || 0));
                      setDenoms((prev) => ({ ...prev, [String(d)]: v }));
                    }}
                    className="mt-1 min-h-10 md:min-h-0 w-full rounded-lg border border-input bg-input-background px-2 py-1 font-mono text-sm text-foreground"
                  />
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">{formatRs(d * count)}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-border-subtle bg-card-subtle p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">System Expected</p>
                <p className="font-mono text-base font-bold text-foreground">{formatRs(expectedRs)}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Physical Counted</p>
                <p className="font-mono text-base font-bold text-primary">{formatRs(physicalRs)}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Variance</p>
                <p className={`font-mono text-base font-bold ${diffRs > 0 ? "text-destructive" : diffRs < 0 ? "text-warning" : "text-success"}`}>
                  {diffRs > 0
                    ? `Shortage ${formatRs(diffRs)} -> GL 1250`
                    : diffRs < 0
                      ? `Excess ${formatRs(Math.abs(diffRs))}`
                      : "Balanced"}
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !fieldStaffUserId || (expectedRs === 0 && physicalRs === 0)}
              className="min-h-11 md:min-h-0 w-full sm:w-auto rounded-xl md:rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
            >
              Verify &amp; Post EOD Handover
            </button>
          </div>
        </form>
      )}

      <EodHandoverMobileCards handovers={handovers} />

      <div className="hidden md:block overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-sm">
        <table className="w-full text-left">
          <thead className="bg-card-subtle text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5">Handover #</th>
              <th className="px-4 py-2.5">Route Date</th>
              <th className="px-4 py-2.5">Field Staff</th>
              <th className="px-4 py-2.5 text-right">Expected</th>
              <th className="px-4 py-2.5 text-right">Physical Cash</th>
              <th className="px-4 py-2.5 text-right">Staff Shortage</th>
              <th className="px-4 py-2.5">Verified By</th>
            </tr>
          </thead>
          <tbody>
            {handovers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-xs text-muted-foreground">
                  No EOD cash handovers posted yet.
                </td>
              </tr>
            ) : (
              handovers.map((h) => (
                <tr key={h.id} className="border-t border-border-subtle">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-foreground">{h.handoverNumber}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{formatShortDate(h.routeDate)}</td>
                  <td className="px-4 py-3 text-sm font-medium text-foreground">{h.fieldStaffName}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-foreground">{formatRs(h.systemExpectedCash)}</td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-bold text-success">{formatRs(h.physicalCashHandedOver)}</td>
                  <td className={`px-4 py-3 text-right font-mono text-xs font-bold ${Number(h.shortagePostedToStaffLedger) > 0 ? "text-destructive" : "text-muted-foreground"}`}>
                    {formatRs(h.shortagePostedToStaffLedger)}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{h.verifiedByName}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
