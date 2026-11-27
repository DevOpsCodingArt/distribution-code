"use client";

import { useState, type ReactElement } from "react";
import { tradeAccountFormSchema, validateWithSchema } from "@/lib/company/directory/directory-zod";
import type {
  B2bBuyerTier,
  CustomerChannelType,
  RouteBeatDto,
  TradeAccountDto,
} from "@/lib/company/directory/types";
import { uploadDeferredMediaFile } from "@/lib/storage/upload-client";
import { B2B_TIER_OPTIONS, CHANNEL_OPTIONS } from "./directory-client";
import { TradeCreditAndPortalFields } from "./TradeCreditAndPortalFields";
import { TradeIdentityFields } from "./TradeIdentityFields";
import { TradeMediaAndPortalSection } from "./TradeMediaAndPortalSection";

interface TradeAccountFormDrawerProps {
  open: boolean;
  editing: TradeAccountDto | null;
  beats: RouteBeatDto[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, isEdit: boolean) => Promise<void>;
}

export function TradeAccountFormDrawer({
  open,
  editing,
  beats,
  busy,
  onClose,
  onSubmit,
}: TradeAccountFormDrawerProps): ReactElement | null {
  const [shopOrBuyerName, setShopOrBuyerName] = useState(() => editing?.shopOrBuyerName ?? "");
  const [ownerContactName, setOwnerContactName] = useState(() => editing?.ownerContactName ?? "");
  const [phone, setPhone] = useState(() => editing?.phone ?? "");
  const [whatsappPhone, setWhatsappPhone] = useState(() => editing?.whatsappPhone ?? "");
  const [buyerTier, setBuyerTier] = useState<B2bBuyerTier>(() => editing?.buyerTier ?? "BUSINESS_RETAILER");
  const [channelType, setChannelType] = useState<CustomerChannelType>(
    () => editing?.channelType ?? "GENERAL_TRADE_KIRANA"
  );
  const [taxRegistrationNo, setTaxRegistrationNo] = useState(() => editing?.taxRegistrationNo ?? "");
  const [isTaxFiler, setIsTaxFiler] = useState(() => editing?.isTaxFiler ?? false);
  const [address, setAddress] = useState(() => editing?.address ?? "");
  const [beatId, setBeatId] = useState(() => editing?.assignedRouteBeatId ?? "");
  const [visitSeq, setVisitSeq] = useState(() => String(editing?.visitSequenceOrder ?? 1));
  const [allowCreditBilling, setAllowCreditBilling] = useState(() => editing?.allowCreditBilling ?? false);
  const [allowChequePayment, setAllowChequePayment] = useState(() => editing?.allowChequePayment ?? false);
  const [creditLimitAmount, setCreditLimitAmount] = useState(() => editing?.creditLimitAmount ?? "50000.00");
  const [agingDays, setAgingDays] = useState(() => String(editing?.creditAgingLimitDays ?? 15));
  const [maxOpenBills, setMaxOpenBills] = useState(() => String(editing?.maxOpenUnpaidBills ?? 3));
  const [returnCapPct, setReturnCapPct] = useState(() => editing?.maxAnnualDamageReturnPct ?? "1.50");
  const [hasBounceLock, setHasBounceLock] = useState(() => editing?.hasChequeBounceLock ?? false);
  const [isVerifiedActive, setIsVerifiedActive] = useState(() => editing?.isVerifiedActive ?? false);
  const [shopPhotoUrl, setShopPhotoUrl] = useState<string | null>(() => editing?.shopPhotoUrl ?? null);
  const [documentPhotoUrl, setDocumentPhotoUrl] = useState<string | null>(() => editing?.documentPhotoUrl ?? null);
  const [createPortalLogin, setCreatePortalLogin] = useState(() => Boolean(editing?.hasPortalLogin));
  const [portalEmail, setPortalEmail] = useState(() => editing?.portalEmail ?? "");
  const [portalPassword, setPortalPassword] = useState("");
  const [portalAvatarUrl, setPortalAvatarUrl] = useState<string | null>(() => editing?.portalAvatarUrl ?? null);
  const [pendingShopPhoto, setPendingShopPhoto] = useState<File | null>(null);
  const [pendingDocumentPhoto, setPendingDocumentPhoto] = useState<File | null>(null);
  const [pendingPortalAvatar, setPendingPortalAvatar] = useState<File | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formBanner, setFormBanner] = useState<string | null>(null);

  if (!open) return null;
  const locked = busy || uploadingMedia;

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
      shopOrBuyerName,
      ownerContactName,
      phone,
      whatsappPhone,
      buyerTier,
      channelType,
      taxRegistrationNo,
      isTaxFiler,
      address,
      assignedRouteBeatId: beatId || null,
      visitSequenceOrder: visitSeq,
      allowCreditBilling,
      allowChequePayment,
      creditLimitAmount,
      creditAgingLimitDays: agingDays,
      maxOpenUnpaidBills: maxOpenBills,
      maxAnnualDamageReturnPct: returnCapPct,
      hasChequeBounceLock: hasBounceLock,
      isVerifiedActive,
      shopPhotoUrl,
      documentPhotoUrl,
      createPortalLogin,
      portalEmail,
      portalPassword,
      portalAvatarUrl,
      hasPortalLogin: Boolean(editing?.hasPortalLogin),
    };

    const validated = validateWithSchema(tradeAccountFormSchema, rawPayload);
    if (!validated.ok) {
      setFieldErrors(validated.fieldErrors);
      setFormBanner(validated.firstError);
      return;
    }

    setFieldErrors({});
    setFormBanner(null);

    let uploadedShopUrl = validated.data.shopPhotoUrl;
    let uploadedDocUrl = validated.data.documentPhotoUrl;
    let uploadedAvatarUrl = validated.data.portalAvatarUrl;

    if (pendingShopPhoto || pendingDocumentPhoto || (createPortalLogin && pendingPortalAvatar)) {
      setUploadingMedia(true);
      try {
        const [nextShop, nextDoc, nextAvatar] = await Promise.all([
          pendingShopPhoto ? uploadDeferredMediaFile(pendingShopPhoto, "CUSTOMER_PHOTO") : Promise.resolve(uploadedShopUrl),
          pendingDocumentPhoto ? uploadDeferredMediaFile(pendingDocumentPhoto, "CUSTOMER_DOC") : Promise.resolve(uploadedDocUrl),
          createPortalLogin && pendingPortalAvatar
            ? uploadDeferredMediaFile(pendingPortalAvatar, "AVATAR")
            : Promise.resolve(uploadedAvatarUrl),
        ]);
        uploadedShopUrl = nextShop;
        uploadedDocUrl = nextDoc;
        uploadedAvatarUrl = nextAvatar;
        setShopPhotoUrl(nextShop);
        setDocumentPhotoUrl(nextDoc);
        setPortalAvatarUrl(nextAvatar);
        setPendingShopPhoto(null);
        setPendingDocumentPhoto(null);
        setPendingPortalAvatar(null);
      } catch (err: unknown) {
        setFormBanner(err instanceof Error ? err.message : "Image upload failed. Please try again.");
        setUploadingMedia(false);
        return;
      }
      setUploadingMedia(false);
    }

    await onSubmit(
      {
        ...(editing ? { id: editing.id } : {}),
        ...validated.data,
        shopPhotoUrl: uploadedShopUrl,
        documentPhotoUrl: uploadedDocUrl,
        portalAvatarUrl: uploadedAvatarUrl,
        ...(editing ? { hasChequeBounceLock: hasBounceLock } : {}),
      },
      Boolean(editing)
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close trade account drawer"
        onClick={() => { if (!locked) onClose(); }}
        className="absolute inset-0 cursor-default bg-foreground/35"
      />
      <div className="relative z-10 h-full w-full max-w-xl overflow-y-auto border-s border-border bg-card p-5 text-card-foreground">
        <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="text-base font-bold text-foreground">
              {editing ? `Edit Trade Account — ${editing.customerCode}` : "Add Trade Account"}
            </h3>
            <p className="text-xs text-muted-foreground">
              Register wholesale, retail, or institutional B2B buyer with credit rules, media &amp; portal access.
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

          <TradeIdentityFields
            isEdit={Boolean(editing)}
            shopOrBuyerName={shopOrBuyerName}
            setShopOrBuyerName={(v) => { setShopOrBuyerName(v); clearErr("shopOrBuyerName"); }}
            ownerContactName={ownerContactName}
            setOwnerContactName={(v) => { setOwnerContactName(v); clearErr("ownerContactName"); }}
            customerCode={editing?.customerCode ?? ""}
            phone={phone}
            setPhone={(v) => { setPhone(v); clearErr("phone"); }}
            whatsappPhone={whatsappPhone}
            setWhatsappPhone={(v) => { setWhatsappPhone(v); clearErr("whatsappPhone"); }}
            address={address}
            setAddress={(v) => { setAddress(v); clearErr("address"); }}
            errors={fieldErrors}
          />

          <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              2. Tier, Channel &amp; Territory
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="trd-tier" className="mb-1 block font-semibold text-muted-foreground">Buyer Tier</label>
                <select id="trd-tier" value={buyerTier} onChange={(e) => setBuyerTier(e.target.value as B2bBuyerTier)} className="w-full rounded border border-input bg-background px-2.5 py-1.5">
                  {B2B_TIER_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="trd-channel" className="mb-1 block font-semibold text-muted-foreground">Channel Type</label>
                <select id="trd-channel" value={channelType} onChange={(e) => setChannelType(e.target.value as CustomerChannelType)} className="w-full rounded border border-input bg-background px-2.5 py-1.5">
                  {CHANNEL_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="trd-beat" className="mb-1 block font-semibold text-muted-foreground">Assigned Route Beat</label>
                <select id="trd-beat" value={beatId} onChange={(e) => setBeatId(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5">
                  <option value="">Unassigned</option>
                  {beats.map((b) => (
                    <option key={b.id} value={b.id}>{b.beatCode} — {b.beatName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="trd-seq" className="mb-1 block font-semibold text-muted-foreground">Visit Sequence Order</label>
                <input id="trd-seq" type="number" min={1} value={visitSeq} onChange={(e) => { setVisitSeq(e.target.value); clearErr("visitSequenceOrder"); }} className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${fieldErrors.visitSequenceOrder ? "border-destructive" : "border-input"}`} />
                {fieldErrors.visitSequenceOrder && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.visitSequenceOrder}</p>}
              </div>
              <div>
                <label htmlFor="trd-ntn" className="mb-1 block font-semibold text-muted-foreground">CNIC / NTN (Optional)</label>
                <input id="trd-ntn" value={taxRegistrationNo} onChange={(e) => { setTaxRegistrationNo(e.target.value); clearErr("taxRegistrationNo"); }} placeholder="1234567-8" className={`w-full rounded border bg-background px-2.5 py-1.5 font-mono ${fieldErrors.taxRegistrationNo ? "border-destructive" : "border-input"}`} />
                {fieldErrors.taxRegistrationNo && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.taxRegistrationNo}</p>}
              </div>
              <div className="flex items-center gap-2 pt-5">
                <input id="trd-filer" type="checkbox" checked={isTaxFiler} onChange={(e) => setIsTaxFiler(e.target.checked)} />
                <label htmlFor="trd-filer" className="font-semibold text-foreground">Registered Tax Filer</label>
              </div>
            </div>
          </div>

          <TradeCreditAndPortalFields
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

          <TradeMediaAndPortalSection
            hasPortalLogin={Boolean(editing?.hasPortalLogin)}
            shopPhotoUrl={shopPhotoUrl}
            setShopPhotoUrl={setShopPhotoUrl}
            pendingShopPhoto={pendingShopPhoto}
            onSelectShopPhoto={setPendingShopPhoto}
            documentPhotoUrl={documentPhotoUrl}
            setDocumentPhotoUrl={setDocumentPhotoUrl}
            pendingDocumentPhoto={pendingDocumentPhoto}
            onSelectDocumentPhoto={setPendingDocumentPhoto}
            createPortalLogin={createPortalLogin}
            setCreatePortalLogin={(v) => { setCreatePortalLogin(v); clearErr("portalPassword"); }}
            portalEmail={portalEmail}
            setPortalEmail={(v) => { setPortalEmail(v); clearErr("portalEmail"); }}
            portalPassword={portalPassword}
            setPortalPassword={(v) => { setPortalPassword(v); clearErr("portalPassword"); }}
            portalAvatarUrl={portalAvatarUrl}
            setPortalAvatarUrl={setPortalAvatarUrl}
            pendingPortalAvatar={pendingPortalAvatar}
            onSelectPortalAvatar={setPendingPortalAvatar}
            disabled={locked}
            errors={fieldErrors}
          />

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button type="button" disabled={locked} onClick={onClose} className="rounded border border-border bg-muted px-3 py-1.5 font-semibold disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={locked} className="rounded bg-primary px-4 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
              {uploadingMedia ? "Uploading Images..." : busy ? "Saving..." : editing ? "Save Trade Account" : "Create Trade Account"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
