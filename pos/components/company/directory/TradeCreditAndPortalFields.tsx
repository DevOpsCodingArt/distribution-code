"use client";

import type { ReactElement } from "react";

interface TradeCreditAndPortalFieldsProps {
  isEdit: boolean;
  hasPortalLogin: boolean;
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
  createPortalLogin: boolean;
  setCreatePortalLogin: (v: boolean) => void;
  portalPassword: string;
  setPortalPassword: (v: string) => void;
}

export function TradeCreditAndPortalFields(p: TradeCreditAndPortalFieldsProps): ReactElement {
  return (
    <>
      <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
        <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          3. Credit &amp; Risk Policy
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label htmlFor="trd-cl" className="mb-1 block font-semibold text-muted-foreground">Credit Limit (Rs)</label>
            <input id="trd-cl" type="number" step="0.01" value={p.creditLimitAmount} onChange={(e) => p.setCreditLimitAmount(e.target.value)} className="w-full rounded border border-input bg-background px-2 py-1.5 font-mono" />
          </div>
          <div>
            <label htmlFor="trd-age" className="mb-1 block font-semibold text-muted-foreground">Aging (Days)</label>
            <input id="trd-age" type="number" min={0} value={p.agingDays} onChange={(e) => p.setAgingDays(e.target.value)} className="w-full rounded border border-input bg-background px-2 py-1.5 font-mono" />
          </div>
          <div>
            <label htmlFor="trd-bills" className="mb-1 block font-semibold text-muted-foreground">Max Open Bills</label>
            <input id="trd-bills" type="number" min={0} value={p.maxOpenBills} onChange={(e) => p.setMaxOpenBills(e.target.value)} className="w-full rounded border border-input bg-background px-2 py-1.5 font-mono" />
          </div>
          <div>
            <label htmlFor="trd-ret" className="mb-1 block font-semibold text-muted-foreground">Return Cap (%)</label>
            <input id="trd-ret" type="number" step="0.01" value={p.returnCapPct} onChange={(e) => p.setReturnCapPct(e.target.value)} className="w-full rounded border border-input bg-background px-2 py-1.5 font-mono" />
          </div>
        </div>
        <div className="flex flex-wrap gap-4 pt-1">
          <div className="flex items-center gap-1.5">
            <input id="trd-cred" type="checkbox" checked={p.allowCreditBilling} onChange={(e) => p.setAllowCreditBilling(e.target.checked)} />
            <label htmlFor="trd-cred">Allow Credit Billing</label>
          </div>
          <div className="flex items-center gap-1.5">
            <input id="trd-chq" type="checkbox" checked={p.allowChequePayment} onChange={(e) => p.setAllowChequePayment(e.target.checked)} />
            <label htmlFor="trd-chq">Allow Cheque</label>
          </div>
          <div className="flex items-center gap-1.5">
            <input id="trd-act" type="checkbox" checked={p.isVerifiedActive} onChange={(e) => p.setIsVerifiedActive(e.target.checked)} />
            <label htmlFor="trd-act">Account Active</label>
          </div>
          {p.isEdit && (
            <div className="flex items-center gap-1.5">
              <input id="trd-bnc" type="checkbox" checked={p.hasBounceLock} onChange={(e) => p.setHasBounceLock(e.target.checked)} />
              <label htmlFor="trd-bnc" className="text-destructive font-semibold">Cheque Bounce Hold</label>
            </div>
          )}
        </div>
      </div>

      <div className="rounded border border-border bg-card-subtle p-3 space-y-2">
        <div className="flex items-center gap-2">
          <input id="trd-portal" type="checkbox" checked={p.createPortalLogin} onChange={(e) => p.setCreatePortalLogin(e.target.checked)} />
          <label htmlFor="trd-portal" className="font-semibold text-foreground">
            {p.hasPortalLogin ? "Reset / Update B2B Portal Login" : "Provision B2B Self-Service Portal Login"}
          </label>
        </div>
        {p.createPortalLogin && (
          <div>
            <label htmlFor="trd-pw" className="mb-1 block font-semibold text-muted-foreground">
              Portal Login Password (min 6 chars)
            </label>
            <input
              id="trd-pw"
              type="password"
              required
              minLength={6}
              value={p.portalPassword}
              onChange={(e) => p.setPortalPassword(e.target.value)}
              placeholder="Enter initial password"
              className="w-full rounded border border-input bg-background px-2.5 py-1.5"
            />
          </div>
        )}
      </div>
    </>
  );
}
