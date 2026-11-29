"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";
import { branchSaveSchema, divisionSaveSchema, validateAdminSchema } from "@/lib/company/admin/admin-schemas";
import type { BranchRowDto, BrandDivisionRowDto } from "@/lib/company/admin/admin-types";

export function BranchEditModal({
  branch,
  busy,
  onClose,
  onSave,
}: {
  branch: BranchRowDto | null;
  busy: boolean;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, isEdit: boolean) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  const [branchCode, setBranchCode] = useState(() => branch?.branchCode ?? "");
  const [branchName, setBranchName] = useState(() => branch?.branchName ?? "");
  const [city, setCity] = useState(() => branch?.city ?? "");
  const [phone, setPhone] = useState(() => branch?.phone ?? "");
  const [address, setAddress] = useState(() => branch?.address ?? "");
  const [isHeadOffice, setIsHeadOffice] = useState(() => branch?.isHeadOffice ?? false);
  const [isActive, setIsActive] = useState(() => branch?.isActive ?? true);
  const [err, setErr] = useState<string | null>(null);

  if (!branch) return null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (!branch) return;
    const check = validateAdminSchema(branchSaveSchema, {
      branchId: branch.id,
      branchCode,
      branchName,
      city,
      phone,
      address,
      isHeadOffice,
      isActive,
    });
    if (!check.ok) { setErr(check.firstError); return; }
    setErr(null);
    const res = await onSave({ kind: "BRANCH", ...check.data }, true);
    if (res.ok) onClose();
    else setErr(res.error ?? "Failed to update branch.");
  }

  return (
    <ResponsiveSheet open title={`Edit Branch — ${branch.branchCode}`} onClose={onClose} closeDisabled={busy} desktopWidthClass="md:max-w-md">
      <form noValidate onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden text-xs">
        <ResponsiveSheetBody className="space-y-3">
          {err && <div role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 font-semibold text-destructive">{err}</div>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="eb-code" className="mb-1 block font-semibold text-muted-foreground">Branch Code *</label>
              <input id="eb-code" value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 font-mono text-foreground" />
            </div>
            <div>
              <label htmlFor="eb-city" className="mb-1 block font-semibold text-muted-foreground">City *</label>
              <input id="eb-city" value={city} onChange={(e) => setCity(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-foreground" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="eb-name" className="mb-1 block font-semibold text-muted-foreground">Branch Name *</label>
              <input id="eb-name" value={branchName} onChange={(e) => setBranchName(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-foreground" />
            </div>
            <div>
              <label htmlFor="eb-phone" className="mb-1 block font-semibold text-muted-foreground">Phone</label>
              <input id="eb-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 font-mono text-foreground" />
            </div>
            <div>
              <label htmlFor="eb-addr" className="mb-1 block font-semibold text-muted-foreground">Address</label>
              <input id="eb-addr" value={address} onChange={(e) => setAddress(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-foreground" />
            </div>
          </div>
          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-2 font-semibold text-foreground"><input type="checkbox" checked={isHeadOffice} onChange={(e) => setIsHeadOffice(e.target.checked)} className="h-4 w-4 accent-primary" />Head Office</label>
            <label className="flex items-center gap-2 font-semibold text-foreground"><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-primary" />Active</label>
          </div>
        </ResponsiveSheetBody>
        <ResponsiveSheetFooter>
          <button type="button" disabled={busy} onClick={onClose} className="min-h-11 md:min-h-9 rounded-xl border border-border bg-background px-4 font-semibold">Cancel</button>
          <button type="submit" disabled={busy} className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-50">{busy ? "Saving..." : "Save Branch"}</button>
        </ResponsiveSheetFooter>
      </form>
    </ResponsiveSheet>
  );
}

export function DivisionEditModal({
  division,
  busy,
  onClose,
  onSave,
}: {
  division: BrandDivisionRowDto | null;
  busy: boolean;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, isEdit: boolean) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  const [divisionCode, setDivisionCode] = useState(() => division?.divisionCode ?? "");
  const [divisionName, setDivisionName] = useState(() => division?.divisionName ?? "");
  const [description, setDescription] = useState(() => division?.description ?? "");
  const [isActive, setIsActive] = useState(() => division?.isActive ?? true);
  const [err, setErr] = useState<string | null>(null);

  if (!division) return null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (!division) return;
    const check = validateAdminSchema(divisionSaveSchema, {
      divisionId: division.id,
      divisionCode,
      divisionName,
      description,
      isActive,
    });
    if (!check.ok) { setErr(check.firstError); return; }
    setErr(null);
    const res = await onSave({ kind: "DIVISION", ...check.data }, true);
    if (res.ok) onClose();
    else setErr(res.error ?? "Failed to update division.");
  }

  return (
    <ResponsiveSheet open title={`Edit Division — ${division.divisionCode}`} onClose={onClose} closeDisabled={busy} desktopWidthClass="md:max-w-md">
      <form noValidate onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden text-xs">
        <ResponsiveSheetBody className="space-y-3">
          {err && <div role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 font-semibold text-destructive">{err}</div>}
          <div>
            <label htmlFor="ed-code" className="mb-1 block font-semibold text-muted-foreground">Division Code *</label>
            <input id="ed-code" value={divisionCode} onChange={(e) => setDivisionCode(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 font-mono text-foreground" />
          </div>
          <div>
            <label htmlFor="ed-name" className="mb-1 block font-semibold text-muted-foreground">Division Name *</label>
            <input id="ed-name" value={divisionName} onChange={(e) => setDivisionName(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-foreground" />
          </div>
          <div>
            <label htmlFor="ed-desc" className="mb-1 block font-semibold text-muted-foreground">Description</label>
            <input id="ed-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3 text-foreground" />
          </div>
          <label className="flex items-center gap-2 font-semibold text-foreground">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-primary" />
            Active
          </label>
        </ResponsiveSheetBody>
        <ResponsiveSheetFooter>
          <button type="button" disabled={busy} onClick={onClose} className="min-h-11 md:min-h-9 rounded-xl border border-border bg-background px-4 font-semibold">Cancel</button>
          <button type="submit" disabled={busy} className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-50">{busy ? "Saving..." : "Save Division"}</button>
        </ResponsiveSheetFooter>
      </form>
    </ResponsiveSheet>
  );
}
