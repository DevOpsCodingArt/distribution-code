"use client";

import { useState, type ReactElement } from "react";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
import { productFormSchema, validateInventorySchema } from "@/lib/company/inventory/inventory-zod";
import type { ProductDto, UomLevel } from "@/lib/company/inventory/types";
import { UOM_OPTIONS } from "./inventory-client";

interface ProductFormDrawerProps {
  open: boolean;
  editing: ProductDto | null;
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
  quickRetailMrpPrice: string;
  quickWholesalePrice: string;
  imageUrl: string | null;
  trackBatchAndExpiry: boolean;
  trackSerialImei: boolean;
  isActive: boolean;
}

const FIELD_DOM_IDS: Record<string, string> = {
  productName: "prd-name",
  baseUom: "prd-uom",
  categoryName: "prd-cat",
  brandDivisionId: "prd-div",
  primaryBarcode: "prd-barcode",
  quickRetailMrpPrice: "prd-mrp",
  quickWholesalePrice: "prd-ws",
};

function buildInitialDraft(editing: ProductDto | null): ProductDraft {
  return {
    productName: editing?.productName ?? "",
    categoryName: editing?.categoryName ?? "",
    brandDivisionId: editing?.brandDivisionId ?? "",
    baseUom: editing?.baseUom ?? "PIECE",
    primaryBarcode: editing?.primaryBarcode ?? "",
    quickRetailMrpPrice: editing?.latestMrpPrice ?? "",
    quickWholesalePrice: editing?.latestWholesalePrice ?? "",
    imageUrl: editing?.imageUrl ?? null,
    trackBatchAndExpiry: editing?.trackBatchAndExpiry ?? false,
    trackSerialImei: editing?.trackSerialImei ?? false,
    isActive: editing?.isActive ?? false,
  };
}

function toPayload(draft: ProductDraft, canViewWholesale: boolean): Record<string, unknown> {
  return {
    productName: draft.productName,
    categoryName: draft.categoryName,
    brandDivisionId: draft.brandDivisionId || null,
    baseUom: draft.baseUom,
    primaryBarcode: draft.primaryBarcode,
    quickRetailMrpPrice: draft.quickRetailMrpPrice,
    quickWholesalePrice: canViewWholesale ? draft.quickWholesalePrice : "",
    imageUrl: draft.imageUrl,
    trackBatchAndExpiry: draft.trackBatchAndExpiry,
    trackSerialImei: draft.trackSerialImei,
    isActive: draft.isActive,
  };
}

function FieldError({ msg }: { msg?: string }): ReactElement | null {
  return msg ? <p className="mt-1 text-[11px] font-medium text-destructive">{msg}</p> : null;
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
  const [draft, setDraft] = useState<ProductDraft>(() => buildInitialDraft(editing));
  const [mediaUploading, setMediaUploading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formBanner, setFormBanner] = useState<string | null>(null);

  if (!open) return null;
  const backdropLocked = busy || mediaUploading;

  function patchDraft<K extends keyof ProductDraft>(key: K, value: ProductDraft[K]): void {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function validateFieldOnBlur(key: keyof ProductDraft): void {
    const res = validateInventorySchema(productFormSchema, toPayload(draft, canViewWholesale));
    if (res.ok) return;
    if (res.fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: res.fieldErrors[key] }));
    }
  }

  async function handleFormSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const res = validateInventorySchema(productFormSchema, toPayload(draft, canViewWholesale));
    if (!res.ok) {
      setFieldErrors(res.fieldErrors);
      setFormBanner(res.firstError);
      const firstKey = Object.keys(res.fieldErrors)[0];
      const domId = firstKey ? FIELD_DOM_IDS[firstKey] : undefined;
      if (domId) document.getElementById(domId)?.focus();
      return;
    }
    setFieldErrors({});
    setFormBanner(null);
    const saved = await onSubmit({ ...(editing ? { id: editing.id } : {}), ...res.data }, Boolean(editing));
    if (!saved.ok && saved.error) {
      setFormBanner(saved.error);
      if (saved.error.toLowerCase().includes("barcode")) {
        setFieldErrors((prev) => ({ ...prev, primaryBarcode: saved.error as string }));
      }
    }
  }

  const inputClass = (key: string): string =>
    `w-full rounded border bg-background px-2.5 py-1.5 ${fieldErrors[key] ? "border-destructive" : "border-input"}`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close product drawer"
        onClick={() => { if (!backdropLocked) onClose(); }}
        className="absolute inset-0 cursor-default bg-foreground/35"
      />
      <div className="relative z-10 h-full w-full max-w-xl overflow-y-auto border-s border-border bg-card p-5 text-card-foreground">
        <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="text-base font-bold text-foreground">
              {editing ? `Edit Product — ${editing.skuCode}` : "Add Product"}
            </h3>
            <p className="text-[11px] text-muted-foreground">Essential product info, barcode, and quick pricing.</p>
          </div>
          <button type="button" disabled={backdropLocked} onClick={onClose} className="rounded border border-border bg-card-subtle px-2.5 py-1 text-xs font-semibold hover:bg-muted disabled:opacity-50">
            Close
          </button>
        </div>

        <form noValidate onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4 text-xs">
          {formBanner && <div role="alert" className="rounded border border-destructive/40 bg-destructive/10 px-3 py-2 font-semibold text-destructive">{formBanner}</div>}

          <div className="rounded border border-border bg-card-subtle p-3 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="prd-name" className="mb-1 block font-semibold text-muted-foreground">Product Name *</label>
                <input id="prd-name" required value={draft.productName} onChange={(e) => patchDraft("productName", e.target.value)} onBlur={() => validateFieldOnBlur("productName")} aria-invalid={Boolean(fieldErrors.productName)} placeholder="e.g. Dalda Cooking Oil 1L Pouch" className={inputClass("productName")} />
                <FieldError msg={fieldErrors.productName} />
              </div>

              <div>
                <label htmlFor="prd-sku" className="mb-1 block font-semibold text-muted-foreground">Product Code (Locked)</label>
                <input id="prd-sku" disabled readOnly value={editing ? editing.skuCode : ""} placeholder="Auto-generated random SKU" className="w-full cursor-not-allowed rounded border border-input bg-muted px-2.5 py-1.5 font-mono opacity-75" />
              </div>

              <div>
                <label htmlFor="prd-uom" className="mb-1 block font-semibold text-muted-foreground">Base Unit *</label>
                <select id="prd-uom" disabled={Boolean(editing)} value={draft.baseUom} onChange={(e) => patchDraft("baseUom", e.target.value as UomLevel)} onBlur={() => validateFieldOnBlur("baseUom")} aria-invalid={Boolean(fieldErrors.baseUom)} className={`${inputClass("baseUom")} disabled:opacity-60`}>
                  {UOM_OPTIONS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
                </select>
                <FieldError msg={fieldErrors.baseUom} />
              </div>

              <div>
                <label htmlFor="prd-cat" className="mb-1 block font-semibold text-muted-foreground">Category</label>
                <input id="prd-cat" list="inv-category-list" value={draft.categoryName} onChange={(e) => patchDraft("categoryName", e.target.value)} onBlur={() => validateFieldOnBlur("categoryName")} aria-invalid={Boolean(fieldErrors.categoryName)} placeholder="e.g. Cooking Oil, Beverages" className={inputClass("categoryName")} />
                <datalist id="inv-category-list">{categories.map((c) => <option key={c} value={c} />)}</datalist>
                <FieldError msg={fieldErrors.categoryName} />
              </div>

              <div>
                <label htmlFor="prd-div" className="mb-1 block font-semibold text-muted-foreground">Brand / Division</label>
                <select id="prd-div" value={draft.brandDivisionId} onChange={(e) => patchDraft("brandDivisionId", e.target.value)} onBlur={() => validateFieldOnBlur("brandDivisionId")} aria-invalid={Boolean(fieldErrors.brandDivisionId)} className={inputClass("brandDivisionId")}>
                  <option value="">General / All Brands</option>
                  {divisions.map((d) => <option key={d.id} value={d.id}>{d.divisionCode} — {d.divisionName}</option>)}
                </select>
                <FieldError msg={fieldErrors.brandDivisionId} />
              </div>

              <div>
                <label htmlFor="prd-barcode" className="mb-1 block font-semibold text-muted-foreground">Primary Barcode (Optional)</label>
                <input id="prd-barcode" value={draft.primaryBarcode} onChange={(e) => patchDraft("primaryBarcode", e.target.value)} onBlur={() => validateFieldOnBlur("primaryBarcode")} aria-invalid={Boolean(fieldErrors.primaryBarcode)} placeholder="Scan or type EAN / UPC" className={`${inputClass("primaryBarcode")} font-mono`} />
                <FieldError msg={fieldErrors.primaryBarcode} />
              </div>

              <div>
                <label htmlFor="prd-mrp" className="mb-1 block font-semibold text-muted-foreground">Retail Price / MRP (Rs., Optional)</label>
                <input id="prd-mrp" type="number" min={0} step="0.01" value={draft.quickRetailMrpPrice} onChange={(e) => patchDraft("quickRetailMrpPrice", e.target.value)} onBlur={() => validateFieldOnBlur("quickRetailMrpPrice")} aria-invalid={Boolean(fieldErrors.quickRetailMrpPrice)} placeholder="0.00" className={`${inputClass("quickRetailMrpPrice")} font-mono`} />
                <FieldError msg={fieldErrors.quickRetailMrpPrice} />
              </div>

              {canViewWholesale && (
                <div>
                  <label htmlFor="prd-ws" className="mb-1 block font-semibold text-muted-foreground">Wholesale Price (Rs., Optional)</label>
                  <input id="prd-ws" type="number" min={0} step="0.01" value={draft.quickWholesalePrice} onChange={(e) => patchDraft("quickWholesalePrice", e.target.value)} onBlur={() => validateFieldOnBlur("quickWholesalePrice")} aria-invalid={Boolean(fieldErrors.quickWholesalePrice)} placeholder="0.00" className={`${inputClass("quickWholesalePrice")} font-mono`} />
                  <FieldError msg={fieldErrors.quickWholesalePrice} />
                </div>
              )}
            </div>

            <ImageUploadField id="prd-img" label="Product Photo" category="PRODUCT" value={draft.imageUrl} onChange={(val) => patchDraft("imageUrl", val)} onBusyChange={setMediaUploading} disabled={busy} helperText="Public bucket (1024px WebP)" />
            <FieldError msg={fieldErrors.imageUrl} />

            <div className="flex flex-wrap gap-4 border-t border-border pt-2.5">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={draft.trackBatchAndExpiry} onChange={(e) => patchDraft("trackBatchAndExpiry", e.target.checked)} />Track Batch &amp; Expiry Dates</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={draft.trackSerialImei} onChange={(e) => patchDraft("trackSerialImei", e.target.checked)} />Track Serial / IMEI</label>
              <label className="flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={draft.isActive} onChange={(e) => patchDraft("isActive", e.target.checked)} />Product Active</label>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button type="button" disabled={backdropLocked} onClick={onClose} className="rounded border border-border bg-muted px-3 py-1.5 font-semibold disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={backdropLocked} className="rounded bg-primary px-4 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
              {busy ? "Saving..." : editing ? "Save Product" : "Create Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
