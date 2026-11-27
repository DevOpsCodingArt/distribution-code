"use client";

import type { ReactElement } from "react";
import { ImageUploadField } from "@/components/ui/ImageUploadField";

interface TradeMediaAndPortalSectionProps {
  idPrefix?: string;
  mediaSectionTitle?: string;
  photoLabel?: string;
  portalNewLabel?: string;
  portalEditLabel?: string;
  portalEmailPlaceholder?: string;
  hasPortalLogin: boolean;
  shopPhotoUrl: string | null;
  setShopPhotoUrl: (v: string | null) => void;
  pendingShopPhoto?: File | null;
  onSelectShopPhoto?: (f: File | null) => void;
  documentPhotoUrl: string | null;
  setDocumentPhotoUrl: (v: string | null) => void;
  pendingDocumentPhoto?: File | null;
  onSelectDocumentPhoto?: (f: File | null) => void;
  createPortalLogin: boolean;
  setCreatePortalLogin: (v: boolean) => void;
  portalEmail: string;
  setPortalEmail: (v: string) => void;
  portalPassword: string;
  setPortalPassword: (v: string) => void;
  portalAvatarUrl: string | null;
  setPortalAvatarUrl: (v: string | null) => void;
  pendingPortalAvatar?: File | null;
  onSelectPortalAvatar?: (f: File | null) => void;
  disabled?: boolean;
  errors?: Record<string, string>;
}

function PortalCredentialsBlock({
  px,
  hasPortalLogin,
  portalEmailPlaceholder,
  portalEmail,
  setPortalEmail,
  portalPassword,
  setPortalPassword,
  portalAvatarUrl,
  setPortalAvatarUrl,
  pendingPortalAvatar,
  onSelectPortalAvatar,
  disabled,
  errors,
}: {
  px: string;
  hasPortalLogin: boolean;
  portalEmailPlaceholder: string;
  portalEmail: string;
  setPortalEmail: (v: string) => void;
  portalPassword: string;
  setPortalPassword: (v: string) => void;
  portalAvatarUrl: string | null;
  setPortalAvatarUrl: (v: string | null) => void;
  pendingPortalAvatar?: File | null;
  onSelectPortalAvatar?: (f: File | null) => void;
  disabled?: boolean;
  errors: Record<string, string>;
}): ReactElement {
  const pwLabel = hasPortalLogin ? "Reset Password (Optional)" : "Initial Password * (min 6 chars)";
  const pwPlaceholder = hasPortalLogin ? "Leave blank to keep existing" : "Enter initial password";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${px}-p-email`} className="mb-1 block font-semibold text-muted-foreground">Portal Email (Optional)</label>
          <input id={`${px}-p-email`} type="email" value={portalEmail} onChange={(e) => setPortalEmail(e.target.value)} placeholder={portalEmailPlaceholder} className={`w-full rounded border bg-background px-2.5 py-1.5 ${errors.portalEmail ? "border-destructive" : "border-input"}`} />
          {errors.portalEmail && <p className="mt-1 text-[11px] text-destructive">{errors.portalEmail}</p>}
        </div>
        <div>
          <label htmlFor={`${px}-pw`} className="mb-1 block font-semibold text-muted-foreground">{pwLabel}</label>
          <input id={`${px}-pw`} type="password" value={portalPassword} onChange={(e) => setPortalPassword(e.target.value)} placeholder={pwPlaceholder} className={`w-full rounded border bg-background px-2.5 py-1.5 ${errors.portalPassword ? "border-destructive" : "border-input"}`} />
          {errors.portalPassword && <p className="mt-1 text-[11px] text-destructive">{errors.portalPassword}</p>}
        </div>
      </div>
      <ImageUploadField id={`${px}-portal-avatar`} label="Portal User Avatar" category="AVATAR" value={portalAvatarUrl} onChange={setPortalAvatarUrl} pendingFile={pendingPortalAvatar} onFileSelect={onSelectPortalAvatar} disabled={disabled} helperText="Uploads on submit (512px WebP)" />
    </div>
  );
}

export function TradeMediaAndPortalSection(p: TradeMediaAndPortalSectionProps): ReactElement {
  const px = p.idPrefix ?? "trd";
  const err = p.errors ?? {};
  const toggleLabel = p.hasPortalLogin
    ? (p.portalEditLabel ?? "Manage B2B Portal Account & Password Reset")
    : (p.portalNewLabel ?? "Provision B2B Self-Service Portal Login");

  return (
    <>
      <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
        <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          {p.mediaSectionTitle ?? "4. Shop Media & Private KYC Documents"}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ImageUploadField id={`${px}-shop-photo`} label={p.photoLabel ?? "Shopfront / Store Photo"} category="CUSTOMER_PHOTO" value={p.shopPhotoUrl} onChange={p.setShopPhotoUrl} pendingFile={p.pendingShopPhoto} onFileSelect={p.onSelectShopPhoto} captureEnvironment disabled={p.disabled} helperText="Uploads on submit (WebP, max 1024px)" />
          <ImageUploadField id={`${px}-doc-photo`} label="CNIC / NTN KYC Document" category="CUSTOMER_DOC" value={p.documentPhotoUrl} onChange={p.setDocumentPhotoUrl} pendingFile={p.pendingDocumentPhoto} onFileSelect={p.onSelectDocumentPhoto} captureEnvironment disabled={p.disabled} helperText="Private KYC · Uploads on submit" />
        </div>
      </div>

      <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input id={`${px}-portal`} type="checkbox" checked={p.createPortalLogin} onChange={(e) => p.setCreatePortalLogin(e.target.checked)} />
            <label htmlFor={`${px}-portal`} className="font-semibold text-foreground">{toggleLabel}</label>
          </div>
          {p.hasPortalLogin && (
            <span className="rounded border border-info/30 bg-info/10 px-1.5 py-0.5 text-[10px] font-semibold text-info">
              PORTAL ACTIVE
            </span>
          )}
        </div>

        {p.createPortalLogin && (
          <PortalCredentialsBlock
            px={px}
            hasPortalLogin={p.hasPortalLogin}
            portalEmailPlaceholder={p.portalEmailPlaceholder ?? "buyer@shop.pk"}
            portalEmail={p.portalEmail}
            setPortalEmail={p.setPortalEmail}
            portalPassword={p.portalPassword}
            setPortalPassword={p.setPortalPassword}
            portalAvatarUrl={p.portalAvatarUrl}
            setPortalAvatarUrl={p.setPortalAvatarUrl}
            pendingPortalAvatar={p.pendingPortalAvatar}
            onSelectPortalAvatar={p.onSelectPortalAvatar}
            disabled={p.disabled}
            errors={err}
          />
        )}
      </div>
    </>
  );
}
