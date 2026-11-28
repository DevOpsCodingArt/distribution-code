"use client";

import type { ReactElement } from "react";
import type { B2cBuyerTier } from "@/lib/company/directory/types";
import { B2C_TIER_OPTIONS } from "./directory-client";

interface ConsumerIdentityFieldsProps {
  isEdit: boolean;
  customerCode: string;
  fullName: string;
  setFullName: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  whatsappPhone: string;
  setWhatsappPhone: (v: string) => void;
  buyerTier: B2cBuyerTier;
  setBuyerTier: (v: B2cBuyerTier) => void;
  loyaltyPoints: string;
  setLoyaltyPoints: (v: string) => void;
  taxRegistrationNo: string;
  setTaxRegistrationNo: (v: string) => void;
  address: string;
  setAddress: (v: string) => void;
  isTaxFiler: boolean;
  setIsTaxFiler: (v: boolean) => void;
  errors?: Record<string, string>;
}

function ErrText({ msg }: { msg?: string }): ReactElement | null {
  return msg ? <p className="mt-1 text-[11px] text-destructive">{msg}</p> : null;
}

function boxBorder(msg?: string): string {
  return msg ? "border-destructive" : "border-input";
}

export function ConsumerIdentityFields(p: ConsumerIdentityFieldsProps): ReactElement {
  const err = p.errors ?? {};
  return (
    <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
      <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        1. Consumer Identity &amp; Tax
      </div>
      <div>
        <label htmlFor="con-name" className="mb-1 block font-semibold text-muted-foreground">Full Name *</label>
        <input id="con-name" value={p.fullName} onChange={(e) => p.setFullName(e.target.value)} placeholder="e.g. Ayesha Siddiqui" className={`w-full rounded border bg-background px-2.5 py-1.5 ${boxBorder(err.fullName)}`} />
        <ErrText msg={err.fullName} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="con-phone" className="mb-1 block font-semibold text-muted-foreground">Mobile Phone *</label>
          <input id="con-phone" type="tel" inputMode="tel" value={p.phone} onChange={(e) => p.setPhone(e.target.value)} placeholder="+923211234567" className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${boxBorder(err.phone)}`} />
          <ErrText msg={err.phone} />
        </div>
        <div>
          <label htmlFor="con-wa" className="mb-1 block font-semibold text-muted-foreground">WhatsApp Phone</label>
          <input id="con-wa" type="tel" inputMode="tel" value={p.whatsappPhone} onChange={(e) => p.setWhatsappPhone(e.target.value)} placeholder="Optional" className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${boxBorder(err.whatsappPhone)}`} />
          <ErrText msg={err.whatsappPhone} />
        </div>
        <div>
          <label htmlFor="con-code" className="mb-1 block font-semibold text-muted-foreground">Consumer Code (System Random · Locked)</label>
          <input id="con-code" disabled readOnly value={p.isEdit ? p.customerCode : ""} placeholder="Auto-generated random ID" className="w-full cursor-not-allowed rounded border border-input bg-muted px-2.5 py-1.5 font-mono opacity-75" />
        </div>
        <div>
          <label htmlFor="con-tier" className="mb-1 block font-semibold text-muted-foreground">Consumer Tier</label>
          <select id="con-tier" value={p.buyerTier} onChange={(e) => p.setBuyerTier(e.target.value as B2cBuyerTier)} className="w-full rounded border border-input bg-background px-2.5 py-1.5">
            {B2C_TIER_OPTIONS.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="con-pts" className="mb-1 block font-semibold text-muted-foreground">Loyalty Points</label>
          <input id="con-pts" type="number" inputMode="numeric" min={0} value={p.loyaltyPoints} onChange={(e) => p.setLoyaltyPoints(e.target.value)} className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${boxBorder(err.loyaltyPointsBalance)}`} />
          <ErrText msg={err.loyaltyPointsBalance} />
        </div>
        <div>
          <label htmlFor="con-ntn" className="mb-1 block font-semibold text-muted-foreground">CNIC / NTN (Optional)</label>
          <input id="con-ntn" value={p.taxRegistrationNo} onChange={(e) => p.setTaxRegistrationNo(e.target.value)} placeholder="35202-1234567-1" className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${boxBorder(err.taxRegistrationNo)}`} />
          <ErrText msg={err.taxRegistrationNo} />
        </div>
      </div>
      <div>
        <label htmlFor="con-addr" className="mb-1 block font-semibold text-muted-foreground">Delivery Address</label>
        <input id="con-addr" value={p.address} onChange={(e) => p.setAddress(e.target.value)} placeholder="House 14, Block B, Model Town" className={`w-full rounded border bg-background px-2.5 py-1.5 ${boxBorder(err.address)}`} />
        <ErrText msg={err.address} />
      </div>
      <div className="flex items-center gap-2 pt-1">
        <input id="con-filer" type="checkbox" checked={p.isTaxFiler} onChange={(e) => p.setIsTaxFiler(e.target.checked)} />
        <label htmlFor="con-filer" className="font-semibold text-foreground">Registered Tax Filer</label>
      </div>
    </div>
  );
}
