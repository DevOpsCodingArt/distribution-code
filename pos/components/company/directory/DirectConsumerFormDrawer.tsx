"use client";

import { useState, type ReactElement } from "react";
import type { B2cBuyerTier, DirectConsumerDto } from "@/lib/company/directory/types";
import { B2C_TIER_OPTIONS } from "./directory-client";

interface DirectConsumerFormDrawerProps {
  open: boolean;
  editing: DirectConsumerDto | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, isEdit: boolean) => Promise<void>;
}

export function DirectConsumerFormDrawer({
  open,
  editing,
  busy,
  onClose,
  onSubmit,
}: DirectConsumerFormDrawerProps): ReactElement | null {
  const [customerCode, setCustomerCode] = useState(() => editing?.customerCode ?? "");
  const [fullName, setFullName] = useState(() => editing?.fullName ?? "");
  const [phone, setPhone] = useState(() => editing?.phone ?? "");
  const [whatsappPhone, setWhatsappPhone] = useState(() => editing?.whatsappPhone ?? "");
  const [buyerTier, setBuyerTier] = useState<B2cBuyerTier>(() => editing?.buyerTier ?? "END_USER_MRP");
  const [address, setAddress] = useState(() => editing?.address ?? "");
  const [loyaltyPoints, setLoyaltyPoints] = useState(() => String(editing?.loyaltyPointsBalance ?? 0));
  const [isVerifiedActive, setIsVerifiedActive] = useState(() => editing?.isVerifiedActive ?? true);
  const [createPortalLogin, setCreatePortalLogin] = useState(false);
  const [portalPassword, setPortalPassword] = useState("");

  if (!open) return null;

  async function handleFormSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    await onSubmit(
      {
        ...(editing ? { id: editing.id } : {}),
        customerCode: customerCode.trim() || undefined,
        fullName,
        phone,
        whatsappPhone,
        buyerTier,
        address,
        loyaltyPointsBalance: loyaltyPoints,
        isVerifiedActive,
        createPortalLogin,
        portalPassword,
      },
      Boolean(editing)
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-foreground/35">
      <div className="h-full w-full max-w-md overflow-y-auto border-s border-border bg-card p-5 text-card-foreground">
        <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="text-base font-bold text-foreground">
              {editing ? `Edit Consumer — ${editing.customerCode}` : "Add Direct Consumer"}
            </h3>
            <p className="text-xs text-muted-foreground">
              B2C consumer profile using strict MRP / VIP pricing with zero trade credit exposure.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-border bg-card-subtle px-2.5 py-1 text-xs font-semibold hover:bg-muted"
          >
            Close
          </button>
        </div>

        <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4 text-xs">
          <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
            <div>
              <label htmlFor="con-name" className="mb-1 block font-semibold text-muted-foreground">Full Name *</label>
              <input id="con-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Ayesha Siddiqui" className="w-full rounded border border-input bg-background px-2.5 py-1.5" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="con-phone" className="mb-1 block font-semibold text-muted-foreground">Mobile Phone *</label>
                <input id="con-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+923211234567" className="w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label htmlFor="con-wa" className="mb-1 block font-semibold text-muted-foreground">WhatsApp Phone</label>
                <input id="con-wa" value={whatsappPhone} onChange={(e) => setWhatsappPhone(e.target.value)} placeholder="Optional" className="w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label htmlFor="con-code" className="mb-1 block font-semibold text-muted-foreground">Consumer Code (Auto)</label>
                <input id="con-code" disabled={Boolean(editing)} value={customerCode} onChange={(e) => setCustomerCode(e.target.value)} placeholder="CON-1001" className="w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono disabled:opacity-60" />
              </div>
              <div>
                <label htmlFor="con-tier" className="mb-1 block font-semibold text-muted-foreground">Consumer Tier</label>
                <select id="con-tier" value={buyerTier} onChange={(e) => setBuyerTier(e.target.value as B2cBuyerTier)} className="w-full rounded border border-input bg-background px-2.5 py-1.5">
                  {B2C_TIER_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="con-addr" className="mb-1 block font-semibold text-muted-foreground">Delivery Address</label>
              <input id="con-addr" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House 14, Block B, Model Town" className="w-full rounded border border-input bg-background px-2.5 py-1.5" />
            </div>
            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label htmlFor="con-pts" className="mb-1 block font-semibold text-muted-foreground">Loyalty Points</label>
                <input id="con-pts" type="number" min={0} value={loyaltyPoints} onChange={(e) => setLoyaltyPoints(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono" />
              </div>
              <div className="flex items-center gap-2 pt-4">
                <input id="con-act" type="checkbox" checked={isVerifiedActive} onChange={(e) => setIsVerifiedActive(e.target.checked)} />
                <label htmlFor="con-act" className="font-semibold">Consumer Active</label>
              </div>
            </div>
          </div>

          <div className="rounded border border-border bg-card-subtle p-3 space-y-2">
            <div className="flex items-center gap-2">
              <input id="con-portal" type="checkbox" checked={createPortalLogin} onChange={(e) => setCreatePortalLogin(e.target.checked)} />
              <label htmlFor="con-portal" className="font-semibold text-foreground">
                {editing?.hasPortalLogin ? "Reset Storefront Login Password" : "Provision B2C Storefront Login"}
              </label>
            </div>
            {createPortalLogin && (
              <div>
                <label htmlFor="con-pw" className="mb-1 block font-semibold text-muted-foreground">Password (min 6 chars)</label>
                <input id="con-pw" type="password" required minLength={6} value={portalPassword} onChange={(e) => setPortalPassword(e.target.value)} placeholder="Enter initial password" className="w-full rounded border border-input bg-background px-2.5 py-1.5" />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button type="button" onClick={onClose} className="rounded border border-border bg-muted px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" disabled={busy} className="rounded bg-primary px-4 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
              {editing ? "Save Consumer" : "Create Consumer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
