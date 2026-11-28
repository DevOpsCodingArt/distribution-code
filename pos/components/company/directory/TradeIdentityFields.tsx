"use client";

import type { ReactElement } from "react";

interface TradeIdentityFieldsProps {
  isEdit: boolean;
  shopOrBuyerName: string;
  setShopOrBuyerName: (v: string) => void;
  ownerContactName: string;
  setOwnerContactName: (v: string) => void;
  customerCode: string;
  phone: string;
  setPhone: (v: string) => void;
  whatsappPhone: string;
  setWhatsappPhone: (v: string) => void;
  address: string;
  setAddress: (v: string) => void;
  errors?: Record<string, string>;
}

export function TradeIdentityFields(p: TradeIdentityFieldsProps): ReactElement {
  const err = p.errors ?? {};
  return (
    <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
      <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        1. Business Identity &amp; Contact
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="trd-name" className="mb-1 block font-semibold text-muted-foreground">
            Business / Shop Name *
          </label>
          <input
            id="trd-name"
            value={p.shopOrBuyerName}
            onChange={(e) => p.setShopOrBuyerName(e.target.value)}
            placeholder="e.g. Al-Madina Super Store"
            className={`w-full rounded border bg-background px-2.5 py-1.5 ${err.shopOrBuyerName ? "border-destructive" : "border-input"}`}
          />
          {err.shopOrBuyerName && <p className="mt-1 text-[11px] text-destructive">{err.shopOrBuyerName}</p>}
        </div>
        <div>
          <label htmlFor="trd-owner" className="mb-1 block font-semibold text-muted-foreground">
            Owner / Contact Name
          </label>
          <input
            id="trd-owner"
            value={p.ownerContactName}
            onChange={(e) => p.setOwnerContactName(e.target.value)}
            placeholder="Haji Tariq"
            className={`w-full rounded border bg-background px-2.5 py-1.5 ${err.ownerContactName ? "border-destructive" : "border-input"}`}
          />
          {err.ownerContactName && <p className="mt-1 text-[11px] text-destructive">{err.ownerContactName}</p>}
        </div>
        <div>
          <label htmlFor="trd-code" className="mb-1 block font-semibold text-muted-foreground">
            Account Code (System Random · Locked)
          </label>
          <input
            id="trd-code"
            disabled
            readOnly
            value={p.isEdit ? p.customerCode : ""}
            placeholder="Auto-generated random ID"
            className="w-full cursor-not-allowed rounded border border-input bg-muted px-2.5 py-1.5 font-mono opacity-75"
          />
        </div>
        <div>
          <label htmlFor="trd-phone" className="mb-1 block font-semibold text-muted-foreground">
            Primary Phone *
          </label>
          <input
            id="trd-phone"
            type="tel"
            inputMode="tel"
            value={p.phone}
            onChange={(e) => p.setPhone(e.target.value)}
            placeholder="+923001234567"
            className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${err.phone ? "border-destructive" : "border-input"}`}
          />
          {err.phone && <p className="mt-1 text-[11px] text-destructive">{err.phone}</p>}
        </div>
        <div>
          <label htmlFor="trd-wa" className="mb-1 block font-semibold text-muted-foreground">
            WhatsApp Phone
          </label>
          <input
            id="trd-wa"
            type="tel"
            inputMode="tel"
            value={p.whatsappPhone}
            onChange={(e) => p.setWhatsappPhone(e.target.value)}
            placeholder="+923001234567"
            className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${err.whatsappPhone ? "border-destructive" : "border-input"}`}
          />
          {err.whatsappPhone && <p className="mt-1 text-[11px] text-destructive">{err.whatsappPhone}</p>}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="trd-addr" className="mb-1 block font-semibold text-muted-foreground">
            Shop / Delivery Address
          </label>
          <input
            id="trd-addr"
            value={p.address}
            onChange={(e) => p.setAddress(e.target.value)}
            placeholder="Main Boulevard, Gulberg III, Lahore"
            className={`w-full rounded border bg-background px-2.5 py-1.5 ${err.address ? "border-destructive" : "border-input"}`}
          />
          {err.address && <p className="mt-1 text-[11px] text-destructive">{err.address}</p>}
        </div>
      </div>
    </div>
  );
}
