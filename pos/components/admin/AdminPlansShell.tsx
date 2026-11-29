"use client";

import { useState, type ReactElement } from "react";
import type {
  AdminPlansPayload,
  AdminTenantRowDto,
  SubscriptionPlanTier,
} from "@/lib/admin/admin-types";
import type {
  AnnouncementAudience,
  NotificationSeverity,
} from "@/lib/notifications/types";
import { toast } from "@/lib/ui/toast";
import { formatDate, superAdminApi } from "./admin-api";

export function AdminPlansShell({
  initialData,
}: {
  initialData: AdminPlansPayload;
}): ReactElement {
  const [data, setData] = useState<AdminPlansPayload>(initialData);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [severity, setSeverity] = useState<NotificationSeverity>("WARNING");
  const [audience, setAudience] = useState<AnnouncementAudience>("ALL_USERS");
  const [isDismissible, setIsDismissible] = useState(true);
  const [busy, setBusy] = useState(false);

  async function refresh(): Promise<void> {
    setData(await superAdminApi<AdminPlansPayload>("/api/admin/plans"));
  }

  async function applyPlanPreset(tenant: AdminTenantRowDto, plan: SubscriptionPlanTier): Promise<void> {
    setBusy(true);
    try {
      await superAdminApi("/api/admin/plans", {
        method: "PATCH",
        body: JSON.stringify({
          tenantId: tenant.id,
          subscriptionPlan: plan,
          planQuotas: data.presets[plan].quotas,
        }),
      });
      await refresh();
      toast.success(`Updated '${tenant.tradeName}' to ${data.presets[plan].label}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update plan.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleChannel(
    tenant: AdminTenantRowDto,
    field: "enablePosCounter" | "enableOrderTakerSfa" | "enableB2bRetailerPortal" | "enableB2cEndUserPortal"
  ): Promise<void> {
    setBusy(true);
    try {
      await superAdminApi("/api/admin/plans", {
        method: "PATCH",
        body: JSON.stringify({ tenantId: tenant.id, [field]: !tenant[field] }),
      });
      await refresh();
      toast.success("Channel toggle updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle channel.");
    } finally {
      setBusy(false);
    }
  }

  async function publishGlobalBroadcast(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setBusy(true);
    try {
      await superAdminApi("/api/announcements", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          message: message.trim(),
          severity,
          audience,
          isDismissible,
          isGlobalPlatform: true,
        }),
      });
      setTitle("");
      setMessage("");
      await refresh();
      toast.success("Global platform announcement broadcast to all tenants.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to publish announcement.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleAnnouncement(id: string, isActive: boolean): Promise<void> {
    setBusy(true);
    try {
      await superAdminApi(`/api/announcements/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !isActive }),
      });
      await refresh();
      toast.success(isActive ? "Announcement paused." : "Announcement activated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update announcement.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
          Plans, Quotas &amp; Global Announcements
        </h1>
        <p className="text-xs text-muted-foreground">
          Configure subscription tiers, channel modules, and platform-wide system ticker broadcasts.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {(Object.keys(data.presets) as SubscriptionPlanTier[]).map((tier) => {
          const p = data.presets[tier];
          return (
            <div key={tier} className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs text-xs space-y-2">
              <p className="text-sm font-bold text-foreground">{p.label}</p>
              <p className="text-muted-foreground">{p.description}</p>
              <div className="flex flex-wrap gap-1.5 pt-1 font-mono text-[11px]">
                <span className="rounded-full bg-card-subtle px-2.5 py-0.5">{p.quotas.maxUsers} Users</span>
                <span className="rounded-full bg-card-subtle px-2.5 py-0.5">{p.quotas.maxBranches} Branches</span>
                <span className="rounded-full bg-card-subtle px-2.5 py-0.5">{p.quotas.maxWarehouses} Warehouses</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-xs space-y-3">
        <h2 className="text-sm font-bold text-foreground">Tenant Plan &amp; Channel Matrix</h2>
        <div className="space-y-2.5">
          {data.tenants.map((t) => (
            <div key={t.id} className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-card-subtle/40 p-3.5 text-xs lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="font-bold text-foreground">{t.tradeName} <span className="font-mono text-muted-foreground">/{t.slug}</span></p>
                <p className="font-mono text-[11px] text-muted-foreground">
                  Usage: {t.usersCount}/{t.planQuotas.maxUsers} users · {t.branchesCount}/{t.planQuotas.maxBranches} branches · {t.warehousesCount}/{t.planQuotas.maxWarehouses} warehouses
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={`Plan for ${t.tradeName}`}
                  disabled={busy}
                  value={t.subscriptionPlan}
                  onChange={(e) => void applyPlanPreset(t, e.target.value as SubscriptionPlanTier)}
                  className="min-h-10 md:min-h-8 rounded-lg border border-input bg-input-background px-2.5 font-semibold text-foreground"
                >
                  <option value="FREE_STARTER">Free Starter</option>
                  <option value="PROFESSIONAL">Professional</option>
                  <option value="ENTERPRISE">Enterprise</option>
                </select>
                {(
                  [
                    ["enablePosCounter", "POS"],
                    ["enableOrderTakerSfa", "SFA"],
                    ["enableB2bRetailerPortal", "B2B"],
                    ["enableB2cEndUserPortal", "B2C"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    disabled={busy}
                    onClick={() => void toggleChannel(t, key)}
                    className={`min-h-10 md:min-h-8 rounded-lg border px-2.5 font-semibold transition ${
                      t[key]
                        ? "border-success-border bg-success-subtle text-success"
                        : "border-border bg-background text-muted-foreground"
                    }`}
                  >
                    {label}: {t[key] ? "ON" : "OFF"}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <form onSubmit={(e) => void publishGlobalBroadcast(e)} className="space-y-3 rounded-2xl border border-border-subtle bg-card p-4 shadow-xs text-xs lg:col-span-5">
          <h2 className="text-sm font-bold text-foreground">Publish Global Platform Ticker</h2>
          <div>
            <label htmlFor="ga-title" className="mb-1 block font-semibold">Title *</label>
            <input id="ga-title" required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Scheduled Maintenance Window" className="min-h-11 md:min-h-9 w-full rounded-xl border border-input bg-input-background px-3" />
          </div>
          <div>
            <label htmlFor="ga-msg" className="mb-1 block font-semibold">Message *</label>
            <textarea id="ga-msg" required rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Broadcast visible across all active distributor workspaces..." className="w-full rounded-xl border border-input bg-input-background px-3 py-2" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select aria-label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value as NotificationSeverity)} className="min-h-11 md:min-h-9 rounded-xl border border-input bg-input-background px-2.5">
              <option value="INFO">Info</option>
              <option value="WARNING">Warning</option>
              <option value="URGENT">Urgent</option>
              <option value="CRITICAL">Critical</option>
            </select>
            <select aria-label="Audience" value={audience} onChange={(e) => setAudience(e.target.value as AnnouncementAudience)} className="min-h-11 md:min-h-9 rounded-xl border border-input bg-input-background px-2.5">
              <option value="ALL_USERS">All Users</option>
              <option value="COMPANY_STAFF_ONLY">Company Staff</option>
              <option value="CUSTOMERS_ONLY">Portal Buyers</option>
            </select>
          </div>
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" checked={isDismissible} onChange={(e) => setIsDismissible(e.target.checked)} className="h-4 w-4 accent-primary" />
            Allow users to dismiss banner
          </label>
          <button type="submit" disabled={busy} className="min-h-11 md:min-h-9 w-full rounded-xl bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
            Broadcast to All Tenants
          </button>
        </form>

        <div className="space-y-2.5 rounded-2xl border border-border-subtle bg-card p-4 shadow-xs text-xs lg:col-span-7">
          <h2 className="text-sm font-bold text-foreground">Active &amp; Recent Global Broadcasts ({data.globalAnnouncements.length})</h2>
          {data.globalAnnouncements.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">No platform-wide announcements published yet.</p>
          ) : (
            data.globalAnnouncements.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-card-subtle/50 p-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-foreground">{a.title}</span>
                    <span className="rounded-full border border-border bg-card px-2 py-0.5 font-mono text-[10px]">{a.severity}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${a.isActive ? "bg-success-subtle text-success" : "bg-muted text-muted-foreground"}`}>
                      {a.isActive ? "LIVE" : "PAUSED"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-muted-foreground">{a.message}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{a.audience} · {formatDate(a.createdAt)}</p>
                </div>
                <button type="button" disabled={busy} onClick={() => void toggleAnnouncement(a.id, a.isActive)} className="min-h-10 md:min-h-8 rounded-lg border border-border bg-background px-3 font-semibold text-foreground">
                  {a.isActive ? "Pause" : "Resume"}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
