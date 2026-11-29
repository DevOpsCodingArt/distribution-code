"use client";

import { useState, type ReactElement } from "react";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";
import type {
  CreatedTenantCredentialsDto,
  SubscriptionPlanTier,
} from "@/lib/admin/admin-types";

export function CreateTenantDrawer({
  open,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<CreatedTenantCredentialsDto | null>;
}): ReactElement | null {
  const [tradeName, setTradeName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [slug, setSlug] = useState("");
  const [city, setCity] = useState("Lahore");
  const [subscriptionPlan, setSubscriptionPlan] = useState<SubscriptionPlanTier>("FREE_STARTER");
  const [businessType, setBusinessType] = useState("HYBRID");
  const [industryPreset, setIndustryPreset] = useState("FMCG_PHARMA");
  const [ownerFullName, setOwnerFullName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [createdCreds, setCreatedCreds] = useState<CreatedTenantCredentialsDto | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setErr(null);
    try {
      const creds = await onSubmit({
        tradeName,
        legalName: legalName || tradeName,
        slug: slug || undefined,
        city,
        subscriptionPlan,
        businessType,
        industryPreset,
        ownerFullName,
        ownerEmail,
        ownerPhone,
        ownerPassword: ownerPassword || undefined,
      });
      if (creds) setCreatedCreds(creds);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Failed to create distributor tenant.");
    }
  }

  const cls = "min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-xs text-foreground";

  return (
    <ResponsiveSheet
      open={open}
      title={createdCreds ? "Distributor Tenant Ready" : "Onboard New Distributor Tenant"}
      subtitle={
        createdCreds
          ? "Copy these one-time owner login credentials before closing."
          : "Provisions tenant, brand config, Head Office, Main Godown, 17 GL accounts, RBAC groups, and CEO login."
      }
      onClose={onClose}
      closeDisabled={busy}
      mobileFullScreen
      desktopWidthClass="md:max-w-xl"
    >
      {createdCreds ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden text-xs">
          <ResponsiveSheetBody className="space-y-3">
            <div className="rounded-xl border border-success-border bg-success-subtle p-4 space-y-2">
              <p className="text-sm font-bold text-success">{createdCreds.tradeName} Provisioned</p>
              <div className="grid grid-cols-1 gap-1.5 font-mono text-foreground">
                <p>Slug: <strong>{createdCreds.slug}</strong></p>
                <p>Store QR Invite: <strong>{createdCreds.qrStoreInviteCode}</strong></p>
                <p>Owner Email: <strong>{createdCreds.ownerEmail}</strong></p>
                <p>Owner Phone: <strong>{createdCreds.ownerPhone}</strong></p>
                <p>
                  Initial Password:{" "}
                  <strong>
                    {createdCreds.isExistingGlobalUser
                      ? "(Existing global user — keeps current password)"
                      : (createdCreds.initialPassword ?? "-")}
                  </strong>
                </p>
              </div>
            </div>
          </ResponsiveSheetBody>
          <ResponsiveSheetFooter>
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 md:min-h-9 w-full sm:w-auto rounded-xl bg-primary px-5 font-semibold text-primary-foreground"
            >
              Done
            </button>
          </ResponsiveSheetFooter>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden text-xs">
          <ResponsiveSheetBody className="space-y-3">
            {err && (
              <p role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 font-semibold text-destructive">
                {err}
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="t-trade" className="mb-1 block font-semibold text-foreground">Trade / Brand Name *</label>
                <input id="t-trade" required value={tradeName} onChange={(e) => setTradeName(e.target.value)} placeholder="e.g. Crescent Distributors" className={cls} />
              </div>
              <div>
                <label htmlFor="t-slug" className="mb-1 block font-semibold text-foreground">Workspace Slug (Auto if blank)</label>
                <input id="t-slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="crescent-dist" className={`${cls} font-mono`} />
              </div>
              <div>
                <label htmlFor="t-legal" className="mb-1 block font-semibold text-foreground">Legal Entity Name</label>
                <input id="t-legal" value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="Crescent Trading (Pvt) Ltd" className={cls} />
              </div>
              <div>
                <label htmlFor="t-city" className="mb-1 block font-semibold text-foreground">Head Office City *</label>
                <input id="t-city" required value={city} onChange={(e) => setCity(e.target.value)} className={cls} />
              </div>
              <div>
                <label htmlFor="t-plan" className="mb-1 block font-semibold text-foreground">Subscription Plan</label>
                <select id="t-plan" value={subscriptionPlan} onChange={(e) => setSubscriptionPlan(e.target.value as SubscriptionPlanTier)} className={cls}>
                  <option value="FREE_STARTER">Free Starter (25 users)</option>
                  <option value="PROFESSIONAL">Professional (100 users)</option>
                  <option value="ENTERPRISE">Enterprise (1000 users)</option>
                </select>
              </div>
              <div>
                <label htmlFor="t-biz" className="mb-1 block font-semibold text-foreground">Business Model</label>
                <select id="t-biz" value={businessType} onChange={(e) => setBusinessType(e.target.value)} className={cls}>
                  <option value="HYBRID">Hybrid (Distribution + POS)</option>
                  <option value="DISTRIBUTOR">Distributor</option>
                  <option value="WHOLESALER">Wholesaler</option>
                  <option value="RETAIL_MART">Retail Mart</option>
                  <option value="COMPANY_PRINCIPAL">Company Principal</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="t-ind" className="mb-1 block font-semibold text-foreground">Industry Preset</label>
                <select id="t-ind" value={industryPreset} onChange={(e) => setIndustryPreset(e.target.value)} className={cls}>
                  <option value="FMCG_PHARMA">FMCG &amp; Pharma (FEFO + Batches)</option>
                  <option value="ELECTRONICS_IMEI">Electronics &amp; IMEI</option>
                  <option value="APPAREL_MATRIX">Apparel &amp; Footwear Matrix</option>
                  <option value="GENERAL_WHOLESALE">General Wholesale</option>
                </select>
              </div>
            </div>

            <div className="border-t border-border-subtle pt-3">
              <p className="mb-2 font-bold uppercase tracking-wide text-[11px] text-muted-foreground">Owner CEO Account</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="o-name" className="mb-1 block font-semibold text-foreground">Owner Full Name *</label>
                  <input id="o-name" required value={ownerFullName} onChange={(e) => setOwnerFullName(e.target.value)} placeholder="e.g. Tariq Aziz" className={cls} />
                </div>
                <div>
                  <label htmlFor="o-phone" className="mb-1 block font-semibold text-foreground">Owner Phone *</label>
                  <input id="o-phone" type="tel" inputMode="tel" required value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} placeholder="+92300..." className={`${cls} font-mono`} />
                </div>
                <div>
                  <label htmlFor="o-email" className="mb-1 block font-semibold text-foreground">Owner Email *</label>
                  <input id="o-email" type="email" required value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="ceo@distributor.pk" className={cls} />
                </div>
                <div>
                  <label htmlFor="o-pass" className="mb-1 block font-semibold text-foreground">Password (Auto if blank)</label>
                  <input id="o-pass" type="text" value={ownerPassword} onChange={(e) => setOwnerPassword(e.target.value)} placeholder="Min 8 chars or auto-gen" className={`${cls} font-mono`} />
                </div>
              </div>
            </div>
          </ResponsiveSheetBody>

          <ResponsiveSheetFooter>
            <button type="button" disabled={busy} onClick={onClose} className="min-h-11 md:min-h-9 rounded-xl border border-border bg-background px-4 font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
              {busy ? "Provisioning..." : "Create Distributor Tenant"}
            </button>
          </ResponsiveSheetFooter>
        </form>
      )}
    </ResponsiveSheet>
  );
}
