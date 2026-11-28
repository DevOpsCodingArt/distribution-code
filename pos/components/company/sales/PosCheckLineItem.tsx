"use client";

import type { ReactElement } from "react";
import type { UomLevel } from "@/lib/company/sales/sales-types";
import { shortUomLabel } from "@/lib/core-engine/uom-engine";
import {
  calcLinePricing,
  type CartItemDraft,
  type DiscountMode,
  formatQty,
  formatRs,
} from "./sales-format";
import { SalesIcon } from "./SalesIcons";

function LineInlineConfigurator({
  line,
  isWalkIn,
  canApplyDiscount,
  onUpdate,
}: {
  line: CartItemDraft;
  isWalkIn: boolean;
  canApplyDiscount: boolean;
  onUpdate: (patch: Partial<CartItemDraft>) => void;
}): ReactElement {
  const p = calcLinePricing(line);
  const belowFloor = !isWalkIn && line.floorPrice !== null && p.effectiveUnitRate < line.floorPrice - 0.0001;

  function handleSelectUom(uomName: UomLevel, factor: number): void {
    onUpdate({ orderedUom: uomName, uomFactor: factor });
  }

  function handleDiscMode(mode: DiscountMode): void {
    onUpdate({ discountType: mode, discountValue: mode === "NONE" ? "" : line.discountValue });
  }

  return (
    <div className="mt-2 space-y-2.5 rounded-xl border border-border-subtle bg-card-subtle/60 p-2.5 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-border-subtle pb-1.5">
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-muted-foreground">
          <SalesIcon name="lock" className="h-3 w-3 text-primary" />
          Base Rate: <strong className="text-foreground">{formatRs(line.standardUnitPrice)}</strong> (Locked)
        </span>
        <span className={`font-mono text-[10px] font-semibold ${p.exceedsStock ? "text-warning" : "text-muted-foreground"}`}>
          {formatQty(line.readyBaseQty)} ready{line.lockedBaseQty > 0 ? ` · ${formatQty(line.lockedBaseQty)} locked` : ""}
        </span>
      </div>

      {line.uoms.length > 1 && (
        <div className="space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Pack / Unit</p>
          <div className="flex flex-wrap gap-1">
            {line.uoms.map((u) => {
              const factor = Number(u.conversionToBaseQty);
              const active = line.orderedUom === u.uomName;
              return (
                <button
                  key={u.uomName}
                  type="button"
                  onClick={() => handleSelectUom(u.uomName, factor)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:border-primary/50"
                  }`}
                >
                  <span>{shortUomLabel(u.uomName)}</span>
                  {factor > 1 && <span className="font-mono opacity-80">×{factor}</span>}
                  <span className="font-mono opacity-90">{formatRs(line.standardUnitPrice * factor)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {canApplyDiscount && (
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Item Discount</p>
            {p.lineDiscount > 0 && (
              <span className="font-mono text-[10px] font-bold text-success">-{formatRs(p.lineDiscount)}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex shrink-0 rounded-lg border border-border bg-background p-0.5 text-[10px] font-bold">
              {(["NONE", "FLAT_RS", "PERCENT"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleDiscMode(m)}
                  className={`rounded-md px-2 py-1 transition ${
                    line.discountType === m
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m === "NONE" ? "Off" : m === "FLAT_RS" ? "Rs." : "%"}
                </button>
              ))}
            </div>

            {line.discountType !== "NONE" && (
              <input
                type="number"
                inputMode="decimal"
                min="0"
                max={line.discountType === "PERCENT" ? "99.99" : undefined}
                step="0.01"
                aria-label={`Discount for ${line.productName}`}
                value={line.discountValue}
                onChange={(e) => onUpdate({ discountValue: e.target.value })}
                placeholder={line.discountType === "PERCENT" ? "e.g. 5" : "e.g. 50"}
                className="min-h-10 md:min-h-0 min-w-0 flex-1 rounded-lg border border-input bg-input-background px-2.5 py-1 font-mono text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
              />
            )}
          </div>
        </div>
      )}

      {p.invalidDiscount && (
        <p className="rounded-lg border border-destructive-border bg-destructive-subtle px-2 py-1 text-[10px] font-semibold text-destructive">
          Item discount must be less than gross ({formatRs(p.lineGross)}).
        </p>
      )}
      {belowFloor && line.floorPrice !== null && (
        <p className="rounded-lg border border-warning-border bg-warning-subtle px-2 py-1 font-mono text-[10px] font-semibold text-warning">
          Net rate {formatRs(p.effectiveUnitRate)} below Floor MSP ({formatRs(line.floorPrice)}) — Manager PIN required.
        </p>
      )}
      {p.exceedsStock && (
        <p className="rounded-lg border border-warning-border bg-warning-subtle px-2 py-1 text-[10px] font-semibold text-warning">
          Requested {formatQty(p.baseUnits)} base exceeds ready stock ({formatQty(line.readyBaseQty)}).
        </p>
      )}
    </div>
  );
}

export function PosCheckLineItem({
  line,
  expanded,
  isWalkIn,
  canApplyDiscount = true,
  onToggleExpand,
  onUpdate,
  onRemove,
}: {
  line: CartItemDraft;
  expanded: boolean;
  isWalkIn: boolean;
  canApplyDiscount?: boolean;
  onToggleExpand: () => void;
  onUpdate: (patch: Partial<CartItemDraft>) => void;
  onRemove: () => void;
}): ReactElement {
  const p = calcLinePricing(line);
  const belowFloor = !isWalkIn && line.floorPrice !== null && p.effectiveUnitRate < line.floorPrice - 0.0001;

  function stepQty(delta: number): void {
    const next = Math.max(1, line.orderedQty + delta);
    onUpdate({ orderedQty: next });
  }

  return (
    <div
      className={`rounded-xl border p-2.5 transition ${
        expanded
          ? "border-primary/50 bg-primary-subtle/35 shadow-sm"
          : "border-border-subtle bg-background/70 hover:border-border"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={onToggleExpand} className="flex min-w-0 flex-1 items-start gap-1.5 text-left">
          <SalesIcon
            name="chevronDown"
            className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${expanded ? "rotate-180 text-primary" : ""}`}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold leading-snug text-receipt-ink">{line.productName}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
              <span>{shortUomLabel(line.orderedUom)}{line.uomFactor > 1 ? ` ×${line.uomFactor}` : ""}</span>
              <span>@ {formatRs(line.standardUnitPrice)}</span>
              {p.lineDiscount > 0 && (
                <span className="rounded bg-success-subtle px-1 font-bold text-success">
                  -{line.discountType === "PERCENT" ? `${line.discountValue || 0}%` : formatRs(p.lineDiscount)}
                </span>
              )}
              {belowFloor && <span className="rounded bg-warning-subtle px-1 font-bold text-warning">PIN</span>}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="text-right">
            {p.lineDiscount > 0 && (
              <p className="font-mono text-[9px] text-muted-foreground line-through tabular-nums">{formatRs(p.lineGross)}</p>
            )}
            <p className="font-mono text-xs font-bold tabular-nums text-receipt-ink">{formatRs(p.lineNet)}</p>
          </div>
          <button
            type="button"
            aria-label={`Remove ${line.productName}`}
            onClick={onRemove}
            className="inline-flex min-h-10 min-w-10 md:min-h-0 md:min-w-0 items-center justify-center rounded-md p-1 text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
          >
            <SalesIcon name="x" className="h-3.5 w-3.5 md:h-3 md:w-3" />
          </button>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 pl-5">
        <div className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-card p-0.5">
          <button
            type="button"
            aria-label={`Decrease ${line.productName} quantity`}
            onClick={() => stepQty(-1)}
            className="flex h-10 w-10 md:h-6 md:w-6 items-center justify-center rounded-md text-foreground hover:bg-card-subtle"
          >
            <SalesIcon name="minus" className="h-3.5 w-3.5 md:h-3 md:w-3" />
          </button>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            aria-label={`Quantity for ${line.productName}`}
            value={line.orderedQty}
            onChange={(e) => {
              const n = Math.max(1, Math.floor(Number(e.target.value) || 1));
              onUpdate({ orderedQty: n });
            }}
            className="w-11 bg-transparent text-center font-mono text-xs font-bold text-foreground focus:outline-none"
          />
          <button
            type="button"
            aria-label={`Increase ${line.productName} quantity`}
            onClick={() => stepQty(1)}
            className="flex h-10 w-10 md:h-6 md:w-6 items-center justify-center rounded-md text-foreground hover:bg-card-subtle"
          >
            <SalesIcon name="plus" className="h-3.5 w-3.5 md:h-3 md:w-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleExpand}
          className="inline-flex min-h-10 md:min-h-0 items-center gap-1 rounded-lg border border-border-subtle bg-card px-2.5 py-1 text-[10px] font-semibold text-muted-foreground hover:border-primary/40 hover:text-foreground"
        >
          <SalesIcon name="tag" className="h-3 w-3" />
          {expanded ? "Hide Options" : p.lineDiscount > 0 ? "Edit Pack / Disc" : "Pack & Discount"}
        </button>
      </div>

      {expanded && <LineInlineConfigurator line={line} isWalkIn={isWalkIn} canApplyDiscount={canApplyDiscount} onUpdate={onUpdate} />}
    </div>
  );
}
