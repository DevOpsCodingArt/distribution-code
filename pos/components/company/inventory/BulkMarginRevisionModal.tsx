"use client";

import { useState, type ReactElement } from "react";
import { formatRs, inventoryApiFetch } from "./inventory-client";

interface PreviewRow {
  ruleId: string;
  skuCode: string;
  productName: string;
  buyerTier: string;
  estimatedNewCostRs: string;
  currentStandardRs: string;
  currentFloorRs: string;
  suggestedStandardRs: string;
  suggestedFloorRs: string;
  isBelowCost: boolean;
  isMarginBreach: boolean;
}

export function BulkMarginRevisionModal({
  open,
  categories,
  onClose,
  onApplied,
}: {
  open: boolean;
  categories: string[];
  onClose: () => void;
  onApplied: (msg: string) => Promise<void>;
}): ReactElement | null {
  const [costHikePct, setCostHikePct] = useState("5");
  const [targetMarginPct, setTargetMarginPct] = useState("10");
  const [categoryName, setCategoryName] = useState("");
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  async function runAction(action: "PREVIEW" | "APPLY"): Promise<void> {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await inventoryApiFetch<{ result: { previewRows: PreviewRow[]; updatedCount: number } }>(
        "/api/company/inventory/catalog",
        {
          method: "POST",
          body: JSON.stringify({
            kind: "BULK_MARGIN_REVISION",
            action,
            costHikePct: Number(costHikePct),
            targetMinMarginPct: Number(targetMarginPct),
            categoryName,
          }),
        }
      );
      setRows(res.result.previewRows);
      if (action === "APPLY") {
        await onApplied(`Bulk margin revision updated ${res.result.updatedCount} price rules.`);
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Revision failed.");
    }
    setBusy(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Close margin revision modal" onClick={() => { if (!busy) onClose(); }} className="absolute inset-0 cursor-default bg-foreground/35" />
      <div className="relative z-10 w-full max-w-3xl rounded-lg border border-border bg-card p-5 text-card-foreground space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-2">
          <h3 className="text-sm font-bold text-foreground">Margin-Protected Bulk Price Revision</h3>
          <button type="button" onClick={onClose} className="text-xs font-semibold text-muted-foreground hover:text-foreground">Close</button>
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-4">
          <div><label htmlFor="bmr-hike" className="mb-1 block font-semibold text-muted-foreground">Cost Hike (%)</label><input id="bmr-hike" type="number" step="0.5" value={costHikePct} onChange={(e) => setCostHikePct(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono" /></div>
          <div><label htmlFor="bmr-mrg" className="mb-1 block font-semibold text-muted-foreground">Min Margin (%)</label><input id="bmr-mrg" type="number" step="0.5" value={targetMarginPct} onChange={(e) => setTargetMarginPct(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono" /></div>
          <div>
            <label htmlFor="bmr-cat" className="mb-1 block font-semibold text-muted-foreground">Category Filter</label>
            <select id="bmr-cat" value={categoryName} onChange={(e) => setCategoryName(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5">
              <option value="">All Categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button type="button" disabled={busy} onClick={() => void runAction("PREVIEW")} className="flex-1 rounded border border-border bg-card-subtle px-3 py-1.5 font-semibold hover:bg-muted disabled:opacity-50">Preview</button>
            <button type="button" disabled={busy} onClick={() => void runAction("APPLY")} className="flex-1 rounded bg-primary px-3 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">Apply</button>
          </div>
        </div>

        {errorMsg && <div className="rounded border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{errorMsg}</div>}

        <div className="max-h-72 overflow-y-auto rounded border border-border">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-[11px] uppercase text-muted-foreground">
              <tr><th className="px-2.5 py-1.5">SKU &amp; Tier</th><th className="px-2.5 py-1.5 text-right">New Cost</th><th className="px-2.5 py-1.5 text-right">Current Floor / Std</th><th className="px-2.5 py-1.5 text-right">Suggested</th><th className="px-2.5 py-1.5">Alert</th></tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {rows.length === 0 ? <tr><td colSpan={5} className="px-3 py-5 text-center font-sans text-muted-foreground">Click Preview to simulate margin impact.</td></tr> : rows.map((r) => (
                <tr key={r.ruleId}>
                  <td className="px-2.5 py-1.5 font-sans"><div className="font-semibold">{r.productName}</div><div className="font-mono text-[10px] text-muted-foreground">{r.skuCode} · {r.buyerTier}</div></td>
                  <td className="px-2.5 py-1.5 text-right">{formatRs(r.estimatedNewCostRs)}</td>
                  <td className="px-2.5 py-1.5 text-right">{formatRs(r.currentFloorRs)} / {formatRs(r.currentStandardRs)}</td>
                  <td className="px-2.5 py-1.5 text-right">{formatRs(r.suggestedFloorRs)} / {formatRs(r.suggestedStandardRs)}</td>
                  <td className="px-2.5 py-1.5">{r.isBelowCost ? <span className="text-destructive font-bold">BELOW COST</span> : r.isMarginBreach ? <span className="text-warning font-bold">MARGIN LOW</span> : <span className="text-success">OK</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
