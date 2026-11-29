"use client";

import { useState, type ReactElement } from "react";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";
import type {
  AdminTenantRowDto,
  AdminTenantsPayload,
  CreatedTenantCredentialsDto,
  SubscriptionPlanTier,
} from "@/lib/admin/admin-types";
import { toast } from "@/lib/ui/toast";
import { formatDate, superAdminApi, TENANT_STATUS_TONES } from "./admin-api";
import { CreateTenantDrawer } from "./CreateTenantDrawer";

export function AdminTenantsShell({
  initialData,
}: {
  initialData: AdminTenantsPayload;
}): ReactElement {
  const [tenants, setTenants] = useState<AdminTenantRowDto[]>(initialData.tenants);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<AdminTenantRowDto | null>(null);
  const [editPlan, setEditPlan] = useState<SubscriptionPlanTier>("FREE_STARTER");
  const [maxUsers, setMaxUsers] = useState("25");
  const [maxBranches, setMaxBranches] = useState("3");
  const [maxWarehouses, setMaxWarehouses] = useState("5");
  const [chPos, setChPos] = useState(true);
  const [chSfa, setChSfa] = useState(true);
  const [chB2b, setChB2b] = useState(true);
  const [chB2c, setChB2c] = useState(true);
  const [busy, setBusy] = useState(false);

  async function refresh(): Promise<void> {
    const fresh = await superAdminApi<AdminTenantsPayload>("/api/admin/tenants");
    setTenants(fresh.tenants);
  }

  function openEditor(t: AdminTenantRowDto): void {
    setEditing(t);
    setEditPlan(t.subscriptionPlan);
    setMaxUsers(String(t.planQuotas.maxUsers));
    setMaxBranches(String(t.planQuotas.maxBranches));
    setMaxWarehouses(String(t.planQuotas.maxWarehouses));
    setChPos(t.enablePosCounter);
    setChSfa(t.enableOrderTakerSfa);
    setChB2b(t.enableB2bRetailerPortal);
    setChB2c(t.enableB2cEndUserPortal);
  }

  async function handleCreate(payload: Record<string, unknown>): Promise<CreatedTenantCredentialsDto | null> {
    setBusy(true);
    try {
      const creds = await superAdminApi<CreatedTenantCredentialsDto>("/api/admin/tenants", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      await refresh();
      toast.success(`Onboarded '${creds.tradeName}'.`);
      return creds;
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveLimits(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      await superAdminApi("/api/admin/tenants", {
        method: "PATCH",
        body: JSON.stringify({
          tenantId: editing.id,
          subscriptionPlan: editPlan,
          planQuotas: {
            maxUsers: Number(maxUsers),
            maxBranches: Number(maxBranches),
            maxWarehouses: Number(maxWarehouses),
          },
          enablePosCounter: chPos,
          enableOrderTakerSfa: chSfa,
          enableB2bRetailerPortal: chB2b,
          enableB2cEndUserPortal: chB2c,
        }),
      });
      await refresh();
      setEditing(null);
      toast.success("Tenant plan quotas & channels updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update tenant.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleSuspend(t: AdminTenantRowDto): Promise<void> {
    const nextStatus = t.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    setBusy(true);
    try {
      const res = await superAdminApi<{ revokedSessionsCount: number }>("/api/admin/tenants", {
        method: "PATCH",
        body: JSON.stringify({ tenantId: t.id, status: nextStatus }),
      });
      await refresh();
      toast.success(
        nextStatus === "SUSPENDED"
          ? `Suspended '${t.tradeName}' (${res.revokedSessionsCount} sessions revoked).`
          : `Reactivated '${t.tradeName}'.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to change tenant status.");
    } finally {
      setBusy(false);
    }
  }

  const q = search.trim().toLowerCase();
  const visible = tenants.filter((t) => {
    if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
    if (!q) return true;
    return (
      t.tradeName.toLowerCase().includes(q) ||
      t.slug.toLowerCase().includes(q) ||
      (t.ownerEmail?.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
            Distributor Tenants
          </h1>
          <p className="text-xs text-muted-foreground">
            Provision new distributor workspaces, manage quotas/channels, or suspend access instantly.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="min-h-11 md:min-h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          + Create Distributor Tenant
        </button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="search"
          enterKeyHint="search"
          aria-label="Search tenants"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search distributor name, slug, or owner email..."
          className="min-h-11 md:min-h-9 flex-1 rounded-xl border border-input bg-input-background px-3.5 text-xs text-foreground"
        />
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-11 md:min-h-9 rounded-xl border border-input bg-input-background px-3 text-xs font-semibold text-foreground"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="TRIAL">Trial</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-2.5 md:hidden">
        {visible.map((t) => (
          <div key={t.id} className="rounded-2xl border border-border-subtle bg-card p-3.5 text-xs space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">{t.tradeName}</p>
                <p className="font-mono text-[11px] text-muted-foreground">/{t.slug} · {t.subscriptionPlan.replaceAll("_", " ")}</p>
              </div>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${TENANT_STATUS_TONES[t.status]}`}>
                {t.status}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Users {t.usersCount}/{t.planQuotas.maxUsers} · Branches {t.branchesCount}/{t.planQuotas.maxBranches} · Warehouses {t.warehousesCount}/{t.planQuotas.maxWarehouses}
            </p>
            <div className="flex gap-2 border-t border-border-subtle pt-2.5">
              <button type="button" disabled={busy} onClick={() => openEditor(t)} className="min-h-11 flex-1 rounded-xl border border-border bg-background font-semibold text-foreground">
                Edit Limits
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleSuspend(t)}
                className={`min-h-11 flex-1 rounded-xl border font-semibold ${
                  t.status === "SUSPENDED"
                    ? "border-success-border bg-success-subtle text-success"
                    : "border-destructive-border bg-destructive-subtle text-destructive"
                }`}
              >
                {t.status === "SUSPENDED" ? "Reactivate" : "Suspend"}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-card-subtle text-[11px] font-semibold uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5">Distributor</th>
              <th className="px-4 py-2.5">Plan &amp; Quotas</th>
              <th className="px-4 py-2.5">Owner</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((t) => (
              <tr key={t.id} className="border-t border-border-subtle hover:bg-card-subtle/50">
                <td className="px-4 py-3">
                  <p className="font-bold text-foreground">{t.tradeName}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">/{t.slug} · QR: {t.qrStoreInviteCode}</p>
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-foreground">{t.subscriptionPlan.replaceAll("_", " ")}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    U:{t.usersCount}/{t.planQuotas.maxUsers} · B:{t.branchesCount}/{t.planQuotas.maxBranches} · W:{t.warehousesCount}/{t.planQuotas.maxWarehouses}
                  </p>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  <p className="font-medium text-foreground">{t.ownerName ?? "-"}</p>
                  <p className="font-mono text-[11px]">{t.ownerEmail ?? "-"} · {formatDate(t.createdAt)}</p>
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${TENANT_STATUS_TONES[t.status]}`}>
                    {t.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button type="button" disabled={busy} onClick={() => openEditor(t)} className="rounded-lg border border-border bg-background px-3 py-1.5 font-semibold text-foreground hover:bg-card-subtle">
                      Limits
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleSuspend(t)}
                      className={`rounded-lg border px-3 py-1.5 font-semibold ${
                        t.status === "SUSPENDED"
                          ? "border-success-border bg-success-subtle text-success"
                          : "border-destructive-border bg-destructive-subtle text-destructive"
                      }`}
                    >
                      {t.status === "SUSPENDED" ? "Reactivate" : "Suspend"}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {createOpen && (
        <CreateTenantDrawer
          open={createOpen}
          busy={busy}
          onClose={() => setCreateOpen(false)}
          onSubmit={handleCreate}
        />
      )}

      <ResponsiveSheet
        open={Boolean(editing)}
        title={editing ? `Plan & Limits — ${editing.tradeName}` : "Edit Limits"}
        onClose={() => setEditing(null)}
        closeDisabled={busy}
        desktopWidthClass="md:max-w-md"
      >
        <form onSubmit={(e) => void handleSaveLimits(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden text-xs">
          <ResponsiveSheetBody className="space-y-3">
            <div>
              <label htmlFor="ed-plan" className="mb-1 block font-semibold">Subscription Tier</label>
              <select id="ed-plan" value={editPlan} onChange={(e) => setEditPlan(e.target.value as SubscriptionPlanTier)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3">
                <option value="FREE_STARTER">Free Starter</option>
                <option value="PROFESSIONAL">Professional</option>
                <option value="ENTERPRISE">Enterprise</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="q-u" className="mb-1 block font-semibold">Max Users</label>
                <input id="q-u" type="number" inputMode="numeric" min={1} value={maxUsers} onChange={(e) => setMaxUsers(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-2.5 font-mono" />
              </div>
              <div>
                <label htmlFor="q-b" className="mb-1 block font-semibold">Branches</label>
                <input id="q-b" type="number" inputMode="numeric" min={1} value={maxBranches} onChange={(e) => setMaxBranches(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-2.5 font-mono" />
              </div>
              <div>
                <label htmlFor="q-w" className="mb-1 block font-semibold">Warehouses</label>
                <input id="q-w" type="number" inputMode="numeric" min={1} value={maxWarehouses} onChange={(e) => setMaxWarehouses(e.target.value)} className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-2.5 font-mono" />
              </div>
            </div>
            <div className="space-y-2 border-t border-border-subtle pt-3">
              <p className="font-semibold text-muted-foreground">Enabled Channels</p>
              <label className="flex items-center gap-2"><input type="checkbox" checked={chPos} onChange={(e) => setChPos(e.target.checked)} className="h-4 w-4 accent-primary" />Counter POS Terminal</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={chSfa} onChange={(e) => setChSfa(e.target.checked)} className="h-4 w-4 accent-primary" />Field Order Taker (SFA)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={chB2b} onChange={(e) => setChB2b(e.target.checked)} className="h-4 w-4 accent-primary" />B2B Retailer Portal</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={chB2c} onChange={(e) => setChB2c(e.target.checked)} className="h-4 w-4 accent-primary" />B2C End-User Storefront</label>
            </div>
          </ResponsiveSheetBody>
          <ResponsiveSheetFooter>
            <button type="button" disabled={busy} onClick={() => setEditing(null)} className="min-h-11 md:min-h-9 rounded-xl border border-border px-4 font-semibold">Cancel</button>
            <button type="submit" disabled={busy} className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-50">Save Limits</button>
          </ResponsiveSheetFooter>
        </form>
      </ResponsiveSheet>
    </section>
  );
}
