"use client";

import Image from "next/image";
import { useState, type ReactElement } from "react";
import { formatExpiryBadge } from "@/lib/company/inventory/expiry-helpers";
import { priceRuleSaveSchema, uomSaveSchema, validateSchema } from "@/lib/company/inventory/inventory-schemas";
import type { BuyerTier, StorefrontProductDto, UomLevel } from "@/lib/company/inventory/inventory-types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { BUYER_TIER_OPTIONS, EXPIRY_PILL_STYLES, formatQty, formatRs, UOM_OPTIONS } from "./inventory-format";

interface ProductQuickViewDrawerProps {
  product: StorefrontProductDto | null;
  canManage: boolean;
  canViewCost: boolean;
  canViewFloor: boolean;
  canViewWholesale: boolean;
  busy: boolean;
  onClose: () => void;
  onEditProduct: (p: StorefrontProductDto) => void;
  onReceiveBatch: (p: StorefrontProductDto) => void;
  onBlockExpiredBatch: (batchId: string) => Promise<void>;
  onUpdateClearanceRate: (batchId: string, clearanceRate: string | null) => Promise<void>;
  onSaveUomOrPrice: (payload: Record<string, unknown>, label: string) => Promise<{ ok: boolean; error?: string }>;
  onDeleteUom: (uomId: string) => Promise<void>;
}

function BatchClearanceEditor({
  batchId,
  currentRate,
  busy,
  onSave,
}: {
  batchId: string;
  currentRate: string | null;
  busy: boolean;
  onSave: (batchId: string, rate: string | null) => Promise<void>;
}): ReactElement {
  const [rate, setRate] = useState(currentRate ?? "");
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <input aria-label="Clearance rate" type="number" min={0} step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Clearance Rs." className="w-32 rounded-lg border border-input bg-input-background px-2.5 py-1 font-mono text-[11px]" />
      <button type="button" disabled={busy} onClick={() => void onSave(batchId, rate.trim() || null)} className="rounded-lg bg-warning-subtle px-2.5 py-1 text-[11px] font-semibold text-warning hover:opacity-90 disabled:opacity-50">
        {rate.trim() ? "Set Clearance" : "Clear Price"}
      </button>
    </div>
  );
}

function BatchLotsPanel({
  product,
  canManage,
  canEditClearance,
  busy,
  onBlockExpiredBatch,
  onUpdateClearanceRate,
}: {
  product: StorefrontProductDto;
  canManage: boolean;
  canEditClearance: boolean;
  busy: boolean;
  onBlockExpiredBatch: (batchId: string) => Promise<void>;
  onUpdateClearanceRate: (batchId: string, clearanceRate: string | null) => Promise<void>;
}): ReactElement {
  return (
    <div className="space-y-3">
      {product.trackBatchAndExpiry && (
        <div className="rounded-xl border border-border-subtle bg-background/50 px-3.5 py-2.5 text-xs text-muted-foreground">
          FEFO Policy active (<strong className="text-foreground">{product.minShelfLifePolicyDays} days</strong> threshold). Earliest expiring saleable batches automatically sell first.
        </div>
      )}

      {product.batches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
          No supply lots in warehouse yet. Click <strong>+ Receive Batch</strong> above to log short-expiry or long-expiry stock.
        </div>
      ) : (
        product.batches.map((b, idx) => {
          const policy = Math.max(product.minShelfLifePolicyDays, 90);
          const pct = b.expiryTier === "EXPIRED" ? 10 : b.daysUntilExpiry === null ? 100 : Math.min(100, Math.max(12, Math.round((b.daysUntilExpiry / policy) * 100)));
          const barCls = b.expiryTier === "EXPIRED" ? "bg-destructive" : b.expiryTier === "SHORT" ? "bg-warning" : "bg-success";
          return (
            <div key={b.stockBalanceId} className="space-y-2.5 rounded-2xl border border-border-subtle bg-background/50 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {idx === 0 && b.stockBucket === "SALEABLE" && b.expiryTier !== "EXPIRED" && (
                    <span className="rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-bold text-primary">FEFO 1st</span>
                  )}
                  <span className="font-mono font-bold text-foreground">{b.batchLotNumber}</span>
                  <span className="text-muted-foreground">· {b.warehouseName}{b.binCode ? ` (${b.binCode})` : ""}</span>
                </div>
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${EXPIRY_PILL_STYLES[b.expiryTier]}`}>
                  {formatExpiryBadge(b.expiryTier, b.daysUntilExpiry)}
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div className={`h-full ${barCls}`} style={{ width: `${pct}%` }} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-foreground">{b.formattedQty} · Free: {formatQty(b.freeAvailableBaseQty)} · {b.stockBucket}</span>
                <span className="font-mono text-muted-foreground">
                  MRP {formatRs(b.printedMrpPrice)}{b.clearanceRate ? ` · Clearance ${formatRs(b.clearanceRate)}` : ""}{b.expiryDate ? ` · Exp ${b.expiryDate}` : ""}
                </span>
              </div>

              {b.expiryTier === "SHORT" && b.stockBucket === "SALEABLE" && canEditClearance && (
                <BatchClearanceEditor batchId={b.batchId} currentRate={b.clearanceRate} busy={busy} onSave={onUpdateClearanceRate} />
              )}

              {b.expiryTier === "EXPIRED" && b.stockBucket === "SALEABLE" && canManage && (
                <div className="pt-1">
                  <button type="button" disabled={busy} onClick={() => void onBlockExpiredBatch(b.batchId)} className="rounded-lg border border-destructive-border bg-destructive-subtle px-3 py-1 text-[11px] font-semibold text-destructive hover:opacity-90">
                    Move to Quarantine
                  </button>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

function UnitsAndPricingPanel({
  product,
  canManage,
  canViewFloor,
  canViewWholesale,
  busy,
  onSaveUomOrPrice,
  onDeleteUom,
  onError,
}: {
  product: StorefrontProductDto;
  canManage: boolean;
  canViewFloor: boolean;
  canViewWholesale: boolean;
  busy: boolean;
  onSaveUomOrPrice: (payload: Record<string, unknown>, label: string) => Promise<{ ok: boolean; error?: string }>;
  onDeleteUom: (uomId: string) => Promise<void>;
  onError: (msg: string | null) => void;
}): ReactElement {
  const [uomName, setUomName] = useState<UomLevel>("MASTER_CARTON");
  const [convQty, setConvQty] = useState("12");
  const [uomBarcode, setUomBarcode] = useState("");
  const [buyerTier, setBuyerTier] = useState<BuyerTier>("END_USER_MRP");
  const [priceUom, setPriceUom] = useState<UomLevel>(() => product.baseUom);
  const [stdPrice, setStdPrice] = useState(() => product.retailMrpPrice ?? "100.00");
  const [floorPrice, setFloorPrice] = useState(() => product.retailMrpPrice ?? "0.00");
  const tierOptions = canViewWholesale ? BUYER_TIER_OPTIONS : BUYER_TIER_OPTIONS.slice(0, 2);

  async function submitUom(): Promise<void> {
    const res = validateSchema(uomSaveSchema, { productId: product.id, uomName, conversionToBaseQty: convQty, barcodeEanUpc: uomBarcode });
    if (!res.ok) { onError(res.firstError); return; }
    onError(null);
    const saved = await onSaveUomOrPrice({ kind: "UOM", ...res.data }, `Saved ${uomName} conversion`);
    if (saved.ok) setUomBarcode("");
  }

  async function submitTier(): Promise<void> {
    const res = validateSchema(priceRuleSaveSchema, { productId: product.id, buyerTier, uomName: priceUom, standardTierUnitPrice: stdPrice, minSellingFloorPrice: floorPrice, isActive: true });
    if (!res.ok) { onError(res.firstError); return; }
    onError(null);
    await onSaveUomOrPrice({ kind: "PRICE_TIER", ...res.data }, `Updated ${buyerTier} rate`);
  }

  return (
    <div className="space-y-5 text-xs">
      <div className="space-y-2.5 rounded-2xl border border-border-subtle bg-background/50 p-4">
        <div className="font-bold text-foreground">Pack Units &amp; Barcodes</div>
        {product.uoms.map((u) => (
          <div key={u.id} className="flex items-center justify-between rounded-xl border border-border-subtle bg-card px-3 py-2">
            <div><span className="font-semibold">{u.uomName}</span> = <span className="font-mono">{u.conversionToBaseQty} {product.baseUom}</span>{u.barcodeEanUpc && <span className="ml-2 font-mono text-muted-foreground">[{u.barcodeEanUpc}]</span>}</div>
            {u.isBaseLocked ? <span className="text-[10px] font-semibold text-muted-foreground">BASE</span> : canManage && (
              <button type="button" disabled={busy} onClick={() => void onDeleteUom(u.id)} className="font-semibold text-destructive hover:underline">Remove</button>
            )}
          </div>
        ))}
        {canManage && (
          <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-4">
            <select aria-label="Unit level" value={uomName} onChange={(e) => setUomName(e.target.value as UomLevel)} className="rounded-xl border border-input bg-input-background px-2.5 py-2">{UOM_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            <input aria-label="Conversion qty" type="number" step="0.0001" value={convQty} onChange={(e) => setConvQty(e.target.value)} placeholder="Qty in Base" className="rounded-xl border border-input bg-input-background px-2.5 py-2 font-mono" />
            <input aria-label="Pack barcode" value={uomBarcode} onChange={(e) => setUomBarcode(e.target.value)} placeholder="Barcode" className="rounded-xl border border-input bg-input-background px-2.5 py-2 font-mono" />
            <button type="button" disabled={busy} onClick={() => void submitUom()} className="rounded-xl bg-primary px-3 py-2 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">+ Add Unit</button>
          </div>
        )}
      </div>

      <div className="space-y-2.5 rounded-2xl border border-border-subtle bg-background/50 p-4">
        <div className="font-bold text-foreground">Multi-Tier Price Rules</div>
        {product.priceRules.length === 0 ? <p className="text-muted-foreground">No price rules set yet.</p> : product.priceRules.map((r) => (
          <div key={r.id} className="flex items-center justify-between rounded-xl border border-border-subtle bg-card px-3 py-2 font-mono">
            <span>{r.buyerTier} ({r.uomName})</span>
            <span>Std {formatRs(r.standardTierUnitPrice)}{canViewFloor && r.minSellingFloorPrice ? ` · Floor ${formatRs(r.minSellingFloorPrice)}` : ""}</span>
          </div>
        ))}
        {canViewFloor && (
          <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-5">
            <select aria-label="Buyer tier" value={buyerTier} onChange={(e) => setBuyerTier(e.target.value as BuyerTier)} className="rounded-xl border border-input bg-input-background px-2 py-2">{tierOptions.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
            <select aria-label="Price unit" value={priceUom} onChange={(e) => setPriceUom(e.target.value as UomLevel)} className="rounded-xl border border-input bg-input-background px-2 py-2">{UOM_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.value}</option>)}</select>
            <input aria-label="Standard price" type="number" step="0.01" value={stdPrice} onChange={(e) => setStdPrice(e.target.value)} className="rounded-xl border border-input bg-input-background px-2 py-2 font-mono" />
            <input aria-label="Floor MSP" type="number" step="0.01" value={floorPrice} onChange={(e) => setFloorPrice(e.target.value)} className="rounded-xl border border-input bg-input-background px-2 py-2 font-mono" />
            <button type="button" disabled={busy} onClick={() => void submitTier()} className="rounded-xl bg-primary px-3 py-2 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">Save</button>
          </div>
        )}
      </div>
    </div>
  );
}

function QuickViewSummaryHeader({
  product,
  canManage,
  canViewCost,
  canViewWholesale,
  onClose,
  onEditProduct,
  onReceiveBatch,
}: {
  product: StorefrontProductDto;
  canManage: boolean;
  canViewCost: boolean;
  canViewWholesale: boolean;
  onClose: () => void;
  onEditProduct: (p: StorefrontProductDto) => void;
  onReceiveBatch: (p: StorefrontProductDto) => void;
}): ReactElement {
  return (
    <>
      <div className="flex items-start justify-between gap-4 border-b border-border-subtle pb-5">
        <div className="flex items-start gap-4">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border-subtle bg-background">
            {product.imageUrl ? (
              <Image unoptimized src={buildMediaViewUrl(product.imageUrl)} alt={product.productName} fill className="object-contain p-2" />
            ) : (
              <span className="font-mono text-sm font-bold text-muted-foreground">{product.skuCode.slice(-4)}</span>
            )}
          </div>
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {[product.brandDivisionName, product.categoryName].filter(Boolean).join(" · ") || "Catalog"}
            </div>
            <h2 className="text-lg font-bold text-foreground">{product.productName}</h2>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
              <span className="rounded-md bg-muted px-2 py-0.5">{product.skuCode}</span>
              {product.primaryBarcode && <span>Barcode: {product.primaryBarcode}</span>}
              <span className={`rounded-full px-2 py-0.5 font-sans text-[11px] font-semibold ${product.isActive ? "bg-success-subtle text-success" : "bg-muted text-muted-foreground"}`}>
                {product.isActive ? "Active" : "Draft"}
              </span>
            </div>
          </div>
        </div>
        <button type="button" onClick={onClose} className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold hover:bg-card-subtle">Close</button>
      </div>

      <div className="my-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-background/60 p-4">
        <div className="flex flex-wrap gap-6 tabular-nums">
          <div><div className="text-[11px] font-medium text-muted-foreground">Retail Price (MRP)</div><div className="text-base font-bold text-foreground">{product.retailMrpPrice ? formatRs(product.retailMrpPrice) : "Not set"}</div></div>
          {canViewWholesale && <div><div className="text-[11px] font-medium text-muted-foreground">Wholesale</div><div className="text-base font-bold text-foreground">{product.wholesalePrice ? formatRs(product.wholesalePrice) : "—"}</div></div>}
          {canViewCost && <div><div className="text-[11px] font-medium text-muted-foreground">Last Cost</div><div className="text-base font-bold text-muted-foreground">{product.landedCost ? formatRs(product.landedCost) : "—"}</div></div>}
          <div><div className="text-[11px] font-medium text-muted-foreground">Total Ready Stock</div><div className="text-base font-bold text-success">{product.formattedStock}</div></div>
        </div>
        {canManage && (
          <div className="flex gap-2">
            <button type="button" onClick={() => onEditProduct(product)} className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold hover:bg-card-subtle">Edit</button>
            <button type="button" onClick={() => onReceiveBatch(product)} className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover">+ Receive Batch</button>
          </div>
        )}
      </div>
    </>
  );
}

export function ProductQuickViewDrawer({
  product,
  canManage,
  canViewCost,
  canViewFloor,
  canViewWholesale,
  busy,
  onClose,
  onEditProduct,
  onReceiveBatch,
  onBlockExpiredBatch,
  onUpdateClearanceRate,
  onSaveUomOrPrice,
  onDeleteUom,
}: ProductQuickViewDrawerProps): ReactElement | null {
  const [drawerTab, setDrawerTab] = useState<"BATCHES" | "PRICING">("BATCHES");
  const [formErr, setFormErr] = useState<string | null>(null);

  if (!product) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Close product quick view" onClick={() => { if (!busy) onClose(); }} className="absolute inset-0 cursor-default bg-foreground/35" />
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col overflow-y-auto rounded-l-2xl border-s border-border bg-card p-6 text-card-foreground shadow-2xl">
        <QuickViewSummaryHeader product={product} canManage={canManage} canViewCost={canViewCost} canViewWholesale={canViewWholesale} onClose={onClose} onEditProduct={onEditProduct} onReceiveBatch={onReceiveBatch} />

        <div className="mb-4 flex gap-2 rounded-xl bg-background/80 p-1 text-xs font-semibold">
          <button type="button" onClick={() => setDrawerTab("BATCHES")} className={`flex-1 rounded-lg py-2 transition ${drawerTab === "BATCHES" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>Supply Batches ({product.batches.length})</button>
          <button type="button" onClick={() => setDrawerTab("PRICING")} className={`flex-1 rounded-lg py-2 transition ${drawerTab === "PRICING" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>Pack Sizes &amp; Tier Pricing</button>
        </div>

        {formErr && <div role="alert" className="mb-3 rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2 text-xs font-semibold text-destructive">{formErr}</div>}

        {drawerTab === "BATCHES" ? (
          <BatchLotsPanel product={product} canManage={canManage} canEditClearance={canViewFloor && canViewWholesale} busy={busy} onBlockExpiredBatch={onBlockExpiredBatch} onUpdateClearanceRate={onUpdateClearanceRate} />
        ) : (
          <UnitsAndPricingPanel product={product} canManage={canManage} canViewFloor={canViewFloor} canViewWholesale={canViewWholesale} busy={busy} onSaveUomOrPrice={onSaveUomOrPrice} onDeleteUom={onDeleteUom} onError={setFormErr} />
        )}
      </div>
    </div>
  );
}
