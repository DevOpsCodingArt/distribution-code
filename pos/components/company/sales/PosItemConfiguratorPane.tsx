"use client";

import { useState, type ReactElement } from "react";
import type { SalesCatalogProductDto, UomLevel } from "@/lib/company/sales/sales-types";
import { shortUomLabel } from "@/lib/core-engine/uom-engine";
import { type CartItemDraft, formatQty, formatRs } from "./sales-format";
import { SalesIcon } from "./SalesIcons";

function UomRadioList({
  product,
  selectedUom,
  baseRate,
  onPickUom,
}: {
  product: SalesCatalogProductDto;
  selectedUom: UomLevel;
  baseRate: number;
  onPickUom: (uom: UomLevel) => void;
}): ReactElement {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Pack / Unit</p>
      <div className="space-y-1">
        {product.uoms.map((u) => {
          const factor = Number(u.conversionToBaseQty);
          const active = selectedUom === u.uomName;
          return (
            <button
              key={u.uomName}
              type="button"
              onClick={() => onPickUom(u.uomName)}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                active
                  ? "border-primary bg-primary-subtle/70 font-semibold text-foreground"
                  : "border-border-subtle bg-card text-muted-foreground hover:border-border hover:text-foreground"
              }`}
            >
              <span className="flex items-center gap-2">
                <span className={`flex h-3.5 w-3.5 items-center justify-center rounded-full border ${active ? "border-primary bg-primary" : "border-border-strong"}`}>
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />}
                </span>
                <span>{shortUomLabel(u.uomName)}</span>
                {factor > 1 && <span className="font-mono text-[10px] text-muted-foreground">×{factor}</span>}
              </span>
              <span className="font-mono font-bold tabular-nums text-foreground">{formatRs(baseRate * factor)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function B2bRateConfigurator({
  product,
  rateStr,
  useClearance,
  belowFloor,
  onRateChange,
  onToggleClearance,
}: {
  product: SalesCatalogProductDto;
  rateStr: string;
  useClearance: boolean;
  belowFloor: boolean;
  onRateChange: (val: string) => void;
  onToggleClearance: (checked: boolean) => void;
}): ReactElement {
  return (
    <div className="space-y-2.5 border-t border-border-subtle pt-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Rate Options</p>
        <span className="font-mono text-[10px] text-muted-foreground">MRP {formatRs(product.mrpPrice)}</span>
      </div>

      {product.clearancePrice && (
        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-warning-border bg-warning-subtle/60 px-3 py-2 text-xs">
          <span className="flex items-center gap-2 font-semibold text-warning">
            <input type="checkbox" checked={useClearance} onChange={(e) => onToggleClearance(e.target.checked)} className="accent-primary" />
            Clearance Batch Rate
          </span>
          <span className="font-mono font-bold text-warning">{formatRs(product.clearancePrice)}</span>
        </label>
      )}

      <div>
        <label htmlFor="cfg-rate" className="block text-[11px] font-medium text-muted-foreground">
          Negotiated Base Unit Rate (Rs.)
        </label>
        <input
          id="cfg-rate"
          type="number"
          step="0.01"
          min="0.01"
          value={rateStr}
          onChange={(e) => onRateChange(e.target.value)}
          className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
        />
        {product.floorPrice && (
          <p className={`mt-1 font-mono text-[10px] font-semibold ${belowFloor ? "text-destructive" : "text-success"}`}>
            {belowFloor ? `Below Floor MSP (${formatRs(product.floorPrice)}) — Manager PIN needed` : `Floor MSP: ${formatRs(product.floorPrice)} · Safe`}
          </p>
        )}
      </div>
    </div>
  );
}

function computeOptionCalc(product: SalesCatalogProductDto, uom: UomLevel, qty: number, rateStr: string, isWalkIn: boolean) {
  const activeUom = product.uoms.find((u) => u.uomName === uom) ?? product.uoms[0];
  const factor = Number(activeUom?.conversionToBaseQty ?? "1");
  const effectiveRate = isWalkIn ? Number(product.tierUnitPrice) : Math.max(0.01, Number(rateStr) || Number(product.tierUnitPrice));
  const floorNum = product.floorPrice ? Number(product.floorPrice) : null;
  const readyNum = Number(product.readyBaseQty);
  const totalBase = qty * factor;
  return {
    uomName: activeUom?.uomName ?? product.baseUom,
    factor,
    effectiveRate,
    floorNum,
    belowFloor: !isWalkIn && floorNum !== null && effectiveRate < floorNum,
    readyNum,
    lockedNum: Number(product.lockedBaseQty),
    totalBase,
    exceedsStock: totalBase > readyNum,
    lineTotal: effectiveRate * totalBase,
  };
}

function ConfiguratorFooter({
  lineTotal,
  qty,
  isUpdate,
  onStep,
  onApply,
}: {
  lineTotal: number;
  qty: number;
  isUpdate: boolean;
  onStep: (delta: number) => void;
  onApply: () => void;
}): ReactElement {
  return (
    <div className="space-y-3 border-t border-border-subtle bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Line Total</p>
          <p className="font-mono text-lg font-bold tabular-nums text-foreground">{formatRs(lineTotal)}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Decrease quantity" onClick={() => onStep(-1)} className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-foreground hover:bg-card-subtle">
            <SalesIcon name="minus" className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[1.75rem] text-center font-mono text-sm font-bold text-foreground">{qty}</span>
          <button type="button" aria-label="Increase quantity" onClick={() => onStep(1)} className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-foreground hover:bg-card-subtle">
            <SalesIcon name="plus" className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <button type="button" onClick={onApply} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground shadow-sm transition hover:bg-primary-hover">
        <SalesIcon name={isUpdate ? "check" : "plus"} className="h-3.5 w-3.5" />
        {isUpdate ? "Update Line on Check" : "Add to Bill"}
      </button>
    </div>
  );
}

export function PosItemConfiguratorPane({
  product,
  existingLine,
  isWalkIn,
  onApplyLine,
}: {
  product: SalesCatalogProductDto | null;
  existingLine: CartItemDraft | null;
  isWalkIn: boolean;
  onApplyLine: (draft: CartItemDraft) => void;
}): ReactElement {
  const [uom, setUom] = useState<UomLevel>(() => existingLine?.orderedUom ?? product?.baseUom ?? "PIECE");
  const [qty, setQty] = useState<number>(() => existingLine?.orderedQty ?? 1);
  const [rateStr, setRateStr] = useState<string>(() =>
    existingLine ? existingLine.negotiatedUnitPrice.toFixed(2) : Number(product?.tierUnitPrice ?? "0").toFixed(2)
  );
  const [useClearance, setUseClearance] = useState<boolean>(() =>
    Boolean(product?.clearancePrice && existingLine && Math.abs(existingLine.negotiatedUnitPrice - Number(product.clearancePrice)) < 0.01)
  );

  if (!product) {
    return (
      <aside className="flex w-full shrink-0 flex-col items-center justify-center border-b border-border bg-card-subtle/30 p-6 text-center lg:w-[270px] lg:border-b-0 lg:border-r">
        <SalesIcon name="package" className="h-7 w-7 text-muted-foreground/60" />
        <p className="mt-2 text-xs font-semibold text-foreground">Select a Product</p>
        <p className="mt-1 text-[11px] text-muted-foreground">Pick any item from the stream to choose pack UOM, rate, and quantity.</p>
      </aside>
    );
  }

  const calc = computeOptionCalc(product, uom, qty, rateStr, isWalkIn);

  function handleToggleClearance(checked: boolean): void {
    setUseClearance(checked);
    if (checked && product?.clearancePrice) setRateStr(Number(product.clearancePrice).toFixed(2));
    else if (product) setRateStr(Number(product.tierUnitPrice).toFixed(2));
  }

  function handleApply(): void {
    if (!product) return;
    onApplyLine({
      productId: product.id,
      productName: product.productName,
      skuCode: product.skuCode,
      orderedUom: calc.uomName,
      uomFactor: calc.factor,
      orderedQty: qty,
      standardUnitPrice: Number(product.tierUnitPrice),
      negotiatedUnitPrice: calc.effectiveRate,
      floorPrice: calc.floorNum,
      readyBaseQty: calc.readyNum,
    });
  }

  return (
    <aside className="flex min-h-0 w-full shrink-0 flex-col border-b border-border bg-card-subtle/30 lg:w-[270px] lg:border-b-0 lg:border-r">
      <div className="border-b border-border-subtle px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        Order Options
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div>
          <h2 className="text-sm font-bold leading-snug text-foreground">{product.productName}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
            <span className={`inline-block h-1.5 w-1.5 rounded-full ${calc.readyNum > 0 ? "bg-success" : "bg-destructive"}`} />
            <span>{formatQty(calc.readyNum)} {shortUomLabel(product.baseUom)} ready</span>
            {calc.lockedNum > 0 && <span className="text-warning">· {formatQty(calc.lockedNum)} locked</span>}
          </p>
        </div>

        <UomRadioList product={product} selectedUom={calc.uomName} baseRate={calc.effectiveRate} onPickUom={setUom} />

        {!isWalkIn && (
          <B2bRateConfigurator product={product} rateStr={rateStr} useClearance={useClearance} belowFloor={calc.belowFloor} onRateChange={(val) => { setRateStr(val); setUseClearance(false); }} onToggleClearance={handleToggleClearance} />
        )}

        <div className="space-y-1 border-t border-border-subtle pt-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Price Breakdown</p>
          <p className="font-mono text-xs text-foreground">
            {qty} {shortUomLabel(calc.uomName)} × {calc.factor} = {calc.totalBase} base @ {formatRs(calc.effectiveRate)}
          </p>
          {calc.exceedsStock && (
            <p className="rounded-lg border border-warning-border bg-warning-subtle px-2.5 py-1.5 text-[11px] font-semibold text-warning">
              Exceeds ready stock ({formatQty(calc.readyNum)}). Lower qty or use POS Preempt.
            </p>
          )}
        </div>
      </div>

      <ConfiguratorFooter lineTotal={calc.lineTotal} qty={qty} isUpdate={Boolean(existingLine)} onStep={(d) => setQty((n) => Math.max(1, n + d))} onApply={handleApply} />
    </aside>
  );
}
