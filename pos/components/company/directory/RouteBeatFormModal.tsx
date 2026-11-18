"use client";

import { useState, type ReactElement } from "react";
import type { DirectoryPickerOptionsDto, RouteBeatDto } from "@/lib/company/directory/types";
import { WEEKDAY_OPTIONS } from "./directory-client";

interface RouteBeatFormModalProps {
  open: boolean;
  editing: RouteBeatDto | null;
  pickers: DirectoryPickerOptionsDto;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, isEdit: boolean) => Promise<void>;
}

export function RouteBeatFormModal({
  open,
  editing,
  pickers,
  busy,
  onClose,
  onSubmit,
}: RouteBeatFormModalProps): ReactElement | null {
  const [branchId, setBranchId] = useState(() => editing?.branchId ?? pickers.branches[0]?.id ?? "");
  const [beatCode, setBeatCode] = useState(() => editing?.beatCode ?? "");
  const [beatName, setBeatName] = useState(() => editing?.beatName ?? "");
  const [cityOrZone, setCityOrZone] = useState(() => editing?.cityOrZone ?? "");
  const [territoryName, setTerritoryName] = useState(() => editing?.territoryName ?? "");
  const [scheduledDay, setScheduledDay] = useState(() => editing?.scheduledDayOfWeek ?? "MONDAY");
  const [orderTakerId, setOrderTakerId] = useState(() => editing?.assignedOrderTakerUserId ?? "");
  const [driverId, setDriverId] = useState(() => editing?.assignedDriverUserId ?? "");
  const [isActive, setIsActive] = useState(() => editing?.isActive ?? true);

  if (!open) return null;

  async function handleFormSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    await onSubmit(
      {
        ...(editing ? { id: editing.id } : {}),
        branchId,
        beatCode: beatCode.trim() || undefined,
        beatName,
        cityOrZone,
        territoryName,
        scheduledDayOfWeek: scheduledDay,
        assignedOrderTakerUserId: orderTakerId || null,
        assignedDriverUserId: driverId || null,
        isActive,
      },
      Boolean(editing)
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close route beat modal"
        onClick={() => { if (!busy) onClose(); }}
        className="absolute inset-0 cursor-default bg-foreground/35"
      />
      <div className="relative z-10 w-full max-w-lg rounded-lg border border-border bg-card p-5 text-card-foreground">
        <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
          <h3 className="text-sm font-bold text-foreground">
            {editing ? `Edit Route Beat — ${editing.beatCode}` : "Add Route Beat"}
          </h3>
          <button type="button" onClick={onClose} className="text-xs font-semibold text-muted-foreground hover:text-foreground">
            Close
          </button>
        </div>

        <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bt-branch" className="mb-1 block font-semibold text-muted-foreground">Branch *</label>
              <select id="bt-branch" required value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5">
                {pickers.branches.map((br) => (
                  <option key={br.id} value={br.id}>{br.branchCode} — {br.branchName}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bt-code" className="mb-1 block font-semibold text-muted-foreground">Beat Code (Auto if blank)</label>
              <input id="bt-code" disabled={Boolean(editing)} value={beatCode} onChange={(e) => setBeatCode(e.target.value)} placeholder="BT-LHR-01" className="w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono disabled:opacity-60" />
            </div>
            <div>
              <label htmlFor="bt-name" className="mb-1 block font-semibold text-muted-foreground">Beat Name *</label>
              <input id="bt-name" required value={beatName} onChange={(e) => setBeatName(e.target.value)} placeholder="Gulberg Main Market" className="w-full rounded border border-input bg-background px-2.5 py-1.5" />
            </div>
            <div>
              <label htmlFor="bt-city" className="mb-1 block font-semibold text-muted-foreground">City / Zone *</label>
              <input id="bt-city" required value={cityOrZone} onChange={(e) => setCityOrZone(e.target.value)} placeholder="Lahore Central" className="w-full rounded border border-input bg-background px-2.5 py-1.5" />
            </div>
            <div>
              <label htmlFor="bt-terr" className="mb-1 block font-semibold text-muted-foreground">Territory</label>
              <input id="bt-terr" value={territoryName} onChange={(e) => setTerritoryName(e.target.value)} placeholder="Optional" className="w-full rounded border border-input bg-background px-2.5 py-1.5" />
            </div>
            <div>
              <label htmlFor="bt-day" className="mb-1 block font-semibold text-muted-foreground">Scheduled Day</label>
              <select id="bt-day" value={scheduledDay} onChange={(e) => setScheduledDay(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5">
                {WEEKDAY_OPTIONS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bt-ot" className="mb-1 block font-semibold text-muted-foreground">Assigned Order Taker</label>
              <select id="bt-ot" value={orderTakerId} onChange={(e) => setOrderTakerId(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5">
                <option value="">Unassigned</option>
                {pickers.orderTakers.map((ot) => (
                  <option key={ot.id} value={ot.id}>{ot.fullName}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bt-drv" className="mb-1 block font-semibold text-muted-foreground">Assigned Driver</label>
              <select id="bt-drv" value={driverId} onChange={(e) => setDriverId(e.target.value)} className="w-full rounded border border-input bg-background px-2.5 py-1.5">
                <option value="">Unassigned</option>
                {pickers.drivers.map((dr) => (
                  <option key={dr.id} value={dr.id}>{dr.fullName}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input id="bt-act" type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <label htmlFor="bt-act" className="font-semibold">Beat Active</label>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button type="button" onClick={onClose} className="rounded border border-border bg-muted px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" disabled={busy} className="rounded bg-primary px-4 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
              {editing ? "Save Beat" : "Create Beat"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
