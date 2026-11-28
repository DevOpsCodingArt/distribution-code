"use client";

import { useState, type ReactElement } from "react";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";
import type { SalesOrderRowDto, SalesWorkspacePayload } from "@/lib/company/sales/sales-types";
import { formatRs } from "./sales-format";

export function CreateLoadSheetDrawer({
  open,
  data,
  eligibleOrders,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  data: SalesWorkspacePayload;
  eligibleOrders: SalesOrderRowDto[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  const [warehouseId, setWarehouseId] = useState(() => data.warehouses[0]?.id ?? "");
  const [driverUserId, setDriverUserId] = useState(() => data.drivers[0]?.id ?? "");
  const [routeBeatId, setRouteBeatId] = useState("");
  const [vehiclePlateNumber, setVehiclePlateNumber] = useState("");
  const [selectedOrders, setSelectedOrders] = useState<Set<string>>(() => new Set(eligibleOrders.slice(0, 5).map((o) => o.id)));
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (!open) return null;

  function toggleOrder(id: string): void {
    setSelectedOrders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (selectedOrders.size === 0) {
      setErrMsg("Select at least one ready order.");
      return;
    }
    setErrMsg(null);
    const res = await onSubmit({
      warehouseId,
      driverUserId,
      routeBeatId: routeBeatId || null,
      vehiclePlateNumber: vehiclePlateNumber || null,
      orderIds: [...selectedOrders],
    });
    if (!res.ok) setErrMsg(res.error ?? "Failed to create load sheet.");
  }

  return (
    <ResponsiveSheet
      open={open}
      title="Create Dispatch Load Sheet"
      subtitle="Converts reserved orders into In-Transit invoices & assigns driver."
      onClose={onClose}
      closeDisabled={busy}
      desktopWidthClass="md:max-w-lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ResponsiveSheetBody className="space-y-4">
          {errMsg && <p className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 text-xs text-destructive">{errMsg}</p>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ls-wh" className="block text-xs font-semibold text-foreground">Source Godown *</label>
              <select id="ls-wh" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground">
                {data.warehouses.map((w) => <option key={w.id} value={w.id}>{w.warehouseName}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="ls-drv" className="block text-xs font-semibold text-foreground">Assigned Driver *</label>
              <select id="ls-drv" value={driverUserId} onChange={(e) => setDriverUserId(e.target.value)} className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground">
                {data.drivers.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="ls-beat" className="block text-xs font-semibold text-foreground">Route Beat</label>
              <select id="ls-beat" value={routeBeatId} onChange={(e) => setRouteBeatId(e.target.value)} className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground">
                <option value="">Mixed Route</option>
                {data.beats.map((b) => <option key={b.id} value={b.id}>{b.beatName}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="ls-plt" className="block text-xs font-semibold text-foreground">Vehicle Plate</label>
              <input id="ls-plt" value={vehiclePlateNumber} onChange={(e) => setVehiclePlateNumber(e.target.value)} placeholder="LEB-9012" className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-xs text-foreground" />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-foreground">Select Ready Orders ({selectedOrders.size} selected)</p>
            {eligibleOrders.length === 0 ? (
              <p className="rounded-xl border border-border-subtle bg-card-subtle p-4 text-xs text-muted-foreground">No approved/soft-locked orders waiting for dispatch.</p>
            ) : (
              eligibleOrders.map((o) => (
                <label key={o.id} className="flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-xl border border-border-subtle bg-card-subtle p-3 text-xs">
                  <span className="flex items-center gap-2.5">
                    <input type="checkbox" checked={selectedOrders.has(o.id)} onChange={() => toggleOrder(o.id)} className="h-4 w-4 accent-primary" />
                    <span>
                      <strong className="font-mono text-foreground">{o.orderNumber}</strong> · {o.customerName}
                    </span>
                  </span>
                  <span className="font-mono font-bold text-foreground">{formatRs(o.netPayableAmount)}</span>
                </label>
              ))
            )}
          </div>
        </ResponsiveSheetBody>

        <ResponsiveSheetFooter>
          <button type="button" disabled={busy} onClick={onClose} className="min-h-11 md:min-h-9 rounded-xl border border-border px-4 text-xs font-semibold">Cancel</button>
          <button type="submit" disabled={busy || eligibleOrders.length === 0} className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
            Generate Load Sheet
          </button>
        </ResponsiveSheetFooter>
      </form>
    </ResponsiveSheet>
  );
}
