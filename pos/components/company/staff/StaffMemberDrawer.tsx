"use client";

import { useState, type ReactElement } from "react";
import { onboardStaffSchema, updateStaffSchema, validateAdminSchema } from "@/lib/company/admin/admin-schemas";
import { COMPANY_STAFF_ROLES, type CompanyStaffRole, type StaffMemberRowDto } from "@/lib/company/admin/admin-types";
import { ROLE_LABELS } from "../admin/admin-format";

interface StaffMemberDrawerProps {
  open: boolean;
  editing: StaffMemberRowDto | null;
  branches: Array<{ id: string; branchCode: string; branchName: string }>;
  divisions: Array<{ id: string; divisionCode: string; divisionName: string }>;
  permissionGroups: Array<{ id: string; groupName: string }>;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, isEdit: boolean) => Promise<{ ok: boolean; error?: string }>;
}

function Err({ msg }: { msg?: string }): ReactElement | null {
  return msg ? <p className="mt-1 text-xs font-medium text-destructive">{msg}</p> : null;
}

export function StaffMemberDrawer({
  open,
  editing,
  branches,
  divisions,
  permissionGroups,
  busy,
  onClose,
  onSubmit,
}: StaffMemberDrawerProps): ReactElement | null {
  const [fullName, setFullName] = useState(() => editing?.fullName ?? "");
  const [phone, setPhone] = useState(() => editing?.phone ?? "");
  const [email, setEmail] = useState(() => editing?.email ?? "");
  const [password, setPassword] = useState("");
  const [roleType, setRoleType] = useState<CompanyStaffRole>(() =>
    editing && (COMPANY_STAFF_ROLES as readonly string[]).includes(editing.roleType)
      ? (editing.roleType as CompanyStaffRole)
      : "ORDER_TAKER_SFA"
  );
  const [employeeCode, setEmployeeCode] = useState(() => editing?.employeeCode ?? "");
  const [branchId, setBranchId] = useState(() => editing?.branchId ?? branches[0]?.id ?? "");
  const [brandDivisionId, setBrandDivisionId] = useState(() => editing?.brandDivisionId ?? "");
  const [permissionGroupId, setPermissionGroupId] = useState(() => editing?.permissionGroupId ?? "");
  const [managerOverridePin, setManagerOverridePin] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  if (!open) return null;
  const isEdit = Boolean(editing);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const raw = isEdit
      ? {
          membershipId: editing!.membershipId,
          fullName,
          email,
          roleType,
          employeeCode,
          branchId: branchId || null,
          brandDivisionId: brandDivisionId || null,
          permissionGroupId: permissionGroupId || null,
          newPassword: password || null,
          managerOverridePin: managerOverridePin || null,
        }
      : {
          fullName,
          phone,
          email,
          password: password || null,
          roleType,
          employeeCode,
          branchId: branchId || null,
          brandDivisionId: brandDivisionId || null,
          permissionGroupId: permissionGroupId || null,
          managerOverridePin: managerOverridePin || null,
        };

    const check = isEdit
      ? validateAdminSchema(updateStaffSchema, raw)
      : validateAdminSchema(onboardStaffSchema, raw);
    if (!check.ok) {
      setFieldErrors(check.fieldErrors);
      setBannerErr(check.firstError);
      return;
    }
    setFieldErrors({});
    setBannerErr(null);
    const res = await onSubmit(check.data, isEdit);
    if (!res.ok) setBannerErr(res.error ?? "Failed to save staff member.");
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close staff drawer"
        disabled={busy}
        onClick={() => !busy && onClose()}
        className="fixed inset-0 bg-foreground/25"
      />
      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-foreground">{isEdit ? "Edit Team Member" : "Onboard Team Member"}</h2>
            <p className="text-xs text-muted-foreground">
              {isEdit ? "Update role, branch, permission group, password, or manager PIN." : "Creates or links a global phone login into this organization."}
            </p>
          </div>
          <button type="button" disabled={busy} onClick={onClose} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold">
            Close
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {bannerErr && (
              <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2.5 text-xs font-medium text-destructive">
                {bannerErr}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="st-name" className="block text-xs font-semibold text-foreground">Full Name *</label>
                <input id="st-name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
                <Err msg={fieldErrors.fullName} />
              </div>
              <div>
                <label htmlFor="st-phone" className="block text-xs font-semibold text-foreground">Phone Login *</label>
                <input id="st-phone" disabled={isEdit} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+923001234567" className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground disabled:opacity-60" />
                <Err msg={fieldErrors.phone} />
              </div>
              <div>
                <label htmlFor="st-email" className="block text-xs font-semibold text-foreground">Email</label>
                <input id="st-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
                <Err msg={fieldErrors.email} />
              </div>
              <div>
                <label htmlFor="st-emp" className="block text-xs font-semibold text-foreground">Employee Code</label>
                <input id="st-emp" value={employeeCode} onChange={(e) => setEmployeeCode(e.target.value)} placeholder="EMP-014" className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground" />
                <Err msg={fieldErrors.employeeCode} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="st-role" className="block text-xs font-semibold text-foreground">Role *</label>
                <select id="st-role" value={roleType} onChange={(e) => setRoleType(e.target.value as CompanyStaffRole)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground">
                  {COMPANY_STAFF_ROLES.map((r) => (
                    <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="st-grp" className="block text-xs font-semibold text-foreground">Permission Group</label>
                <select id="st-grp" value={permissionGroupId} onChange={(e) => setPermissionGroupId(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground">
                  <option value="">Use Role Defaults</option>
                  {permissionGroups.map((g) => (
                    <option key={g.id} value={g.id}>{g.groupName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="st-branch" className="block text-xs font-semibold text-foreground">Branch</label>
                <select id="st-branch" value={branchId} onChange={(e) => setBranchId(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground">
                  <option value="">Head Office / All</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.branchName} ({b.branchCode})</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="st-div" className="block text-xs font-semibold text-foreground">Brand Division</label>
                <select id="st-div" value={brandDivisionId} onChange={(e) => setBrandDivisionId(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground">
                  <option value="">All Divisions</option>
                  {divisions.map((d) => (
                    <option key={d.id} value={d.id}>{d.divisionName}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-card-subtle p-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="st-pass" className="block text-xs font-semibold text-foreground">
                  {isEdit ? "Reset Password (Optional)" : "Initial Password (New User)"}
                </label>
                <input id="st-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Min 6 characters" className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
                <Err msg={fieldErrors.password ?? fieldErrors.newPassword} />
              </div>
              <div>
                <label htmlFor="st-pin" className="block text-xs font-semibold text-foreground">
                  Manager Override PIN {editing?.hasManagerPin ? "(Replace)" : "(4-6 digits)"}
                </label>
                <input id="st-pin" type="password" inputMode="numeric" maxLength={6} value={managerOverridePin} onChange={(e) => setManagerOverridePin(e.target.value)} placeholder="e.g. 4829" className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground" />
                <Err msg={fieldErrors.managerOverridePin} />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3.5">
            <button type="button" disabled={busy} onClick={onClose} className="rounded-full border border-border px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
              {isEdit ? "Save Changes" : "Onboard Staff"}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
