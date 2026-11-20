"use client";

import { useState, type ReactElement } from "react";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
import { productSaveSchema, validateSchema } from "@/lib/company/inventory/inventory-schemas";
import type { StorefrontProductDto, UomLevel } from "@/lib/company/inventory/inventory-types";
import { UOM_OPTIONS } from "./inventory-format";

interface ProductFormDrawerProps {
  open: boolean;
  editing: StorefrontProductDto | null;
  divisions: Array<{ id: string; divisionCode: string; divisionName: string }>;
  categories: string[];
  canViewWholesale: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, isEdit: boolean) => Promise<{ ok: boolean; error?: string }>;
}

interface ProductDraft {
  productName: string;
  categoryName: string;
  brandDivisionId: string;
  baseUom: UomLevel;
  primaryBarcode: string;
  retailMrpPrice: string;
  wholesalePrice: string;
  imageUrl: string | null;
  trackBatchAndExpiry: boolean;
  minShelfLifePolicyDays: string;
  trackSerialImei: boolean;
  isActive: boolean;
}

const DOM_IDS: Record<string, string> = {
  productName: "sf-prd-name",
  baseUom: "sf-prd-uom",
  categoryName: "sf-prd-cat",
  brandDivisionId: "sf-prd-div",
  primaryBarcode: "sf-prd-bc",
  retailMrpPrice: "sf-prd-mrp",
  wholesalePrice: "sf-prd-ws",
  minShelfLifePolicyDays: "sf-prd-shelf",
};

function makeInitialDraft(editing: StorefrontProductDto | null): ProductDraft {
  return {
    productName: editing?.productName ?? "",
    categoryName: editing?.categoryName ?? "",
    brandDivisionId: editing?.brandDivisionId ?? "",
    baseUom: editing?.baseUom ?? "PIECE",
    primaryBarcode: editing?.primaryBarcode ?? "",
    retailMrpPrice: editing?.retailMrpPrice ?? "",
    wholesalePrice: editing?.wholesalePrice ?? "",
    imageUrl: editing?.imageUrl ?? null,
    trackBatchAndExpiry: editing?.trackBatchAndExpiry ?? false,
    minShelfLifePolicyDays: String(editing?.minShelfLifePolicyDays ?? 90),
    trackSerialImei: editing?.trackSerialImei ?? false,
    isActive: editing?.isActive ?? false,
  };
}

function buildPayload(draft: ProductDraft, canViewWholesale: boolean): Record<string, unknown> {
  return {
    productName: draft.productName,
    categoryName: draft.categoryName,
    brandDivisionId: draft.brandDivisionId || null,
    baseUom: draft.baseUom,
    primaryBarcode: draft.primaryBarcode,
    retailMrpPrice: draft.retailMrpPrice,
    wholesalePrice: canViewWholesale ? draft.wholesalePrice : "",
    imageUrl: draft.imageUrl,
    trackBatchAndExpiry: draft.trackBatchAndExpiry,
    minShelfLifePolicyDays: draft.trackBatchAndExpiry ? draft.minShelfLifePolicyDays : 90,
    trackSerialImei: draft.trackSerialImei,
    isActive: draft.isActive,
  };
}

function Err({ msg }: { msg?: string }): ReactElement | null {
  return msg ? <p className="mt-1 text-xs font-medium text-destructive">{msg}</p> : null;
}

export function ProductFormDrawer({
  open,
  editing,
  divisions,
  categories,
  canViewWholesale,
  busy,
  onClose,
  onSubmit,
}: ProductFormDrawerProps): ReactElement | null {
  const [draft, setDraft] = useState<ProductDraft>(() => makeInitialDraft(editing));
  const [mediaBusy, setMediaBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  if (!open) return null;
  const locked = busy || mediaBusy;

  function patch<K extends keyof ProductDraft>(key: K, value: ProductDraft[K]): void {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function validateOnBlur(key: keyof ProductDraft): void {
    const res = validateSchema(productSaveSchema, buildPayload(draft, canViewWholesale));
    if (!res.ok && res.fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: res.fieldErrors[key] }));
    }
  }

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const res = validateSchema(productSaveSchema, buildPayload(draft, canViewWholesale));
    if (!res.ok) {
      setFieldErrors(res.fieldErrors);
      setBannerErr(res.firstError);
      const first = Object.keys(res.fieldErrors)[0];
      if (first && DOM_IDS[first]) document.getElementById(DOM_IDS[first])?.focus();
      return;
    }
    setFieldErrors({});
    setBannerErr(null);
    const saved = await onSubmit({ ...(editing ? { id: editing.id } : {}), ...res.data }, Boolean(editing));
    if (!saved.ok && saved.error) {
      setBannerErr(saved.error);
      if (saved.error.toLowerCase().includes("barcode")) {
        setFieldErrors((prev) => ({ ...prev, primaryBarcode: saved.error as string }));
      }
    }
  }

  const inputCls = (k: string): string =>
    `w-full rounded-xl border bg-input-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/25 ${fieldErrors[k] ? "border-destructive" : "border-input"}`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Close drawer" onClick={() => { if (!locked) onClose(); }} className="absolute inset-0 cursor-default bg-foreground/35" />
      <div className="relative z-10 flex h-full w-full max-w-xl flex-col overflow-y-auto rounded-l-2xl border-s border-border bg-card p-6 text-card-foreground shadow-2xl">
        <div className="mb-5 flex items-center justify-between border-b border-border-subtle pb-4">
          <div>
            <h2 className="text-lg font-bold text-foreground">{editing ? `Edit ${editing.productName}` : "Add New Product"}</h2>
            <p className="text-xs text-muted-foreground">Clean catalog listing, pricing &amp; optional expiry tracking.</p>
          </div>
          <button type="button" disabled={locked} onClick={onClose} className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold hover:bg-card-subtle disabled:opacity-50">
            Close
          </button>
        </div>

        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="flex-1 space-y-5">
          {bannerErr && <div role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-2.5 text-xs font-semibold text-destructive">{bannerErr}</div>}

          <div className="rounded-2xl border border-border-subtle bg-background/50 p-4">
            <ImageUploadField id="sf-prd-img" label="Product Storefront Photo" category="PRODUCT" value={draft.imageUrl} onChange={(val) => patch("imageUrl", val)} onBusyChange={setMediaBusy} disabled={busy} helperText="Compressed 1024px WebP · Cloudflare R2" />
            <Err msg={fieldErrors.imageUrl} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="sf-prd-name" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Product Name *</label>
              <input id="sf-prd-name" required value={draft.productName} onChange={(e) => patch("productName", e.target.value)} onBlur={() => validateOnBlur("productName")} aria-invalid={Boolean(fieldErrors.productName)} placeholder="e.g. Dalda Cooking Oil 1L Pouch" className={inputCls("productName")} />
              <Err msg={fieldErrors.productName} />
            </div>

            <div>
              <label htmlFor="sf-prd-sku" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Product Code (Locked)</label>
              <input id="sf-prd-sku" disabled readOnly value={editing ? editing.skuCode : ""} placeholder="Auto-generated random SKU" className="w-full cursor-not-allowed rounded-xl border border-input bg-muted px-3.5 py-2.5 font-mono text-sm opacity-75" />
            </div>

            <div>
              <label htmlFor="sf-prd-uom" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Base Tracking Unit *</label>
              <select id="sf-prd-uom" disabled={Boolean(editing)} value={draft.baseUom} onChange={(e) => patch("baseUom", e.target.value as UomLevel)} onBlur={() => validateOnBlur("baseUom")} className={`${inputCls("baseUom")} disabled:opacity-60`}>
                {UOM_OPTIONS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
              </select>
              <Err msg={fieldErrors.baseUom} />
            </div>

            <div>
              <label htmlFor="sf-prd-cat" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Category</label>
              <input id="sf-prd-cat" list="sf-cat-list" value={draft.categoryName} onChange={(e) => patch("categoryName", e.target.value)} onBlur={() => validateOnBlur("categoryName")} placeholder="e.g. Cooking Oil, Dairy" className={inputCls("categoryName")} />
              <datalist id="sf-cat-list">{categories.map((c) => <option key={c} value={c} />)}</datalist>
              <Err msg={fieldErrors.categoryName} />
            </div>

            <div>
              <label htmlFor="sf-prd-div" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Brand / Division</label>
              <select id="sf-prd-div" value={draft.brandDivisionId} onChange={(e) => patch("brandDivisionId", e.target.value)} className={inputCls("brandDivisionId")}>
                <option value="">General / All Brands</option>
                {divisions.map((d) => <option key={d.id} value={d.id}>{d.divisionName}</option>)}
              </select>
              <Err msg={fieldErrors.brandDivisionId} />
            </div>

            <div>
              <label htmlFor="sf-prd-bc" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Primary Barcode (Optional)</label>
              <input id="sf-prd-bc" value={draft.primaryBarcode} onChange={(e) => patch("primaryBarcode", e.target.value)} onBlur={() => validateOnBlur("primaryBarcode")} placeholder="Scan EAN / UPC" className={`${inputCls("primaryBarcode")} font-mono`} />
              <Err msg={fieldErrors.primaryBarcode} />
            </div>

            <div>
              <label htmlFor="sf-prd-mrp" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Selling Price MRP (Rs.)</label>
              <input id="sf-prd-mrp" type="number" min={0} step="0.01" value={draft.retailMrpPrice} onChange={(e) => patch("retailMrpPrice", e.target.value)} onBlur={() => validateOnBlur("retailMrpPrice")} placeholder="0.00" className={`${inputCls("retailMrpPrice")} font-mono`} />
              <Err msg={fieldErrors.retailMrpPrice} />
            </div>

            {canViewWholesale && (
              <div className="sm:col-span-2">
                <label htmlFor="sf-prd-ws" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Wholesale Price (Rs., Optional)</label>
                <input id="sf-prd-ws" type="number" min={0} step="0.01" value={draft.wholesalePrice} onChange={(e) => patch("wholesalePrice", e.target.value)} onBlur={() => validateOnBlur("wholesalePrice")} placeholder="0.00" className={`${inputCls("wholesalePrice")} font-mono`} />
                <Err msg={fieldErrors.wholesalePrice} />
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-border-subtle bg-background/50 p-4 text-xs">
            <div className="flex flex-wrap gap-5 font-medium">
              <label className="flex items-center gap-2"><input type="checkbox" checked={draft.trackBatchAndExpiry} onChange={(e) => patch("trackBatchAndExpiry", e.target.checked)} />Track Batch &amp; Expiry</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={draft.trackSerialImei} onChange={(e) => patch("trackSerialImei", e.target.checked)} />Track Serial / IMEI</label>
              <label className="flex items-center gap-2 font-semibold text-foreground"><input type="checkbox" checked={draft.isActive} onChange={(e) => patch("isActive", e.target.checked)} />Publish Active</label>
            </div>

            {draft.trackBatchAndExpiry && (
              <div className="rounded-xl border border-border-subtle bg-card p-3 space-y-1.5">
                <label htmlFor="sf-prd-shelf" className="block font-semibold text-foreground">Standard Shelf-Life Policy (Days)</label>
                <div className="flex flex-wrap items-center gap-3">
                  <input id="sf-prd-shelf" type="number" min={0} max={3650} value={draft.minShelfLifePolicyDays} onChange={(e) => patch("minShelfLifePolicyDays", e.target.value)} onBlur={() => validateOnBlur("minShelfLifePolicyDays")} className={`${inputCls("minShelfLifePolicyDays")} w-28 font-mono`} />
                  <p className="flex-1 text-[11px] text-muted-foreground">Supply batches received with fewer days left get flagged <strong>Short Expiry</strong> and sold first via FEFO.</p>
                </div>
                <Err msg={fieldErrors.minShelfLifePolicyDays} />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 border-t border-border-subtle pt-4">
            <button type="button" disabled={locked} onClick={onClose} className="rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold hover:bg-card-subtle disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={locked} className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover disabled:opacity-50">
              {busy ? "Saving..." : editing ? "Save Product" : "Create Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
