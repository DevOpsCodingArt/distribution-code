"use client";

import { useState, type ReactElement } from "react";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";
import type { SupplierKhataRowDto } from "@/lib/company/finance/finance-types";

export function SupplierFormDrawer({
  open,
  editing,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editing: SupplierKhataRowDto | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, isEdit: boolean) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  const [code, setCode] = useState(() => editing?.supplierCode ?? "");
  const [name, setName] = useState(() => editing?.supplierName ?? "");
  const [contact, setContact] = useState(() => editing?.contactPerson ?? "");
  const [phone, setPhone] = useState(() => editing?.phone ?? "");
  const [email, setEmail] = useState(() => editing?.email ?? "");
  const [ntn, setNtn] = useState(() => editing?.taxRegistrationNo ?? "");
  const [address, setAddress] = useState(() => editing?.dispatchAddress ?? "");
  const [leadDays, setLeadDays] = useState(() => String(editing?.standardLeadTimeDays ?? 3));
  const [creditDays, setCreditDays] = useState(() => String(editing?.creditDaysTerm ?? 15));
  const [creditLimit, setCreditLimit] = useState(() => editing?.creditLimitGrantedBySupplier ?? "0.00");
  const [isActive, setIsActive] = useState(() => editing?.isActive ?? true);
  const [err, setErr] = useState<string | null>(null);

  if (!open) return null;

  async function handleFormSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (name.trim().length < 2) {
      setErr("Supplier Name must be at least 2 characters.");
      return;
    }
    setErr(null);
    const res = await onSubmit(
      {
        kind: "SUPPLIER_SAVE",
        ...(editing ? { supplierId: editing.id } : {}),
        supplierCode: code.trim() || undefined,
        supplierName: name.trim(),
        contactPerson: contact.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        taxRegistrationNo: ntn.trim() || null,
        dispatchAddress: address.trim() || null,
        standardLeadTimeDays: Number(leadDays || 3),
        creditDaysTerm: Number(creditDays || 15),
        creditLimitGrantedBySupplier: creditLimit || "0.00",
        isActive,
      },
      Boolean(editing)
    );
    if (!res.ok) {
      setErr(res.error ?? "Failed to save supplier.");
    }
  }

  const cls = "min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground";

  return (
    <ResponsiveSheet
      open={open}
      title={editing ? `Edit Supplier — ${editing.supplierName}` : "Add New Supplier"}
      subtitle="Register brand principals, mills, or wholesalers for AP Khata and batch stock intake."
      onClose={onClose}
      closeDisabled={busy}
      mobileFullScreen
      desktopWidthClass="md:max-w-lg"
    >
      <form onSubmit={(e) => void handleFormSubmit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden text-xs">
        <ResponsiveSheetBody className="space-y-3">
          {err && <p role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 font-medium text-destructive">{err}</p>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="sup-name" className="mb-1 block font-semibold text-foreground">Supplier Name *</label>
              <input id="sup-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Nestle Distribution Depot" className={cls} />
            </div>
            <div>
              <label htmlFor="sup-code" className="mb-1 block font-semibold text-foreground">Supplier Code (Auto if blank)</label>
              <input id="sup-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="SUP-NESTLE-01" className={`${cls} font-mono`} />
            </div>
            <div>
              <label htmlFor="sup-cnt" className="mb-1 block font-semibold text-foreground">Contact Person</label>
              <input id="sup-cnt" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Account manager name" className={cls} />
            </div>
            <div>
              <label htmlFor="sup-ph" className="mb-1 block font-semibold text-foreground">Phone</label>
              <input id="sup-ph" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+92300..." className={`${cls} font-mono`} />
            </div>
            <div>
              <label htmlFor="sup-em" className="mb-1 block font-semibold text-foreground">Email</label>
              <input id="sup-em" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="orders@supplier.pk" className={cls} />
            </div>
            <div>
              <label htmlFor="sup-ntn" className="mb-1 block font-semibold text-foreground">NTN / Tax #</label>
              <input id="sup-ntn" value={ntn} onChange={(e) => setNtn(e.target.value)} placeholder="Optional" className={`${cls} font-mono`} />
            </div>
            <div>
              <label htmlFor="sup-cd" className="mb-1 block font-semibold text-foreground">Credit Terms (Days)</label>
              <input id="sup-cd" type="number" inputMode="numeric" min={0} max={365} value={creditDays} onChange={(e) => setCreditDays(e.target.value)} className={`${cls} font-mono`} />
            </div>
            <div>
              <label htmlFor="sup-lim" className="mb-1 block font-semibold text-foreground">Credit Limit (Rs.)</label>
              <input id="sup-lim" type="number" inputMode="decimal" min={0} step="0.01" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} className={`${cls} font-mono`} />
            </div>
            <div>
              <label htmlFor="sup-ld" className="mb-1 block font-semibold text-foreground">Lead Time (Days)</label>
              <input id="sup-ld" type="number" inputMode="numeric" min={0} max={365} value={leadDays} onChange={(e) => setLeadDays(e.target.value)} className={`${cls} font-mono`} />
            </div>
            <div className="flex items-center gap-2 pt-5">
              <input id="sup-act" type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-primary" />
              <label htmlFor="sup-act" className="font-semibold text-foreground">Active Supplier</label>
            </div>
          </div>
          <div>
            <label htmlFor="sup-adr" className="mb-1 block font-semibold text-foreground">Dispatch Address</label>
            <input id="sup-adr" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Depot / mill dispatch address" className={cls} />
          </div>
        </ResponsiveSheetBody>
        <ResponsiveSheetFooter>
          <button type="button" onClick={onClose} disabled={busy} className="min-h-11 md:min-h-9 rounded-xl border border-border bg-muted px-4 text-xs font-semibold">Cancel</button>
          <button type="submit" disabled={busy} className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
            {busy ? "Saving..." : editing ? "Save Supplier" : "Create Supplier"}
          </button>
        </ResponsiveSheetFooter>
      </form>
    </ResponsiveSheet>
  );
}
