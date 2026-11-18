"use client";

import { useState, type ReactElement } from "react";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
import { directConsumerFormSchema, validateWithSchema } from "@/lib/company/directory/directory-zod";
import type { B2cBuyerTier, DirectConsumerDto } from "@/lib/company/directory/types";
import { B2C_TIER_OPTIONS } from "./directory-client";
import { TradeCreditAndPortalFields } from "./TradeCreditAndPortalFields";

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
  const [fullName, setFullName] = useState(() => editing?.fullName ?? "");
  const [phone, setPhone] = useState(() => editing?.phone ?? "");
  const [whatsappPhone, setWhatsappPhone] = useState(() => editing?.whatsappPhone ?? "");
  const [buyerTier, setBuyerTier] = useState<B2cBuyerTier>(() => editing?.buyerTier ?? "END_USER_MRP");
  const [address, setAddress] = useState(() => editing?.address ?? "");
  const [taxRegistrationNo, setTaxRegistrationNo] = useState(() => editing?.taxRegistrationNo ?? "");
  const [isTaxFiler, setIsTaxFiler] = useState(() => editing?.isTaxFiler ?? false);
  const [loyaltyPoints, setLoyaltyPoints] = useState(() => String(editing?.loyaltyPointsBalance ?? 0));
  const [allowCreditBilling, setAllowCreditBilling] = useState(() => editing?.allowCreditBilling ?? false);
  const [allowChequePayment, setAllowChequePayment] = useState(() => editing?.allowChequePayment ?? false);
  const [creditLimitAmount, setCreditLimitAmount] = useState(() => editing?.creditLimitAmount ?? "0.00");
  const [agingDays, setAgingDays] = useState(() => String(editing?.creditAgingLimitDays ?? 15));
  const [maxOpenBills, setMaxOpenBills] = useState(() => String(editing?.maxOpenUnpaidBills ?? 3));
  const [returnCapPct, setReturnCapPct] = useState(() => editing?.maxAnnualDamageReturnPct ?? "1.50");
  const [hasBounceLock, setHasBounceLock] = useState(() => editing?.hasChequeBounceLock ?? false);
  const [isVerifiedActive, setIsVerifiedActive] = useState(() => editing?.isVerifiedActive ?? false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(() => editing?.photoUrl ?? null);
  const [documentPhotoUrl, setDocumentPhotoUrl] = useState<string | null>(() => editing?.documentPhotoUrl ?? null);
  const [createPortalLogin, setCreatePortalLogin] = useState(() => Boolean(editing?.hasPortalLogin));
  const [portalEmail, setPortalEmail] = useState(() => editing?.portalEmail ?? "");
  const [portalPassword, setPortalPassword] = useState("");
  const [portalAvatarUrl, setPortalAvatarUrl] = useState<string | null>(() => editing?.portalAvatarUrl ?? null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formBanner, setFormBanner] = useState<string | null>(null);

  if (!open) return null;

  function clearErr(key: string): void {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  async function handleFormSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const rawPayload = {
      fullName,
      phone,
      whatsappPhone,
      buyerTier,
      address,
      taxRegistrationNo,
      isTaxFiler,
      loyaltyPointsBalance: loyaltyPoints,
      allowCreditBilling,
      allowChequePayment,
      creditLimitAmount,
      creditAgingLimitDays: agingDays,
      maxOpenUnpaidBills: maxOpenBills,
      maxAnnualDamageReturnPct: returnCapPct,
      hasChequeBounceLock: hasBounceLock,
      isVerifiedActive,
      photoUrl,
      documentPhotoUrl,
      createPortalLogin,
      portalEmail,
      portalPassword,
      portalAvatarUrl,
      hasPortalLogin: Boolean(editing?.hasPortalLogin),
    };

    const validated = validateWithSchema(directConsumerFormSchema, rawPayload);
    if (!validated.ok) {
      setFieldErrors(validated.fieldErrors);
      setFormBanner(validated.firstError);
      return;
    }

    setFieldErrors({});
    setFormBanner(null);
    await onSubmit(
      {
        ...(editing ? { id: editing.id } : {}),
        ...validated.data,
        ...(editing ? { hasChequeBounceLock: hasBounceLock } : {}),
      },
      Boolean(editing)
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close consumer drawer"
        onClick={() => { if (!busy) onClose(); }}
        className="absolute inset-0 cursor-default bg-foreground/35"
      />
      <div className="relative z-10 h-full w-full max-w-xl overflow-y-auto border-s border-border bg-card p-5 text-card-foreground">
        <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="text-base font-bold text-foreground">
              {editing ? `Edit Consumer — ${editing.customerCode}` : "Add Direct Consumer"}
            </h3>
            <p className="text-xs text-muted-foreground">
              B2C consumer profile with MRP / VIP pricing, credit control, media &amp; portal login.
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

        <form noValidate onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4 text-xs">
          {formBanner && (
            <div className="rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
              {formBanner}
            </div>
          )}

          <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              1. Consumer Identity &amp; Tax
            </div>
            <div>
              <label htmlFor="con-name" className="mb-1 block font-semibold text-muted-foreground">Full Name *</label>
              <input id="con-name" value={fullName} onChange={(e) => { setFullName(e.target.value); clearErr("fullName"); }} placeholder="e.g. Ayesha Siddiqui" className={`w-full rounded border bg-background px-2.5 py-1.5 ${fieldErrors.fullName ? "border-destructive" : "border-input"}`} />
              {fieldErrors.fullName && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.fullName}</p>}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="con-phone" className="mb-1 block font-semibold text-muted-foreground">Mobile Phone *</label>
                <input id="con-phone" value={phone} onChange={(e) => { setPhone(e.target.value); clearErr("phone"); }} placeholder="+923211234567" className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${fieldErrors.phone ? "border-destructive" : "border-input"}`} />
                {fieldErrors.phone && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.phone}</p>}
              </div>
              <div>
                <label htmlFor="con-wa" className="mb-1 block font-semibold text-muted-foreground">WhatsApp Phone</label>
                <input id="con-wa" value={whatsappPhone} onChange={(e) => { setWhatsappPhone(e.target.value); clearErr("whatsappPhone"); }} placeholder="Optional" className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${fieldErrors.whatsappPhone ? "border-destructive" : "border-input"}`} />
                {fieldErrors.whatsappPhone && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.whatsappPhone}</p>}
              </div>
              <div>
                <label htmlFor="con-code" className="mb-1 block font-semibold text-muted-foreground">Consumer Code (System Random · Locked)</label>
                <input id="con-code" disabled readOnly value={editing ? editing.customerCode : ""} placeholder="Auto-generated random ID" className="w-full cursor-not-allowed rounded border border-input bg-muted px-2.5 py-1.5 font-mono opacity-75" />
              </div>
              <div>
                <label htmlFor="con-tier" className="mb-1 block font-semibold text-muted-foreground">Consumer Tier</label>
                <select id="con-tier" value={buyerTier} onChange={(e) => setBuyerTier(e.target.value as B2cBuyerTier)} className="w-full rounded border border-input bg-background px-2.5 py-1.5">
                  {B2C_TIER_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="con-pts" className="mb-1 block font-semibold text-muted-foreground">Loyalty Points</label>
                <input id="con-pts" type="number" min={0} value={loyaltyPoints} onChange={(e) => { setLoyaltyPoints(e.target.value); clearErr("loyaltyPointsBalance"); }} className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${fieldErrors.loyaltyPointsBalance ? "border-destructive" : "border-input"}`} />
                {fieldErrors.loyaltyPointsBalance && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.loyaltyPointsBalance}</p>}
              </div>
              <div>
                <label htmlFor="con-ntn" className="mb-1 block font-semibold text-muted-foreground">CNIC / NTN (Optional)</label>
                <input id="con-ntn" value={taxRegistrationNo} onChange={(e) => { setTaxRegistrationNo(e.target.value); clearErr("taxRegistrationNo"); }} placeholder="35202-1234567-1" className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${fieldErrors.taxRegistrationNo ? "border-destructive" : "border-input"}`} />
                {fieldErrors.taxRegistrationNo && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.taxRegistrationNo}</p>}
              </div>
            </div>
            <div>
              <label htmlFor="con-addr" className="mb-1 block font-semibold text-muted-foreground">Delivery Address</label>
              <input id="con-addr" value={address} onChange={(e) => { setAddress(e.target.value); clearErr("address"); }} placeholder="House 14, Block B, Model Town" className={`w-full rounded border bg-background px-2.5 py-1.5 ${fieldErrors.address ? "border-destructive" : "border-input"}`} />
              {fieldErrors.address && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.address}</p>}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <input id="con-filer" type="checkbox" checked={isTaxFiler} onChange={(e) => setIsTaxFiler(e.target.checked)} />
              <label htmlFor="con-filer" className="font-semibold text-foreground">Registered Tax Filer</label>
            </div>
          </div>

          <TradeCreditAndPortalFields
            idPrefix="con"
            sectionTitle="2. Credit & Risk Policy"
            isEdit={Boolean(editing)}
            creditLimitAmount={creditLimitAmount}
            setCreditLimitAmount={(v) => { setCreditLimitAmount(v); clearErr("creditLimitAmount"); }}
            agingDays={agingDays}
            setAgingDays={(v) => { setAgingDays(v); clearErr("creditAgingLimitDays"); }}
            maxOpenBills={maxOpenBills}
            setMaxOpenBills={(v) => { setMaxOpenBills(v); clearErr("maxOpenUnpaidBills"); }}
            returnCapPct={returnCapPct}
            setReturnCapPct={(v) => { setReturnCapPct(v); clearErr("maxAnnualDamageReturnPct"); }}
            allowCreditBilling={allowCreditBilling}
            setAllowCreditBilling={(v) => { setAllowCreditBilling(v); clearErr("creditLimitAmount"); }}
            allowChequePayment={allowChequePayment}
            setAllowChequePayment={setAllowChequePayment}
            isVerifiedActive={isVerifiedActive}
            setIsVerifiedActive={setIsVerifiedActive}
            hasBounceLock={hasBounceLock}
            setHasBounceLock={setHasBounceLock}
            errors={fieldErrors}
          />

          <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              3. Consumer Photo &amp; Verification Doc
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ImageUploadField id="con-photo" label="Consumer Profile Photo" category="CUSTOMER_PHOTO" value={photoUrl} onChange={setPhotoUrl} captureEnvironment disabled={busy} helperText="Public bucket (WebP)" />
              <ImageUploadField id="con-doc" label="CNIC / ID Document" category="CUSTOMER_DOC" value={documentPhotoUrl} onChange={setDocumentPhotoUrl} captureEnvironment disabled={busy} helperText="Private signed access only" />
            </div>
          </div>

          <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input id="con-portal" type="checkbox" checked={createPortalLogin} onChange={(e) => { setCreatePortalLogin(e.target.checked); clearErr("portalPassword"); }} />
                <label htmlFor="con-portal" className="font-semibold text-foreground">
                  {editing?.hasPortalLogin ? "Manage Storefront Account & Password Reset" : "Provision B2C Storefront Login"}
                </label>
              </div>
              {editing?.hasPortalLogin && (
                <span className="rounded border border-info/30 bg-info/10 px-1.5 py-0.5 text-[10px] font-semibold text-info">PORTAL ACTIVE</span>
              )}
            </div>
            {createPortalLogin && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="con-p-email" className="mb-1 block font-semibold text-muted-foreground">Portal Email (Optional)</label>
                    <input id="con-p-email" type="email" value={portalEmail} onChange={(e) => { setPortalEmail(e.target.value); clearErr("portalEmail"); }} placeholder="ayesha@mail.com" className={`w-full rounded border bg-background px-2.5 py-1.5 ${fieldErrors.portalEmail ? "border-destructive" : "border-input"}`} />
                    {fieldErrors.portalEmail && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.portalEmail}</p>}
                  </div>
                  <div>
                    <label htmlFor="con-pw" className="mb-1 block font-semibold text-muted-foreground">
                      {editing?.hasPortalLogin ? "Reset Password (Optional)" : "Password * (min 6 chars)"}
                    </label>
                    <input id="con-pw" type="password" value={portalPassword} onChange={(e) => { setPortalPassword(e.target.value); clearErr("portalPassword"); }} placeholder={editing?.hasPortalLogin ? "Leave blank to keep existing" : "Enter initial password"} className={`w-full rounded border bg-background px-2.5 py-1.5 ${fieldErrors.portalPassword ? "border-destructive" : "border-input"}`} />
                    {fieldErrors.portalPassword && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.portalPassword}</p>}
                  </div>
                </div>
                <ImageUploadField id="con-p-avatar" label="Storefront Avatar" category="AVATAR" value={portalAvatarUrl} onChange={setPortalAvatarUrl} disabled={busy} helperText="512px WebP avatar" />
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
