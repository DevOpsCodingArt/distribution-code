"use client";

import type { ReactElement } from "react";

interface TradeCreditAndPortalFieldsProps {
  idPrefix?: string;
  sectionTitle?: string;
  isEdit: boolean;
  creditLimitAmount: string;
  setCreditLimitAmount: (v: string) => void;
  agingDays: string;
  setAgingDays: (v: string) => void;
  maxOpenBills: string;
  setMaxOpenBills: (v: string) => void;
  returnCapPct: string;
  setReturnCapPct: (v: string) => void;
  allowCreditBilling: boolean;
  setAllowCreditBilling: (v: boolean) => void;
  allowChequePayment: boolean;
  setAllowChequePayment: (v: boolean) => void;
  isVerifiedActive: boolean;
  setIsVerifiedActive: (v: boolean) => void;
  hasBounceLock: boolean;
  setHasBounceLock: (v: boolean) => void;
  errors?: Record<string, string>;
}

export function TradeCreditAndPortalFields(p: TradeCreditAndPortalFieldsProps): ReactElement {
  const px = p.idPrefix ?? "trd";
  const err = p.errors ?? {};
  return (
    <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
      <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        {p.sectionTitle ?? "3. Credit & Risk Policy"}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label htmlFor={`${px}-cl`} className="mb-1 block font-semibold text-muted-foreground">Credit Limit (Rs)</label>
          <input id={`${px}-cl`} type="number" inputMode="decimal" step="0.01" value={p.creditLimitAmount} onChange={(e) => p.setCreditLimitAmount(e.target.value)} className={`w-full rounded border bg-background px-2 py-1.5 font-mono ${err.creditLimitAmount ? "border-destructive" : "border-input"}`} />
          {err.creditLimitAmount && <p className="mt-1 text-[11px] text-destructive">{err.creditLimitAmount}</p>}
        </div>
        <div>
          <label htmlFor={`${px}-age`} className="mb-1 block font-semibold text-muted-foreground">Aging (Days)</label>
          <input id={`${px}-age`} type="number" inputMode="numeric" min={0} value={p.agingDays} onChange={(e) => p.setAgingDays(e.target.value)} className={`w-full rounded border bg-background px-2 py-1.5 font-mono ${err.creditAgingLimitDays ? "border-destructive" : "border-input"}`} />
          {err.creditAgingLimitDays && <p className="mt-1 text-[11px] text-destructive">{err.creditAgingLimitDays}</p>}
        </div>
        <div>
          <label htmlFor={`${px}-bills`} className="mb-1 block font-semibold text-muted-foreground">Max Open Bills</label>
          <input id={`${px}-bills`} type="number" inputMode="numeric" min={0} value={p.maxOpenBills} onChange={(e) => p.setMaxOpenBills(e.target.value)} className={`w-full rounded border bg-background px-2 py-1.5 font-mono ${err.maxOpenUnpaidBills ? "border-destructive" : "border-input"}`} />
          {err.maxOpenUnpaidBills && <p className="mt-1 text-[11px] text-destructive">{err.maxOpenUnpaidBills}</p>}
        </div>
        <div>
          <label htmlFor={`${px}-ret`} className="mb-1 block font-semibold text-muted-foreground">Return Cap (%)</label>
          <input id={`${px}-ret`} type="number" inputMode="decimal" step="0.01" value={p.returnCapPct} onChange={(e) => p.setReturnCapPct(e.target.value)} className={`w-full rounded border bg-background px-2 py-1.5 font-mono ${err.maxAnnualDamageReturnPct ? "border-destructive" : "border-input"}`} />
          {err.maxAnnualDamageReturnPct && <p className="mt-1 text-[11px] text-destructive">{err.maxAnnualDamageReturnPct}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-4 pt-1">
        <div className="flex items-center gap-1.5">
          <input id={`${px}-cred`} type="checkbox" checked={p.allowCreditBilling} onChange={(e) => p.setAllowCreditBilling(e.target.checked)} />
          <label htmlFor={`${px}-cred`}>Allow Credit Billing</label>
        </div>
        <div className="flex items-center gap-1.5">
          <input id={`${px}-chq`} type="checkbox" checked={p.allowChequePayment} onChange={(e) => p.setAllowChequePayment(e.target.checked)} />
          <label htmlFor={`${px}-chq`}>Allow Cheque</label>
        </div>
        <div className="flex items-center gap-1.5">
          <input id={`${px}-act`} type="checkbox" checked={p.isVerifiedActive} onChange={(e) => p.setIsVerifiedActive(e.target.checked)} />
          <label htmlFor={`${px}-act`}>Account Active</label>
        </div>
        {p.isEdit && (
          <div className="flex items-center gap-1.5">
            <input id={`${px}-bnc`} type="checkbox" checked={p.hasBounceLock} onChange={(e) => p.setHasBounceLock(e.target.checked)} />
            <label htmlFor={`${px}-bnc`} className="text-destructive font-semibold">Cheque Bounce Hold</label>
          </div>
        )}
      </div>
    </div>
  );
}
