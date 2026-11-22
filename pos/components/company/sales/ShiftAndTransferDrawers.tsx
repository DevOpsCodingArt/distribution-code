"use client";

import { useEffect, useState, type ReactElement } from "react";
import type {
  ActiveShiftDto,
  SalesCatalogProductDto,
  SalesWarehouseDto,
  ShopWorkspacePayload,
} from "@/lib/company/sales/sales-types";
import { formatQty, formatRs, salesApi } from "./sales-format";

export function PosShiftDrawer({
  open,
  activeShift,
  warehouses,
  busy,
  onClose,
  onOpenShift,
  onCloseShift,
}: {
  open: boolean;
  activeShift: ActiveShiftDto | null;
  warehouses: SalesWarehouseDto[];
  busy: boolean;
  onClose: () => void;
  onOpenShift: (payload: { warehouseStoreId: string; openingFloatCash: string }) => Promise<{ ok: boolean; error?: string }>;
  onCloseShift: (payload: { shiftId: string; physicalCountedCash: string }) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  const [storeId, setStoreId] = useState(
    () => warehouses.find((w) => w.warehouseType === "RETAIL_POS_STORE")?.id ?? warehouses[0]?.id ?? ""
  );
  const [amount, setAmount] = useState("0");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setErrMsg(null);
    const res = activeShift
      ? await onCloseShift({ shiftId: activeShift.id, physicalCountedCash: amount })
      : await onOpenShift({ warehouseStoreId: storeId, openingFloatCash: amount });
    if (res.ok) onClose();
    else setErrMsg(res.error ?? "Shift operation failed.");
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Close shift drawer" disabled={busy} onClick={() => !busy && onClose()} className="fixed inset-0 bg-foreground/25" />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-foreground">
              {activeShift ? `Close Shift (${activeShift.shiftNumber})` : "Open Counter POS Shift"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {activeShift ? "Enter physical drawer cash count for Z-Report variance." : "Record opening cash float to track counter sales."}
            </p>
          </div>
          <button type="button" disabled={busy} onClick={onClose} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold">Close</button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 space-y-4 p-5">
          {errMsg && <p className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 text-xs text-destructive">{errMsg}</p>}
          {activeShift ? (
            <div className="space-y-1 rounded-xl border border-border-subtle bg-card-subtle p-3.5 text-xs">
              <p className="text-muted-foreground">Counter: <strong className="text-foreground">{activeShift.warehouseName}</strong></p>
              <p className="text-muted-foreground">Opening Float: <strong className="font-mono text-foreground">{formatRs(activeShift.openingFloatCash)}</strong></p>
              <p className="text-muted-foreground">System Expected Cash: <strong className="font-mono text-primary">{formatRs(activeShift.systemExpectedCash)}</strong></p>
            </div>
          ) : (
            <div>
              <label htmlFor="sh-wh" className="block text-xs font-semibold text-foreground">Counter Store Warehouse *</label>
              <select id="sh-wh" value={storeId} onChange={(e) => setStoreId(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground">
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.warehouseName}</option>)}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="sh-amt" className="block text-xs font-semibold text-foreground">
              {activeShift ? "Physical Counted Cash (Rs.) *" : "Opening Cash Float (Rs.) *"}
            </label>
            <input id="sh-amt" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={onClose} className="rounded-full border border-border px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={busy} className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
              {activeShift ? "Close Shift & Z-Report" : "Open Shift"}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function StockTransferDrawer({
  open,
  warehouses,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  warehouses: SalesWarehouseDto[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  const [fromId, setFromId] = useState(() => warehouses.find((w) => w.warehouseType === "MAIN_GODOWN")?.id ?? warehouses[0]?.id ?? "");
  const [toId, setToId] = useState(() => warehouses.find((w) => w.id !== warehouses[0]?.id)?.id ?? "");
  const [products, setProducts] = useState<SalesCatalogProductDto[]>([]);
  const [productId, setProductId] = useState("");
  const [qtyBase, setQtyBase] = useState("");
  const [notes, setNotes] = useState("");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !fromId) return;
    let active = true;
    void salesApi<ShopWorkspacePayload>(`/api/company/sales?walkIn=1&warehouseId=${encodeURIComponent(fromId)}`)
      .then((res) => {
        if (!active) return;
        setProducts(res.products);
        setProductId((prev) => prev || res.products[0]?.id || "");
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open, fromId]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setErrMsg(null);
    const res = await onSubmit({
      kind: "STOCK_TRANSFER",
      fromWarehouseId: fromId,
      toWarehouseId: toId,
      productId,
      qtyBase,
      notes,
    });
    if (res.ok) onClose();
    else setErrMsg(res.error ?? "Stock transfer failed.");
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Close transfer drawer" disabled={busy} onClick={() => !busy && onClose()} className="fixed inset-0 bg-foreground/25" />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-foreground">Transfer Stock (Godown → Desk / Van)</h2>
            <p className="text-xs text-muted-foreground">Moves FEFO batches atomically between warehouses.</p>
          </div>
          <button type="button" disabled={busy} onClick={onClose} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold">Close</button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 space-y-4 p-5">
          {errMsg && <p className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 text-xs text-destructive">{errMsg}</p>}
          <div>
            <label htmlFor="tr-from" className="block text-xs font-semibold text-foreground">From Warehouse *</label>
            <select id="tr-from" value={fromId} onChange={(e) => setFromId(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground">
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.warehouseName} ({w.warehouseType.replaceAll("_", " ")})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tr-to" className="block text-xs font-semibold text-foreground">To Desk / Van Warehouse *</label>
            <select id="tr-to" value={toId} onChange={(e) => setToId(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground">
              <option value="">Select destination...</option>
              {warehouses.filter((w) => w.id !== fromId).map((w) => <option key={w.id} value={w.id}>{w.warehouseName} ({w.warehouseType.replaceAll("_", " ")})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tr-prd" className="block text-xs font-semibold text-foreground">Product *</label>
            <select id="tr-prd" value={productId} onChange={(e) => setProductId(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground">
              <option value="">Select product...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.productName} · Ready: {formatQty(p.readyBaseQty)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="tr-qty" className="block text-xs font-semibold text-foreground">Quantity (Base Units) *</label>
            <input id="tr-qty" type="number" min="1" step="1" value={qtyBase} onChange={(e) => setQtyBase(e.target.value)} placeholder="24" className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground" />
          </div>
          <div>
            <label htmlFor="tr-note" className="block text-xs font-semibold text-foreground">Note</label>
            <input id="tr-note" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Restock front counter shelf" className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={onClose} className="rounded-full border border-border px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={busy || !toId || !productId} className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
              Transfer Stock
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
