"use client";

import { useState, type ReactElement } from "react";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";
import { classifyBatchExpiry, formatExpiryBadge } from "@/lib/company/inventory/expiry-helpers";
import { batchReceiveSchema, validateSchema } from "@/lib/company/inventory/inventory-schemas";
import type {
  ExpiryTier,
  StockOwnershipType,
  StorefrontProductDto,
  StorefrontWarehouseDto,
  UomLevel,
  WarehouseType,
} from "@/lib/company/inventory/inventory-types";
import { EXPIRY_PILL_STYLES } from "./inventory-format";
import { WAREHOUSE_TYPE_OPTIONS, type WarehouseDraftInput } from "./WarehouseCreateModal";

interface ReceiveBatchDrawerProps {
  open: boolean;
  preselectedProductId: string | null;
  products: StorefrontProductDto[];
  warehouses: StorefrontWarehouseDto[];
  suppliers: Array<{ id: string; supplierCode: string; supplierName: string }>;
  canViewCost: boolean;
  canViewFloor: boolean;
  canViewWholesale: boolean;
  busy: boolean;
  onClose: () => void;
  onQuickCreateWarehouse: (input: WarehouseDraftInput) => Promise<{ ok: boolean; error?: string }>;
  onSubmit: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}

interface BatchDraft {
  warehouseId: string;
  binId: string;
  productId: string;
  batchLotNumber: string;
  uomName: UomLevel;
  enteredQty: string;
  manufacturingDate: string;
  expiryDate: string;
  ownershipType: StockOwnershipType;
  intakeMode: "SUPPLIER_PURCHASE" | "OPENING_STOCK";
  ownerSupplierId: string;
  purchaseUnitCost: string;
  landedUnitCost: string;
  printedMrpPrice: string;
  clearanceRate: string;
  shortExpiryDecision: "NORMAL" | "ACCEPT_SALEABLE" | "HOLD_QUARANTINE";
}

function makeSuggestedLot(): string {
  return `LOT-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function Err({ msg }: { msg?: string }): ReactElement | null {
  return msg ? <p className="mt-1 text-xs font-medium text-destructive">{msg}</p> : null;
}

function QuickWarehouseCard({
  busy,
  onQuickCreateWarehouse,
}: {
  busy: boolean;
  onQuickCreateWarehouse: (input: WarehouseDraftInput) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement {
  const [whName, setWhName] = useState("Main Godown");
  const [whType, setWhType] = useState<WarehouseType>("MAIN_GODOWN");
  const [plate, setPlate] = useState("");
  return (
    <div className="space-y-3 rounded-2xl border border-border-subtle bg-background/60 p-5 text-sm">
      <p className="font-semibold text-foreground">Create your first warehouse before adding stock lots:</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input aria-label="Warehouse Name" value={whName} onChange={(e) => setWhName(e.target.value)} className="rounded-xl border border-input bg-input-background px-3.5 py-2.5 text-sm" />
        <select aria-label="Warehouse Type" value={whType} onChange={(e) => setWhType(e.target.value as WarehouseType)} className="rounded-xl border border-input bg-input-background px-3.5 py-2.5 text-sm">
          {WAREHOUSE_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      {whType === "VAN_VEHICLE" && (
        <input aria-label="Vehicle Plate" value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="Vehicle Plate # (optional)" className="w-full rounded-xl border border-input bg-input-background px-3.5 py-2 font-mono text-sm" />
      )}
      <button
        type="button"
        disabled={busy || !whName.trim()}
        onClick={() => void onQuickCreateWarehouse({ warehouseName: whName.trim(), warehouseType: whType, vehiclePlateNumber: whType === "VAN_VEHICLE" ? plate.trim() || null : null })}
        className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover disabled:opacity-50"
      >
        Create Warehouse
      </button>
    </div>
  );
}

function ExpiryPreviewBanner({
  expiryMeta,
  policyDays,
  decision,
  errMsg,
  onSelectDecision,
}: {
  expiryMeta: { expiryTier: ExpiryTier; daysUntilExpiry: number | null };
  policyDays: number;
  decision: "NORMAL" | "ACCEPT_SALEABLE" | "HOLD_QUARANTINE";
  errMsg?: string;
  onSelectDecision: (d: "ACCEPT_SALEABLE" | "HOLD_QUARANTINE") => void;
}): ReactElement {
  return (
    <div className={`rounded-2xl border p-3.5 text-xs font-semibold ${EXPIRY_PILL_STYLES[expiryMeta.expiryTier]}`}>
      <div>{formatExpiryBadge(expiryMeta.expiryTier, expiryMeta.daysUntilExpiry)} · Policy: {policyDays}d</div>
      {expiryMeta.expiryTier === "SHORT" && (
        <div className="mt-2.5 flex flex-wrap gap-4 text-foreground">
          <label className="flex items-center gap-1.5"><input type="radio" name="sf-short" checked={decision === "ACCEPT_SALEABLE"} onChange={() => onSelectDecision("ACCEPT_SALEABLE")} />Accept Saleable (FEFO 1st)</label>
          <label className="flex items-center gap-1.5"><input type="radio" name="sf-short" checked={decision === "HOLD_QUARANTINE"} onChange={() => onSelectDecision("HOLD_QUARANTINE")} />Hold in Quarantine</label>
        </div>
      )}
      <Err msg={errMsg} />
    </div>
  );
}

function validateBatchPayload(
  draft: BatchDraft,
  activeWhId: string,
  activeProd: StorefrontProductDto | null,
  expiryMeta: { expiryTier: ExpiryTier } | null
): { ok: true; payload: Record<string, unknown> } | { ok: false; fieldErrors: Record<string, string>; firstError: string } {
  const res = validateSchema(batchReceiveSchema, { ...draft, warehouseId: activeWhId, binId: draft.binId || null, ownerSupplierId: draft.ownerSupplierId || null });
  if (!res.ok) return res;
  if (activeProd?.trackBatchAndExpiry && !res.data.expiryDate) {
    const msg = "Expiry Date is required because this product tracks expiry.";
    return { ok: false, fieldErrors: { expiryDate: msg }, firstError: msg };
  }
  if (expiryMeta?.expiryTier === "SHORT" && draft.shortExpiryDecision === "NORMAL") {
    const msg = "Select Accept into Saleable (FEFO 1st) or Hold in Quarantine for this Short-Expiry supply.";
    return { ok: false, fieldErrors: { shortExpiryDecision: msg }, firstError: msg };
  }
  return { ok: true, payload: { ...res.data, stockBucket: expiryMeta?.expiryTier === "EXPIRED" ? "QUARANTINE_INSPECTION" : "SALEABLE" } };
}

function BatchFormFields({
  draft,
  activeWhId,
  products,
  warehouses,
  suppliers,
  activeProd,
  canViewCost,
  canViewFloor,
  canViewWholesale,
  fieldErrors,
  expiryMeta,
  patch,
  onSelectProduct,
}: {
  draft: BatchDraft;
  activeWhId: string;
  products: StorefrontProductDto[];
  warehouses: StorefrontWarehouseDto[];
  suppliers: Array<{ id: string; supplierCode: string; supplierName: string }>;
  activeProd: StorefrontProductDto | null;
  canViewCost: boolean;
  canViewFloor: boolean;
  canViewWholesale: boolean;
  fieldErrors: Record<string, string>;
  expiryMeta: { expiryTier: ExpiryTier; daysUntilExpiry: number | null } | null;
  patch: <K extends keyof BatchDraft>(k: K, val: BatchDraft[K]) => void;
  onSelectProduct: (id: string) => void;
}): ReactElement {
  const activeWh = warehouses.find((w) => w.id === activeWhId) ?? null;
  const uomOpts = activeProd?.uoms.length ? activeProd.uoms : [{ uomName: activeProd?.baseUom ?? ("PIECE" as UomLevel) }];
  const cls = (k: string): string => `w-full rounded-xl border bg-input-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/25 ${fieldErrors[k] ? "border-destructive" : "border-input"}`;

  const baseLabel = activeProd?.baseUom ?? "PIECE";

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="rb-prod" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Product *</label>
          <select id="rb-prod" value={draft.productId} onChange={(e) => onSelectProduct(e.target.value)} className={cls("productId")}>
            <option value="">Select product...</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.skuCode} — {p.productName}</option>)}
          </select>
          <Err msg={fieldErrors.productId} />
        </div>
        <div>
          <label htmlFor="rb-wh" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Warehouse *</label>
          <select id="rb-wh" value={activeWhId} onChange={(e) => { patch("warehouseId", e.target.value); patch("binId", ""); }} className={cls("warehouseId")}>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.warehouseName} ({w.warehouseType.replace(/_/g, " ")})</option>)}
          </select>
          <Err msg={fieldErrors.warehouseId} />
        </div>
        <div>
          <label htmlFor="rb-bin" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Storage Bin (Optional)</label>
          <select id="rb-bin" value={draft.binId} onChange={(e) => patch("binId", e.target.value)} className={cls("binId")}>
            <option value="">General Warehouse Floor</option>
            {(activeWh?.bins ?? []).map((b) => <option key={b.id} value={b.id}>{b.binCode} ({b.zoneCode})</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="rb-lot" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Batch / Lot # *</label>
          <div className="flex gap-2">
            <input id="rb-lot" value={draft.batchLotNumber} onChange={(e) => patch("batchLotNumber", e.target.value)} className={`${cls("batchLotNumber")} font-mono`} />
            <button type="button" onClick={() => patch("batchLotNumber", makeSuggestedLot())} className="shrink-0 rounded-xl border border-border bg-background px-3 text-xs font-semibold hover:bg-card-subtle">Auto</button>
          </div>
          <Err msg={fieldErrors.batchLotNumber} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label htmlFor="rb-qty" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Quantity *</label><input id="rb-qty" type="number" inputMode="decimal" min="0.0001" step="0.0001" value={draft.enteredQty} onChange={(e) => patch("enteredQty", e.target.value)} className={`${cls("enteredQty")} font-mono`} /><Err msg={fieldErrors.enteredQty} /></div>
          <div><label htmlFor="rb-uom" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Unit</label><select id="rb-uom" value={draft.uomName} onChange={(e) => patch("uomName", e.target.value as UomLevel)} className={cls("uomName")}>{uomOpts.map((u) => <option key={u.uomName} value={u.uomName}>{u.uomName}</option>)}</select></div>
        </div>
        <div><label htmlFor="rb-mfg" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Mfg Date (Optional)</label><input id="rb-mfg" type="date" value={draft.manufacturingDate} onChange={(e) => patch("manufacturingDate", e.target.value)} className={`${cls("manufacturingDate")} font-mono`} /><Err msg={fieldErrors.manufacturingDate} /></div>
        <div><label htmlFor="rb-exp" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Expiry Date {activeProd?.trackBatchAndExpiry ? "*" : "(Optional)"}</label><input id="rb-exp" type="date" value={draft.expiryDate} onChange={(e) => { patch("expiryDate", e.target.value); patch("shortExpiryDecision", "NORMAL"); }} className={`${cls("expiryDate")} font-mono`} /><Err msg={fieldErrors.expiryDate} /></div>
      </div>

      {expiryMeta && <ExpiryPreviewBanner expiryMeta={expiryMeta} policyDays={activeProd?.minShelfLifePolicyDays ?? 90} decision={draft.shortExpiryDecision} errMsg={fieldErrors.shortExpiryDecision} onSelectDecision={(d) => patch("shortExpiryDecision", d)} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div><label htmlFor="rb-mrp" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Batch MRP / {baseLabel} (Rs.) *</label><input id="rb-mrp" type="number" inputMode="decimal" min={0} step="0.01" value={draft.printedMrpPrice} onChange={(e) => patch("printedMrpPrice", e.target.value)} className={`${cls("printedMrpPrice")} font-mono`} /><Err msg={fieldErrors.printedMrpPrice} /></div>
        {canViewCost && <div><label htmlFor="rb-cost" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Landed Cost / {baseLabel} (Rs.)</label><input id="rb-cost" type="number" inputMode="decimal" min={0} step="0.0001" value={draft.landedUnitCost} onChange={(e) => { patch("landedUnitCost", e.target.value); patch("purchaseUnitCost", e.target.value); }} className={`${cls("landedUnitCost")} font-mono`} /><Err msg={fieldErrors.landedUnitCost} /></div>}
        {canViewFloor && canViewWholesale && <div><label htmlFor="rb-clr" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Short-Expiry Clearance Rate (Rs., Opt)</label><input id="rb-clr" type="number" inputMode="decimal" min={0} step="0.01" value={draft.clearanceRate} onChange={(e) => patch("clearanceRate", e.target.value)} placeholder="Clearance discount rate" className={`${cls("clearanceRate")} font-mono`} /><Err msg={fieldErrors.clearanceRate} /></div>}
        <div><label htmlFor="rb-own" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Stock Ownership Pool</label><select id="rb-own" value={draft.ownershipType} onChange={(e) => patch("ownershipType", e.target.value as StockOwnershipType)} className={cls("ownershipType")}><option value="DISTRIBUTOR_OWN">Distributor Own Stock</option><option value="COMPANY_DEPOT_CONSIGNMENT">Company Depot Consignment</option></select></div>
        {draft.ownershipType === "DISTRIBUTOR_OWN" && (
          <div><label htmlFor="rb-intake" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Intake Accounting Mode</label><select id="rb-intake" value={draft.intakeMode} onChange={(e) => patch("intakeMode", e.target.value as BatchDraft["intakeMode"])} className={cls("intakeMode")}><option value="SUPPLIER_PURCHASE">Supplier Purchase (AP Khata)</option><option value="OPENING_STOCK">Opening / Initial Stock (Equity)</option></select></div>
        )}
        {(draft.ownershipType === "COMPANY_DEPOT_CONSIGNMENT" || draft.intakeMode === "SUPPLIER_PURCHASE") && (
          <div className="sm:col-span-2"><label htmlFor="rb-sup" className="mb-1.5 block text-xs font-semibold text-muted-foreground">{draft.ownershipType === "COMPANY_DEPOT_CONSIGNMENT" ? "Principal Supplier *" : "Supplier (AP Credit) *"}</label><select id="rb-sup" value={draft.ownerSupplierId} onChange={(e) => patch("ownerSupplierId", e.target.value)} className={cls("ownerSupplierId")}><option value="">Select supplier...</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.supplierName}</option>)}</select><Err msg={fieldErrors.ownerSupplierId} /></div>
        )}
      </div>
    </>
  );
}

export function ReceiveBatchDrawer({
  open,
  preselectedProductId,
  products,
  warehouses,
  suppliers,
  canViewCost,
  canViewFloor,
  canViewWholesale,
  busy,
  onClose,
  onQuickCreateWarehouse,
  onSubmit,
}: ReceiveBatchDrawerProps): ReactElement | null {
  const firstProd = products.find((p) => p.id === preselectedProductId) ?? products[0] ?? null;
  const [draft, setDraft] = useState<BatchDraft>(() => ({
    warehouseId: warehouses[0]?.id ?? "",
    binId: "",
    productId: firstProd?.id ?? "",
    batchLotNumber: makeSuggestedLot(),
    uomName: firstProd?.baseUom ?? "PIECE",
    enteredQty: "10",
    manufacturingDate: "",
    expiryDate: "",
    ownershipType: "DISTRIBUTOR_OWN",
    intakeMode: "SUPPLIER_PURCHASE",
    ownerSupplierId: suppliers[0]?.id ?? "",
    purchaseUnitCost: firstProd?.landedCost ?? "0.00",
    landedUnitCost: firstProd?.landedCost ?? "0.00",
    printedMrpPrice: firstProd?.retailMrpPrice ?? "0.00",
    clearanceRate: "",
    shortExpiryDecision: "NORMAL",
  }));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  if (!open) return null;

  const activeWhId = draft.warehouseId || warehouses[0]?.id || "";
  const activeProd = products.find((p) => p.id === draft.productId) ?? null;
  const expiryMeta = draft.expiryDate ? classifyBatchExpiry(draft.expiryDate, activeProd?.minShelfLifePolicyDays ?? 90) : null;

  function patch<K extends keyof BatchDraft>(k: K, val: BatchDraft[K]): void {
    setDraft((prev) => ({ ...prev, [k]: val }));
    if (fieldErrors[k]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[k];
        return next;
      });
    }
  }

  function handleSelectProduct(nextId: string): void {
    const p = products.find((x) => x.id === nextId);
    setDraft((prev) => ({ ...prev, productId: nextId, uomName: p?.baseUom ?? prev.uomName, printedMrpPrice: p?.retailMrpPrice ?? prev.printedMrpPrice, landedUnitCost: p?.landedCost ?? prev.landedUnitCost, purchaseUnitCost: p?.landedCost ?? prev.purchaseUnitCost }));
  }

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const check = validateBatchPayload(draft, activeWhId, activeProd, expiryMeta);
    if (!check.ok) { setFieldErrors(check.fieldErrors); setBannerErr(check.firstError); return; }
    setFieldErrors({}); setBannerErr(null);
    const saved = await onSubmit(check.payload);
    if (!saved.ok && saved.error) {
      setBannerErr(saved.error);
      if (saved.error.toLowerCase().includes("lot")) setFieldErrors({ batchLotNumber: saved.error });
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      title="Receive Supply Batch"
      subtitle="Log short-expiry or long-expiry lots cleanly under automatic FEFO selling order."
      onClose={onClose}
      closeDisabled={busy}
      mobileFullScreen
      desktopWidthClass="md:max-w-xl"
    >
      {warehouses.length === 0 ? (
        <ResponsiveSheetBody>
          <QuickWarehouseCard busy={busy} onQuickCreateWarehouse={onQuickCreateWarehouse} />
        </ResponsiveSheetBody>
      ) : (
        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ResponsiveSheetBody className="space-y-5">
            {bannerErr && <div role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-2.5 text-xs font-semibold text-destructive">{bannerErr}</div>}
            <BatchFormFields draft={draft} activeWhId={activeWhId} products={products} warehouses={warehouses} suppliers={suppliers} activeProd={activeProd} canViewCost={canViewCost} canViewFloor={canViewFloor} canViewWholesale={canViewWholesale} fieldErrors={fieldErrors} expiryMeta={expiryMeta} patch={patch} onSelectProduct={handleSelectProduct} />
          </ResponsiveSheetBody>
          <ResponsiveSheetFooter>
            <button type="button" disabled={busy} onClick={onClose} className="min-h-11 md:min-h-9 rounded-xl border border-border bg-background px-4 text-xs font-semibold hover:bg-card-subtle">Cancel</button>
            <button type="submit" disabled={busy || !draft.productId} className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover disabled:opacity-50">{busy ? "Saving..." : "Save Supply Batch"}</button>
          </ResponsiveSheetFooter>
        </form>
      )}
    </ResponsiveSheet>
  );
}
