"use client";

import { useState, type ReactElement } from "react";
import {
  branchSaveSchema,
  companyProfileSchema,
  divisionSaveSchema,
  validateAdminSchema,
} from "@/lib/company/admin/admin-schemas";
import type {
  BranchRowDto,
  BrandDivisionRowDto,
  SettingsWorkspacePayload,
} from "@/lib/company/admin/admin-types";
import { BranchEditModal, DivisionEditModal } from "./OrgEditModals";

function makeCompanyDraft(company: NonNullable<SettingsWorkspacePayload["company"]>): {
  tradeName: string;
  legalName: string;
  ntn: string;
  strn: string;
} {
  return {
    tradeName: company.tradeName,
    legalName: company.legalName,
    ntn: company.taxRegistrationNumber ?? "",
    strn: company.salesTaxNumber ?? "",
  };
}

export function CompanyBranchesPanel({
  company,
  branches,
  divisions,
  busy,
  onSaveCompany,
  onSaveBranch,
  onSaveDivision,
}: {
  company: NonNullable<SettingsWorkspacePayload["company"]>;
  branches: BranchRowDto[];
  divisions: BrandDivisionRowDto[];
  busy: boolean;
  onSaveCompany: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onSaveBranch: (payload: Record<string, unknown>, isEdit: boolean) => Promise<{ ok: boolean; error?: string }>;
  onSaveDivision: (payload: Record<string, unknown>, isEdit: boolean) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement {
  const [compDraft, setCompDraft] = useState(() => makeCompanyDraft(company));
  const [compErr, setCompErr] = useState<string | null>(null);
  const [editingBranch, setEditingBranch] = useState<BranchRowDto | null>(null);
  const [editingDivision, setEditingDivision] = useState<BrandDivisionRowDto | null>(null);

  const [bCode, setBCode] = useState("");
  const [bName, setBName] = useState("");
  const [bCity, setBCity] = useState("");
  const [bPhone, setBPhone] = useState("");
  const [bAddress, setBAddress] = useState("");
  const [bHo, setBHo] = useState(false);
  const [branchErr, setBranchErr] = useState<string | null>(null);

  const [dCode, setDCode] = useState("");
  const [dName, setDName] = useState("");
  const [divErr, setDivErr] = useState<string | null>(null);

  async function submitCompany(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateAdminSchema(companyProfileSchema, {
      tradeName: compDraft.tradeName,
      legalName: compDraft.legalName,
      taxRegistrationNumber: compDraft.ntn,
      salesTaxNumber: compDraft.strn,
    });
    if (!check.ok) {
      setCompErr(check.firstError);
      return;
    }
    setCompErr(null);
    const res = await onSaveCompany({ kind: "COMPANY_PROFILE", ...check.data });
    if (!res.ok) setCompErr(res.error ?? "Failed to update company.");
  }

  async function submitBranch(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateAdminSchema(branchSaveSchema, {
      branchCode: bCode,
      branchName: bName,
      city: bCity,
      phone: bPhone,
      address: bAddress,
      isHeadOffice: bHo,
      isActive: true,
    });
    if (!check.ok) {
      setBranchErr(check.firstError);
      return;
    }
    setBranchErr(null);
    const res = await onSaveBranch(check.data, false);
    if (res.ok) {
      setBCode("");
      setBName("");
      setBCity("");
      setBPhone("");
      setBAddress("");
      setBHo(false);
    } else {
      setBranchErr(res.error ?? "Failed to add branch.");
    }
  }

  async function submitDivision(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateAdminSchema(divisionSaveSchema, { divisionCode: dCode, divisionName: dName, isActive: true });
    if (!check.ok) {
      setDivErr(check.firstError);
      return;
    }
    setDivErr(null);
    const res = await onSaveDivision({ kind: "DIVISION", ...check.data }, false);
    if (res.ok) {
      setDCode("");
      setDName("");
    } else {
      setDivErr(res.error ?? "Failed to add division.");
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={(e) => void submitCompany(e)} className="space-y-4 rounded-2xl border border-border-subtle bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-foreground">Organization Profile & Tax Identity</h2>
            <p className="font-mono text-xs text-muted-foreground">
              Slug: {company.slug} · Plan: {company.subscriptionPlan} · Invite Code: {company.partnerConnectionInviteCode}
            </p>
          </div>
          <span className="rounded-full border border-border bg-card-subtle px-3 py-1 font-mono text-xs font-semibold text-foreground">
            {company.businessType} · {company.industryPreset}
          </span>
        </div>
        {compErr && <p className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 text-xs text-destructive">{compErr}</p>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="co-trade" className="block text-xs font-semibold text-foreground">Trade Name *</label>
            <input id="co-trade" value={compDraft.tradeName} onChange={(e) => setCompDraft((d) => ({ ...d, tradeName: e.target.value }))} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
          </div>
          <div>
            <label htmlFor="co-legal" className="block text-xs font-semibold text-foreground">Legal Registered Name *</label>
            <input id="co-legal" value={compDraft.legalName} onChange={(e) => setCompDraft((d) => ({ ...d, legalName: e.target.value }))} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
          </div>
          <div>
            <label htmlFor="co-ntn" className="block text-xs font-semibold text-foreground">NTN (Tax Reg #)</label>
            <input id="co-ntn" value={compDraft.ntn} onChange={(e) => setCompDraft((d) => ({ ...d, ntn: e.target.value }))} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground" />
          </div>
          <div>
            <label htmlFor="co-strn" className="block text-xs font-semibold text-foreground">STRN (Sales Tax #)</label>
            <input id="co-strn" value={compDraft.strn} onChange={(e) => setCompDraft((d) => ({ ...d, strn: e.target.value }))} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 font-mono text-sm text-foreground" />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={busy} className="min-h-11 md:min-h-0 w-full sm:w-auto rounded-xl md:rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
            Save Organization
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-border-subtle bg-card p-5 shadow-sm">
          <h2 className="text-sm font-bold text-foreground">Branches & Regional Depots ({branches.length})</h2>
          <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
            {branches.map((b) => (
              <div key={b.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                <div>
                  <p className="font-semibold text-foreground">
                    {b.branchName} <span className="font-mono text-muted-foreground">({b.branchCode})</span>
                    {b.isHeadOffice && <span className="ml-2 rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-bold text-primary">HQ</span>}
                  </p>
                  <p className="text-muted-foreground">{b.city}{b.phone ? ` · ${b.phone}` : ""}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" disabled={busy} onClick={() => setEditingBranch(b)} className="min-h-10 md:min-h-0 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-card-subtle">Edit</button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onSaveBranch({ kind: "BRANCH", branchId: b.id, branchCode: b.branchCode, branchName: b.branchName, city: b.city, address: b.address, phone: b.phone, isHeadOffice: b.isHeadOffice, isActive: !b.isActive }, true)}
                    className={`min-h-10 md:min-h-0 rounded-full border px-3 py-1 text-[11px] font-semibold ${b.isActive ? "border-success-border bg-success-subtle text-success" : "border-border bg-muted text-muted-foreground"}`}
                  >
                    {b.isActive ? "Active" : "Inactive"}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={(e) => void submitBranch(e)} className="space-y-2.5 rounded-xl border border-border-subtle bg-card-subtle p-3.5">
            <p className="text-xs font-bold text-foreground">+ Add New Branch</p>
            {branchErr && (
              <div role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 text-xs font-semibold text-destructive">
                {branchErr}
              </div>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input aria-label="Branch Code" value={bCode} onChange={(e) => setBCode(e.target.value)} placeholder="Code (LHR-2)" className="min-h-11 md:min-h-0 rounded-lg border border-input bg-input-background px-2.5 py-1.5 font-mono text-xs text-foreground" />
              <input aria-label="Branch Name" value={bName} onChange={(e) => setBName(e.target.value)} placeholder="Branch Name" className="min-h-11 md:min-h-0 rounded-lg border border-input bg-input-background px-2.5 py-1.5 text-xs text-foreground" />
              <input aria-label="City" value={bCity} onChange={(e) => setBCity(e.target.value)} placeholder="City" className="min-h-11 md:min-h-0 rounded-lg border border-input bg-input-background px-2.5 py-1.5 text-xs text-foreground" />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input aria-label="Branch Phone" type="tel" inputMode="tel" value={bPhone} onChange={(e) => setBPhone(e.target.value)} placeholder="Phone (optional)" className="min-h-11 md:min-h-0 rounded-lg border border-input bg-input-background px-2.5 py-1.5 font-mono text-xs text-foreground" />
              <input aria-label="Branch Address" value={bAddress} onChange={(e) => setBAddress(e.target.value)} placeholder="Address (optional)" className="min-h-11 md:min-h-0 rounded-lg border border-input bg-input-background px-2.5 py-1.5 text-xs text-foreground" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex min-h-9 items-center gap-2 text-xs text-foreground">
                <input type="checkbox" checked={bHo} onChange={(e) => setBHo(e.target.checked)} className="h-4 w-4 accent-primary" />
                Set as Head Office
              </label>
              <button type="submit" disabled={busy} className="min-h-11 md:min-h-0 rounded-xl md:rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50">
                Add Branch
              </button>
            </div>
          </form>
        </div>

        <div className="space-y-4 rounded-2xl border border-border-subtle bg-card p-5 shadow-sm">
          <h2 className="text-sm font-bold text-foreground">Principal Brand Divisions ({divisions.length})</h2>
          <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
            {divisions.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">No brand divisions created yet.</p>
            ) : (
              divisions.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                  <div>
                    <span className="font-semibold text-foreground">{d.divisionName}</span>
                    <span className="ml-2 font-mono text-muted-foreground">({d.divisionCode})</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" disabled={busy} onClick={() => setEditingDivision(d)} className="min-h-10 md:min-h-0 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-card-subtle">Edit</button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onSaveDivision({ kind: "DIVISION", divisionId: d.id, divisionCode: d.divisionCode, divisionName: d.divisionName, description: d.description, isActive: !d.isActive }, true)}
                      className={`min-h-10 md:min-h-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${d.isActive ? "border-success-border bg-success-subtle text-success" : "border-border bg-muted text-muted-foreground"}`}
                    >
                      {d.isActive ? "Active" : "Inactive"}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={(e) => void submitDivision(e)} className="space-y-2.5 rounded-xl border border-border-subtle bg-card-subtle p-3.5">
            <p className="text-xs font-bold text-foreground">+ Add Brand Division</p>
            {divErr && <p className="text-xs text-destructive">{divErr}</p>}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input aria-label="Division Code" value={dCode} onChange={(e) => setDCode(e.target.value)} placeholder="Code (NESTLE)" className="min-h-11 md:min-h-0 rounded-lg border border-input bg-input-background px-2.5 py-1.5 font-mono text-xs text-foreground" />
              <input aria-label="Division Name" value={dName} onChange={(e) => setDName(e.target.value)} placeholder="Division Name" className="min-h-11 md:min-h-0 rounded-lg border border-input bg-input-background px-2.5 py-1.5 text-xs text-foreground" />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={busy} className="min-h-11 md:min-h-0 rounded-xl md:rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50">
                Add Division
              </button>
            </div>
          </form>
        </div>
      </div>

      {editingBranch && (
        <BranchEditModal key={editingBranch.id} branch={editingBranch} busy={busy} onClose={() => setEditingBranch(null)} onSave={onSaveBranch} />
      )}
      {editingDivision && (
        <DivisionEditModal key={editingDivision.id} division={editingDivision} busy={busy} onClose={() => setEditingDivision(null)} onSave={onSaveDivision} />
      )}
    </div>
  );
}
