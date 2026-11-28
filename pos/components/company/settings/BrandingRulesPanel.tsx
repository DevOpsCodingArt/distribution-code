"use client";

import { useState, type ReactElement } from "react";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
import type { TenantWorkflowRulesConfig } from "@/db/schema/01-tenant-and-network";
import { brandingRulesSchema, validateAdminSchema } from "@/lib/company/admin/admin-schemas";
import type { SettingsWorkspacePayload } from "@/lib/company/admin/admin-types";

interface BrandingDraft {
  displayBrandName: string;
  primaryLogoUrl: string | null;
  secondaryLogoUrl: string | null;
  themePrimaryHex: string;
  themeSecondaryHex: string;
  customDomain: string;
  defaultLocale: "en" | "ur";
  enablePosCounter: boolean;
  enableOrderTakerSfa: boolean;
  enableB2bRetailerPortal: boolean;
  enableB2cEndUserPortal: boolean;
  enableCompanyDepotHub: boolean;
  receiptHeaderText: string;
  receiptFooterText: string;
  invoiceTermsText: string;
  workflowRulesConfig: TenantWorkflowRulesConfig;
}

function makeInitialBrandingDraft(
  company: NonNullable<SettingsWorkspacePayload["company"]>,
  brand: SettingsWorkspacePayload["brand"]
): BrandingDraft {
  return {
    displayBrandName: brand?.displayBrandName ?? company.tradeName,
    primaryLogoUrl: brand?.primaryLogoUrl ?? null,
    secondaryLogoUrl: brand?.secondaryLogoUrl ?? null,
    themePrimaryHex: brand?.themePrimaryHex ?? "#0284c7",
    themeSecondaryHex: brand?.themeSecondaryHex ?? "#0f172a",
    customDomain: brand?.customDomain ?? "",
    defaultLocale: brand?.defaultLocale === "ur" ? "ur" : "en",
    enablePosCounter: brand?.enablePosCounter ?? true,
    enableOrderTakerSfa: brand?.enableOrderTakerSfa ?? true,
    enableB2bRetailerPortal: brand?.enableB2bRetailerPortal ?? true,
    enableB2cEndUserPortal: brand?.enableB2cEndUserPortal ?? true,
    enableCompanyDepotHub: brand?.enableCompanyDepotHub ?? true,
    receiptHeaderText: brand?.receiptHeaderText ?? "",
    receiptFooterText: brand?.receiptFooterText ?? "",
    invoiceTermsText: brand?.invoiceTermsText ?? "",
    workflowRulesConfig: { ...company.workflowRulesConfig },
  };
}

const CHANNEL_FLAGS: Array<{ key: keyof Pick<BrandingDraft, "enablePosCounter" | "enableOrderTakerSfa" | "enableB2bRetailerPortal" | "enableB2cEndUserPortal" | "enableCompanyDepotHub">; label: string }> = [
  { key: "enablePosCounter", label: "Counter POS Terminal" },
  { key: "enableOrderTakerSfa", label: "Field Order Taker (SFA)" },
  { key: "enableB2bRetailerPortal", label: "B2B Retailer Portal" },
  { key: "enableB2cEndUserPortal", label: "B2C End-User Storefront" },
  { key: "enableCompanyDepotHub", label: "Company Depot 3PL Hub" },
];

function WhiteLabelIdentityCard({
  draft,
  busy,
  setDraft,
  setMediaBusy,
}: {
  draft: BrandingDraft;
  busy: boolean;
  setDraft: React.Dispatch<React.SetStateAction<BrandingDraft>>;
  setMediaBusy: (b: boolean) => void;
}): ReactElement {
  return (
    <div className="space-y-4 rounded-2xl border border-border-subtle bg-card p-5 shadow-sm">
      <div>
        <h2 className="text-sm font-bold text-foreground">White-Label Identity & Theme</h2>
        <p className="text-xs text-muted-foreground">Updates dynamic CSS root branding and sidebar channel toggles immediately.</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="br-name" className="block text-xs font-semibold text-foreground">Display Brand Name *</label>
          <input id="br-name" value={draft.displayBrandName} onChange={(e) => setDraft((d) => ({ ...d, displayBrandName: e.target.value }))} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
        </div>
        <div>
          <label htmlFor="br-loc" className="block text-xs font-semibold text-foreground">Default Locale</label>
          <select id="br-loc" value={draft.defaultLocale} onChange={(e) => setDraft((d) => ({ ...d, defaultLocale: e.target.value as "en" | "ur" }))} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground">
            <option value="en">English (LTR)</option>
            <option value="ur">Urdu (RTL)</option>
          </select>
        </div>
        <div>
          <label htmlFor="br-pri" className="block text-xs font-semibold text-foreground">Primary Theme Hex *</label>
          <div className="mt-1 flex items-center gap-2">
            <input type="color" aria-label="Primary color picker" value={draft.themePrimaryHex} onChange={(e) => setDraft((d) => ({ ...d, themePrimaryHex: e.target.value }))} className="h-9 w-11 rounded-lg border border-input bg-input-background p-0.5" />
            <input id="br-pri" value={draft.themePrimaryHex} onChange={(e) => setDraft((d) => ({ ...d, themePrimaryHex: e.target.value }))} className="w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-xs text-foreground" />
          </div>
        </div>
        <div>
          <label htmlFor="br-sec" className="block text-xs font-semibold text-foreground">Secondary Theme Hex *</label>
          <div className="mt-1 flex items-center gap-2">
            <input type="color" aria-label="Secondary color picker" value={draft.themeSecondaryHex} onChange={(e) => setDraft((d) => ({ ...d, themeSecondaryHex: e.target.value }))} className="h-9 w-11 rounded-lg border border-input bg-input-background p-0.5" />
            <input id="br-sec" value={draft.themeSecondaryHex} onChange={(e) => setDraft((d) => ({ ...d, themeSecondaryHex: e.target.value }))} className="w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-xs text-foreground" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ImageUploadField id="br-logo1" label="Primary Logo (R2)" category="LOGO" value={draft.primaryLogoUrl} onChange={(k) => setDraft((d) => ({ ...d, primaryLogoUrl: k }))} onBusyChange={setMediaBusy} disabled={busy} />
        <ImageUploadField id="br-logo2" label="Secondary / Receipt Logo" category="LOGO" value={draft.secondaryLogoUrl} onChange={(k) => setDraft((d) => ({ ...d, secondaryLogoUrl: k }))} onBusyChange={setMediaBusy} disabled={busy} />
      </div>
      <div>
        <label htmlFor="br-dom" className="block text-xs font-semibold text-foreground">Custom Domain (Optional)</label>
        <input id="br-dom" value={draft.customDomain} onChange={(e) => setDraft((d) => ({ ...d, customDomain: e.target.value }))} placeholder="orders.almeezan.pk" className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-xs text-foreground" />
      </div>
      <div className="grid grid-cols-1 gap-2 rounded-xl border border-border-subtle bg-card-subtle p-3.5 text-xs sm:grid-cols-2">
        {CHANNEL_FLAGS.map((flag) => (
          <label key={flag.key} className="flex items-center gap-2 font-medium text-foreground">
            <input type="checkbox" checked={draft[flag.key]} onChange={(e) => setDraft((d) => ({ ...d, [flag.key]: e.target.checked }))} className="accent-primary" />
            {flag.label}
          </label>
        ))}
      </div>
    </div>
  );
}

function WorkflowRulesCard({
  draft,
  setDraft,
}: {
  draft: BrandingDraft;
  setDraft: React.Dispatch<React.SetStateAction<BrandingDraft>>;
}): ReactElement {
  const rules = draft.workflowRulesConfig;
  function patchRules(patch: Partial<TenantWorkflowRulesConfig>): void {
    setDraft((d) => ({ ...d, workflowRulesConfig: { ...d.workflowRulesConfig, ...patch } }));
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border-subtle bg-card p-5 shadow-sm">
      <div>
        <h2 className="text-sm font-bold text-foreground">Operational Rules & Receipt Print Text</h2>
        <p className="text-xs text-muted-foreground">Controls FEFO enforcement, soft-lock expiry, credit hard-block, and ESC/POS print footers.</p>
      </div>
      <div className="grid grid-cols-1 gap-2 rounded-xl border border-border-subtle bg-card-subtle p-3.5 text-xs sm:grid-cols-2">
        <label className="flex items-center gap-2 font-medium text-foreground">
          <input type="checkbox" checked={rules.strictFefoEnabled} onChange={(e) => patchRules({ strictFefoEnabled: e.target.checked })} className="accent-primary" />
          Strict FEFO Dispatch
        </label>
        <label className="flex items-center gap-2 font-medium text-foreground">
          <input type="checkbox" checked={rules.allowNegativeStockBilling} onChange={(e) => patchRules({ allowNegativeStockBilling: e.target.checked })} className="accent-primary" />
          Allow Negative Stock Billing
        </label>
        <label className="flex items-center gap-2 font-medium text-foreground">
          <input type="checkbox" checked={rules.creditLimitHardBlock} onChange={(e) => patchRules({ creditLimitHardBlock: e.target.checked })} className="accent-primary" />
          Credit Limit Hard-Block
        </label>
        <label className="flex items-center gap-2 font-medium text-foreground">
          <input type="checkbox" checked={rules.requireGeofenceForOrderTaker} onChange={(e) => patchRules({ requireGeofenceForOrderTaker: e.target.checked })} className="accent-primary" />
          Require Order-Taker Geofence
        </label>
        <label className="flex items-center gap-2 font-medium text-foreground sm:col-span-2">
          <input type="checkbox" checked={rules.countSelfServiceOrdersInSalesmanTarget} onChange={(e) => patchRules({ countSelfServiceOrdersInSalesmanTarget: e.target.checked })} className="accent-primary" />
          Count Portal Self-Service Orders in Salesman Target
        </label>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="rl-sl" className="block text-xs font-semibold text-foreground">Soft-Lock Expiry (min)</label>
          <input id="rl-sl" type="number" inputMode="numeric" min={15} max={1440} value={rules.softLockExpiryMinutes} onChange={(e) => patchRules({ softLockExpiryMinutes: Number(e.target.value) || 240 })} className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-xs text-foreground" />
        </div>
        <div>
          <label htmlFor="rl-clm" className="block text-xs font-semibold text-foreground">Instant Spot Claim Limit (Rs.)</label>
          <input id="rl-clm" type="number" inputMode="decimal" min={0} value={rules.instantSpotClaimThresholdRs} onChange={(e) => patchRules({ instantSpotClaimThresholdRs: Number(e.target.value) || 0 })} className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-xs text-foreground" />
        </div>
        <div>
          <label htmlFor="rl-geo" className="block text-xs font-semibold text-foreground">Geofence Radius (meters)</label>
          <input id="rl-geo" type="number" inputMode="numeric" min={20} max={5000} value={rules.geofenceRadiusMeters} onChange={(e) => patchRules({ geofenceRadiusMeters: Number(e.target.value) || 100 })} className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-xs text-foreground" />
        </div>
        <div>
          <label htmlFor="rl-sch" className="block text-xs font-semibold text-foreground">Scheme Return Policy</label>
          <select id="rl-sch" value={rules.schemeReturnPolicy} onChange={(e) => patchRules({ schemeReturnPolicy: e.target.value as "PRO_RATA_NET_REFUND" | "CLAWBACK_FREE_GOODS" })} className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground">
            <option value="PRO_RATA_NET_REFUND">Pro-Rata Net Refund</option>
            <option value="CLAWBACK_FREE_GOODS">Clawback Free Goods</option>
          </select>
        </div>
      </div>
      <div className="space-y-2.5">
        <input aria-label="Receipt Header" value={draft.receiptHeaderText} onChange={(e) => setDraft((d) => ({ ...d, receiptHeaderText: e.target.value }))} placeholder="Thermal receipt header text" className="w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground" />
        <input aria-label="Receipt Footer" value={draft.receiptFooterText} onChange={(e) => setDraft((d) => ({ ...d, receiptFooterText: e.target.value }))} placeholder="Thermal receipt footer (e.g. Goods once sold...)" className="w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground" />
        <textarea aria-label="Invoice Terms" rows={2} value={draft.invoiceTermsText} onChange={(e) => setDraft((d) => ({ ...d, invoiceTermsText: e.target.value }))} placeholder="B2B invoice payment & cheque terms" className="w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground" />
      </div>
    </div>
  );
}

export function BrandingRulesPanel({
  company,
  brand,
  busy,
  onSave,
}: {
  company: NonNullable<SettingsWorkspacePayload["company"]>;
  brand: SettingsWorkspacePayload["brand"];
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement {
  const [draft, setDraft] = useState<BrandingDraft>(() => makeInitialBrandingDraft(company, brand));
  const [mediaBusy, setMediaBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateAdminSchema(brandingRulesSchema, draft);
    if (!check.ok) {
      setErrMsg(check.firstError);
      return;
    }
    setErrMsg(null);
    const res = await onSave({ kind: "BRANDING_RULES", ...check.data });
    if (!res.ok) setErrMsg(res.error ?? "Failed to update branding and rules.");
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
      {errMsg && (
        <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-2.5 text-xs font-medium text-destructive">
          {errMsg}
        </div>
      )}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <WhiteLabelIdentityCard draft={draft} busy={busy} setDraft={setDraft} setMediaBusy={setMediaBusy} />
        <WorkflowRulesCard draft={draft} setDraft={setDraft} />
      </div>
      <div className="flex justify-end">
        <button type="submit" disabled={busy || mediaBusy} className="min-h-11 md:min-h-0 w-full sm:w-auto rounded-xl md:rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover disabled:opacity-50">
          Save Branding &amp; Business Rules
        </button>
      </div>
    </form>
  );
}
