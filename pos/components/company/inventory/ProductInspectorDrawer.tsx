"use client";

import { useState, type ReactElement } from "react";
import {
  bundleFormSchema,
  priceTierFormSchema,
  uomFormSchema,
  validateInventorySchema,
  variantFormSchema,
} from "@/lib/company/inventory/inventory-zod";
import type {
  BuyerTier,
  CustomerSpecialRateDto,
  PriceTierRuleDto,
  ProductBundleItemDto,
  ProductDto,
  ProductVariantDto,
  UomLevel,
} from "@/lib/company/inventory/types";
import { BarcodeStickerSheet } from "./BarcodeStickerSheet";
import { BUYER_TIER_OPTIONS, formatRs, UOM_OPTIONS } from "./inventory-client";

interface ProductInspectorDrawerProps {
  product: ProductDto | null;
  allProducts: ProductDto[];
  priceRules: PriceTierRuleDto[];
  specialRates: CustomerSpecialRateDto[];
  variants: ProductVariantDto[];
  bundleItems: ProductBundleItemDto[];
  canViewFloor: boolean;
  canViewWholesale: boolean;
  busy: boolean;
  onClose: () => void;
  onAction: (payload: Record<string, unknown>, label: string) => Promise<void>;
  onDeleteUom: (uomId: string) => Promise<void>;
}

export function ProductInspectorDrawer({
  product,
  allProducts,
  priceRules,
  variants,
  bundleItems,
  canViewFloor,
  canViewWholesale,
  busy,
  onClose,
  onAction,
  onDeleteUom,
}: ProductInspectorDrawerProps): ReactElement | null {
  const [uomName, setUomName] = useState<UomLevel>("MASTER_CARTON");
  const [convQty, setConvQty] = useState("12");
  const [uomBarcode, setUomBarcode] = useState("");
  const [tierBuyer, setTierBuyer] = useState<BuyerTier>("END_USER_MRP");
  const [tierUom, setTierUom] = useState<UomLevel>(() => product?.baseUom ?? "PIECE");
  const [stdPrice, setStdPrice] = useState("100.00");
  const [floorPrice, setFloorPrice] = useState("85.00");
  const [varSize, setVarSize] = useState("");
  const [varColor, setVarColor] = useState("");
  const [compId, setCompId] = useState("");
  const [compQty, setCompQty] = useState("1");
  const [sectionErr, setSectionErr] = useState<string | null>(null);

  if (!product) return null;

  const prodRules = priceRules.filter((r) => r.productId === product.id);
  const prodVars = variants.filter((v) => v.productId === product.id);
  const prodBundles = bundleItems.filter((b) => b.parentBundleProductId === product.id);
  const visibleTiers = canViewWholesale ? BUYER_TIER_OPTIONS : BUYER_TIER_OPTIONS.slice(0, 2);

  async function submitValidated(
    schema: Parameters<typeof validateInventorySchema>[0],
    raw: Record<string, unknown>,
    extra: Record<string, unknown>,
    label: string
  ): Promise<void> {
    const res = validateInventorySchema(schema, raw);
    if (!res.ok) {
      setSectionErr(res.firstError);
      return;
    }
    setSectionErr(null);
    await onAction({ ...extra, ...(res.data as Record<string, unknown>) }, label);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Close product inspector" onClick={() => { if (!busy) onClose(); }} className="absolute inset-0 cursor-default bg-foreground/35" />
      <div className="relative z-10 h-full w-full max-w-2xl overflow-y-auto border-s border-border bg-card p-5 text-card-foreground space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="text-base font-bold text-foreground">{product.productName}</h3>
            <p className="font-mono text-xs text-muted-foreground">{product.skuCode} · Stock: {product.formattedStockBreakdown}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded border border-border bg-card-subtle px-2.5 py-1 text-xs font-semibold hover:bg-muted">Close</button>
        </div>

        {sectionErr && (
          <div role="alert" className="rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
            {sectionErr}
          </div>
        )}

        <BarcodeStickerSheet product={product} />

        <div className="rounded border border-border bg-card-subtle p-3 space-y-2.5 text-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Multi-UOM Conversions &amp; Barcodes</div>
          <div className="space-y-1">
            {product.uoms.map((u) => (
              <div key={u.id} className="flex items-center justify-between rounded border border-border bg-background px-2.5 py-1.5">
                <div><span className="font-semibold">{u.uomName}</span> = <span className="font-mono">{u.conversionToBaseQty} {product.baseUom}</span> {u.barcodeEanUpc && <span className="ml-2 font-mono text-muted-foreground">[{u.barcodeEanUpc}]</span>}</div>
                {u.isBaseUomLocked ? <span className="text-[10px] font-semibold text-muted-foreground">BASE LOCKED</span> : (
                  <button type="button" disabled={busy} onClick={() => void onDeleteUom(u.id)} className="text-[11px] font-semibold text-destructive hover:underline">Remove</button>
                )}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4 pt-1">
            <select aria-label="New UOM level" value={uomName} onChange={(e) => setUomName(e.target.value as UomLevel)} className="rounded border border-input bg-background px-2 py-1">{UOM_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            <input aria-label="Base units per pack" type="number" step="0.0001" value={convQty} onChange={(e) => setConvQty(e.target.value)} placeholder="Qty in Base" className="rounded border border-input bg-background px-2 py-1 font-mono" />
            <input aria-label="UOM Barcode" value={uomBarcode} onChange={(e) => setUomBarcode(e.target.value)} placeholder="Barcode EAN/UPC" className="rounded border border-input bg-background px-2 py-1 font-mono" />
            <button type="button" disabled={busy} onClick={() => void submitValidated(uomFormSchema, { productId: product.id, uomName, conversionToBaseQty: convQty, barcodeEanUpc: uomBarcode }, { kind: "UOM" }, `Saved UOM ${uomName}`)} className="rounded bg-primary px-2.5 py-1 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">+ Add UOM</button>
          </div>
        </div>

        <div className="rounded border border-border bg-card-subtle p-3 space-y-2.5 text-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">6-Tier Pricing Matrix {canViewFloor ? "(Floor MSP Active)" : "(Floor Masked)"}</div>
          <div className="space-y-1">
            {prodRules.length === 0 ? <p className="text-muted-foreground">No price tier rules defined yet.</p> : prodRules.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded border border-border bg-background px-2.5 py-1.5 font-mono">
                <span>{r.buyerTier} ({r.uomName})</span>
                <span>Std: {formatRs(r.standardTierUnitPrice)} {canViewFloor && r.minSellingFloorPrice ? `· Floor: ${formatRs(r.minSellingFloorPrice)}` : ""}</span>
              </div>
            ))}
          </div>
          {canViewFloor && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5 pt-1">
              <select aria-label="Price Buyer Tier" value={tierBuyer} onChange={(e) => setTierBuyer(e.target.value as BuyerTier)} className="rounded border border-input bg-background px-2 py-1">{visibleTiers.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
              <select aria-label="Price UOM" value={tierUom} onChange={(e) => setTierUom(e.target.value as UomLevel)} className="rounded border border-input bg-background px-2 py-1">{UOM_OPTIONS.map((u) => <option key={u.value} value={u.value}>{u.value}</option>)}</select>
              <input aria-label="Standard Tier Rate" type="number" step="0.01" value={stdPrice} onChange={(e) => setStdPrice(e.target.value)} placeholder="Std Rs" className="rounded border border-input bg-background px-2 py-1 font-mono" />
              <input aria-label="Floor MSP Rate" type="number" step="0.01" value={floorPrice} onChange={(e) => setFloorPrice(e.target.value)} placeholder="Floor Rs" className="rounded border border-input bg-background px-2 py-1 font-mono" />
              <button type="button" disabled={busy} onClick={() => void submitValidated(priceTierFormSchema, { productId: product.id, buyerTier: tierBuyer, uomName: tierUom, standardTierUnitPrice: stdPrice, minSellingFloorPrice: floorPrice, isActive: true }, { kind: "PRICE_TIER" }, `Updated ${tierBuyer} rate`)} className="rounded bg-primary px-2.5 py-1 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">Save Rate</button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <div className="rounded border border-border bg-card-subtle p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase text-muted-foreground">Catalog Variants (Parent SKU Stock)</div>
            {prodVars.map((v) => <div key={v.id} className="font-mono text-[11px]">{v.variantSkuCode}: {[v.sizeLabel, v.colorLabel].filter(Boolean).join(" / ")}</div>)}
            <div className="flex gap-1.5">
              <input aria-label="Variant Size" value={varSize} onChange={(e) => setVarSize(e.target.value)} placeholder="Size" className="w-1/3 rounded border border-input bg-background px-2 py-1" />
              <input aria-label="Variant Color" value={varColor} onChange={(e) => setVarColor(e.target.value)} placeholder="Color" className="w-1/3 rounded border border-input bg-background px-2 py-1" />
              <button type="button" disabled={busy} onClick={() => void submitValidated(variantFormSchema, { productId: product.id, sizeLabel: varSize, colorLabel: varColor, isActive: true }, { kind: "VARIANT" }, "Added variant")} className="w-1/3 rounded border border-border bg-card px-2 py-1 font-semibold hover:bg-muted">+ Variant</button>
            </div>
          </div>

          <div className="rounded border border-border bg-card-subtle p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase text-muted-foreground">Combo Kit Components</div>
            {prodBundles.map((b) => <div key={b.id} className="font-mono text-[11px]">{b.componentSkuCode} × {b.componentBaseQty}</div>)}
            <div className="flex gap-1.5">
              <select aria-label="Bundle Component SKU" value={compId} onChange={(e) => setCompId(e.target.value)} className="flex-1 rounded border border-input bg-background px-2 py-1">
                <option value="">Pick component...</option>
                {allProducts.filter((p) => p.id !== product.id).map((p) => <option key={p.id} value={p.id}>{p.skuCode} — {p.productName}</option>)}
              </select>
              <input aria-label="Component Qty" type="number" step="0.0001" value={compQty} onChange={(e) => setCompQty(e.target.value)} className="w-16 rounded border border-input bg-background px-2 py-1 font-mono" />
              <button type="button" disabled={busy || !compId} onClick={() => void submitValidated(bundleFormSchema, { parentBundleProductId: product.id, componentProductId: compId, componentBaseQty: compQty }, { kind: "BUNDLE" }, "Added component")} className="rounded border border-border bg-card px-2 py-1 font-semibold hover:bg-muted">+ Add</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
