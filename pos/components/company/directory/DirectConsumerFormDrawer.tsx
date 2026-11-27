"use client";

import { useState, type ReactElement } from "react";
import { directConsumerFormSchema, validateWithSchema } from "@/lib/company/directory/directory-zod";
import type { B2cBuyerTier, DirectConsumerDto } from "@/lib/company/directory/types";
import { uploadDeferredMediaFile } from "@/lib/storage/upload-client";
import { ConsumerIdentityFields } from "./ConsumerIdentityFields";
import { TradeCreditAndPortalFields } from "./TradeCreditAndPortalFields";
import { TradeMediaAndPortalSection } from "./TradeMediaAndPortalSection";

interface DirectConsumerFormDrawerProps {
  open: boolean;
  editing: DirectConsumerDto | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, isEdit: boolean) => Promise<void>;
}

interface ConsumerDraftState {
  fullName: string;
  phone: string;
  whatsappPhone: string;
  buyerTier: B2cBuyerTier;
  address: string;
  taxRegistrationNo: string;
  isTaxFiler: boolean;
  loyaltyPoints: string;
  allowCreditBilling: boolean;
  allowChequePayment: boolean;
  creditLimitAmount: string;
  agingDays: string;
  maxOpenBills: string;
  returnCapPct: string;
  hasBounceLock: boolean;
  isVerifiedActive: boolean;
  photoUrl: string | null;
  documentPhotoUrl: string | null;
  createPortalLogin: boolean;
  portalEmail: string;
  portalPassword: string;
  portalAvatarUrl: string | null;
}

function buildInitialDraft(editing: DirectConsumerDto | null): ConsumerDraftState {
  return {
    fullName: editing?.fullName ?? "",
    phone: editing?.phone ?? "",
    whatsappPhone: editing?.whatsappPhone ?? "",
    buyerTier: editing?.buyerTier ?? "END_USER_MRP",
    address: editing?.address ?? "",
    taxRegistrationNo: editing?.taxRegistrationNo ?? "",
    isTaxFiler: editing?.isTaxFiler ?? false,
    loyaltyPoints: String(editing?.loyaltyPointsBalance ?? 0),
    allowCreditBilling: editing?.allowCreditBilling ?? false,
    allowChequePayment: editing?.allowChequePayment ?? false,
    creditLimitAmount: editing?.creditLimitAmount ?? "0.00",
    agingDays: String(editing?.creditAgingLimitDays ?? 15),
    maxOpenBills: String(editing?.maxOpenUnpaidBills ?? 3),
    returnCapPct: editing?.maxAnnualDamageReturnPct ?? "1.50",
    hasBounceLock: editing?.hasChequeBounceLock ?? false,
    isVerifiedActive: editing?.isVerifiedActive ?? false,
    photoUrl: editing?.photoUrl ?? null,
    documentPhotoUrl: editing?.documentPhotoUrl ?? null,
    createPortalLogin: Boolean(editing?.hasPortalLogin),
    portalEmail: editing?.portalEmail ?? "",
    portalPassword: "",
    portalAvatarUrl: editing?.portalAvatarUrl ?? null,
  };
}

function ConsumerDrawerHeader({ editing, onClose }: { editing: DirectConsumerDto | null; onClose: () => void }): ReactElement {
  return (
    <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
      <div>
        <h3 className="text-base font-bold text-foreground">
          {editing ? `Edit Consumer — ${editing.customerCode}` : "Add Direct Consumer"}
        </h3>
        <p className="text-xs text-muted-foreground">
          B2C consumer profile with MRP / VIP pricing, credit control, media &amp; portal login.
        </p>
      </div>
      <button type="button" onClick={onClose} className="rounded border border-border bg-card-subtle px-2.5 py-1 text-xs font-semibold hover:bg-muted">Close</button>
    </div>
  );
}

export function DirectConsumerFormDrawer({
  open,
  editing,
  busy,
  onClose,
  onSubmit,
}: DirectConsumerFormDrawerProps): ReactElement | null {
  const [draft, setDraft] = useState<ConsumerDraftState>(() => buildInitialDraft(editing));
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [pendingDocumentPhoto, setPendingDocumentPhoto] = useState<File | null>(null);
  const [pendingPortalAvatar, setPendingPortalAvatar] = useState<File | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formBanner, setFormBanner] = useState<string | null>(null);

  if (!open) return null;
  const locked = busy || uploadingMedia;

  function setField<K extends keyof ConsumerDraftState>(key: K, value: ConsumerDraftState[K], errKey?: string): void {
    setDraft((prev) => ({ ...prev, [key]: value }));
    const targetErr = errKey ?? String(key);
    if (fieldErrors[targetErr]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[targetErr];
        return next;
      });
    }
  }

  async function handleFormSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const validated = validateWithSchema(directConsumerFormSchema, {
      ...draft,
      loyaltyPointsBalance: draft.loyaltyPoints,
      creditAgingLimitDays: draft.agingDays,
      maxOpenUnpaidBills: draft.maxOpenBills,
      maxAnnualDamageReturnPct: draft.returnCapPct,
      hasChequeBounceLock: draft.hasBounceLock,
      hasPortalLogin: Boolean(editing?.hasPortalLogin),
    });
    if (!validated.ok) {
      setFieldErrors(validated.fieldErrors);
      setFormBanner(validated.firstError);
      return;
    }

    setFieldErrors({});
    setFormBanner(null);

    let uploadedPhotoUrl = validated.data.photoUrl;
    let uploadedDocUrl = validated.data.documentPhotoUrl;
    let uploadedAvatarUrl = validated.data.portalAvatarUrl;

    if (pendingPhoto || pendingDocumentPhoto || (draft.createPortalLogin && pendingPortalAvatar)) {
      setUploadingMedia(true);
      try {
        const [nextPhoto, nextDoc, nextAvatar] = await Promise.all([
          pendingPhoto ? uploadDeferredMediaFile(pendingPhoto, "CUSTOMER_PHOTO") : Promise.resolve(uploadedPhotoUrl),
          pendingDocumentPhoto ? uploadDeferredMediaFile(pendingDocumentPhoto, "CUSTOMER_DOC") : Promise.resolve(uploadedDocUrl),
          draft.createPortalLogin && pendingPortalAvatar
            ? uploadDeferredMediaFile(pendingPortalAvatar, "AVATAR")
            : Promise.resolve(uploadedAvatarUrl),
        ]);
        uploadedPhotoUrl = nextPhoto;
        uploadedDocUrl = nextDoc;
        uploadedAvatarUrl = nextAvatar;
        setDraft((prev) => ({
          ...prev,
          photoUrl: nextPhoto,
          documentPhotoUrl: nextDoc,
          portalAvatarUrl: nextAvatar,
        }));
        setPendingPhoto(null);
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
        photoUrl: uploadedPhotoUrl,
        documentPhotoUrl: uploadedDocUrl,
        portalAvatarUrl: uploadedAvatarUrl,
        ...(editing ? { hasChequeBounceLock: draft.hasBounceLock } : {}),
      },
      Boolean(editing)
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Close consumer drawer" onClick={() => { if (!locked) onClose(); }} className="absolute inset-0 cursor-default bg-foreground/35" />
      <div className="relative z-10 h-full w-full max-w-xl overflow-y-auto border-s border-border bg-card p-5 text-card-foreground">
        <ConsumerDrawerHeader editing={editing} onClose={onClose} />

        <form noValidate onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4 text-xs">
          {formBanner && <div className="rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">{formBanner}</div>}

          <ConsumerIdentityFields
            isEdit={Boolean(editing)}
            customerCode={editing?.customerCode ?? ""}
            fullName={draft.fullName}
            setFullName={(v) => setField("fullName", v)}
            phone={draft.phone}
            setPhone={(v) => setField("phone", v)}
            whatsappPhone={draft.whatsappPhone}
            setWhatsappPhone={(v) => setField("whatsappPhone", v)}
            buyerTier={draft.buyerTier}
            setBuyerTier={(v) => setField("buyerTier", v)}
            loyaltyPoints={draft.loyaltyPoints}
            setLoyaltyPoints={(v) => setField("loyaltyPoints", v, "loyaltyPointsBalance")}
            taxRegistrationNo={draft.taxRegistrationNo}
            setTaxRegistrationNo={(v) => setField("taxRegistrationNo", v)}
            address={draft.address}
            setAddress={(v) => setField("address", v)}
            isTaxFiler={draft.isTaxFiler}
            setIsTaxFiler={(v) => setField("isTaxFiler", v)}
            errors={fieldErrors}
          />

          <TradeCreditAndPortalFields
            idPrefix="con"
            sectionTitle="2. Credit & Risk Policy"
            isEdit={Boolean(editing)}
            creditLimitAmount={draft.creditLimitAmount}
            setCreditLimitAmount={(v) => setField("creditLimitAmount", v)}
            agingDays={draft.agingDays}
            setAgingDays={(v) => setField("agingDays", v, "creditAgingLimitDays")}
            maxOpenBills={draft.maxOpenBills}
            setMaxOpenBills={(v) => setField("maxOpenBills", v, "maxOpenUnpaidBills")}
            returnCapPct={draft.returnCapPct}
            setReturnCapPct={(v) => setField("returnCapPct", v, "maxAnnualDamageReturnPct")}
            allowCreditBilling={draft.allowCreditBilling}
            setAllowCreditBilling={(v) => setField("allowCreditBilling", v, "creditLimitAmount")}
            allowChequePayment={draft.allowChequePayment}
            setAllowChequePayment={(v) => setField("allowChequePayment", v)}
            isVerifiedActive={draft.isVerifiedActive}
            setIsVerifiedActive={(v) => setField("isVerifiedActive", v)}
            hasBounceLock={draft.hasBounceLock}
            setHasBounceLock={(v) => setField("hasBounceLock", v)}
            errors={fieldErrors}
          />

          <TradeMediaAndPortalSection
            idPrefix="con"
            mediaSectionTitle="3. Consumer Photo & Verification Doc"
            photoLabel="Consumer Profile Photo"
            portalNewLabel="Provision B2C Storefront Login"
            portalEditLabel="Manage Storefront Account & Password Reset"
            portalEmailPlaceholder="ayesha@mail.com"
            hasPortalLogin={Boolean(editing?.hasPortalLogin)}
            shopPhotoUrl={draft.photoUrl}
            setShopPhotoUrl={(v) => setField("photoUrl", v)}
            pendingShopPhoto={pendingPhoto}
            onSelectShopPhoto={setPendingPhoto}
            documentPhotoUrl={draft.documentPhotoUrl}
            setDocumentPhotoUrl={(v) => setField("documentPhotoUrl", v)}
            pendingDocumentPhoto={pendingDocumentPhoto}
            onSelectDocumentPhoto={setPendingDocumentPhoto}
            createPortalLogin={draft.createPortalLogin}
            setCreatePortalLogin={(v) => setField("createPortalLogin", v, "portalPassword")}
            portalEmail={draft.portalEmail}
            setPortalEmail={(v) => setField("portalEmail", v)}
            portalPassword={draft.portalPassword}
            setPortalPassword={(v) => setField("portalPassword", v)}
            portalAvatarUrl={draft.portalAvatarUrl}
            setPortalAvatarUrl={(v) => setField("portalAvatarUrl", v)}
            pendingPortalAvatar={pendingPortalAvatar}
            onSelectPortalAvatar={setPendingPortalAvatar}
            disabled={locked}
            errors={fieldErrors}
          />

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button type="button" disabled={locked} onClick={onClose} className="rounded border border-border bg-muted px-3 py-1.5 font-semibold disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={locked} className="rounded bg-primary px-4 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
              {uploadingMedia ? "Uploading Images..." : busy ? "Saving..." : editing ? "Save Consumer" : "Create Consumer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
