"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";
import type { WarehouseType } from "@/lib/company/inventory/inventory-types";

export interface WarehouseDraftInput {
  warehouseName: string;
  warehouseType: WarehouseType;
  vehiclePlateNumber: string | null;
}

export const WAREHOUSE_TYPE_OPTIONS: Array<{ value: WarehouseType; label: string }> = [
  { value: "MAIN_GODOWN", label: "Main Godown" },
  { value: "RETAIL_POS_STORE", label: "Retail POS Store" },
  { value: "VAN_VEHICLE", label: "Mobile Sales Van" },
  { value: "COLD_STORAGE", label: "Cold Storage" },
  { value: "QUARANTINE_ZONE", label: "Quarantine Zone" },
];

export function WarehouseCreateModal({
  open,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: WarehouseDraftInput) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  const [name, setName] = useState("");
  const [whType, setWhType] = useState<WarehouseType>("MAIN_GODOWN");
  const [plate, setPlate] = useState("");
  const [err, setErr] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setErr("Warehouse Name must be at least 2 characters.");
      return;
    }
    setErr(null);
    const res = await onSubmit({
      warehouseName: trimmed,
      warehouseType: whType,
      vehiclePlateNumber: whType === "VAN_VEHICLE" ? plate.trim() || null : null,
    });
    if (res.ok) {
      setName("");
      setWhType("MAIN_GODOWN");
      setPlate("");
      onClose();
    } else if (res.error) {
      setErr(res.error);
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      title="Create Warehouse / Van Store"
      subtitle="Add a physical godown, POS counter store, cold room, or mobile van."
      onClose={onClose}
      closeDisabled={busy}
      desktopWidthClass="md:max-w-md"
    >
      <form noValidate onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ResponsiveSheetBody className="space-y-4">
          {err && (
            <div role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2 text-xs font-semibold text-destructive">
              {err}
            </div>
          )}
          <div>
            <label htmlFor="wh-name" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Warehouse Name *</label>
            <input
              id="wh-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. City Retail Counter / Cold Room 1"
              className="min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3.5 py-2.5 text-sm text-foreground"
            />
          </div>
          <div>
            <label htmlFor="wh-type" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Warehouse Type *</label>
            <select
              id="wh-type"
              value={whType}
              onChange={(e) => setWhType(e.target.value as WarehouseType)}
              className="min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3.5 py-2.5 text-sm text-foreground"
            >
              {WAREHOUSE_TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          {whType === "VAN_VEHICLE" && (
            <div>
              <label htmlFor="wh-plate" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Vehicle Plate # (Optional)</label>
              <input
                id="wh-plate"
                value={plate}
                onChange={(e) => setPlate(e.target.value)}
                placeholder="e.g. LEA-2026-441"
                className="min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3.5 py-2.5 font-mono text-sm text-foreground"
              />
            </div>
          )}
        </ResponsiveSheetBody>
        <ResponsiveSheetFooter>
          <button type="button" disabled={busy} onClick={onClose} className="min-h-11 md:min-h-9 rounded-xl border border-border bg-background px-4 text-xs font-semibold hover:bg-card-subtle">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover disabled:opacity-50">
            {busy ? "Creating..." : "Create Warehouse"}
          </button>
        </ResponsiveSheetFooter>
      </form>
    </ResponsiveSheet>
  );
}
