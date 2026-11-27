"use client";

import { useRef, useState, type ReactElement } from "react";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import type { PermissionGroupDto, RbacWorkspacePayload } from "@/lib/company/admin/admin-types";
import { adminApi, runAdminAction } from "../admin/admin-format";
import { ApprovalsQueuePanel } from "./ApprovalsQueuePanel";
import { PermissionGroupDrawer } from "./PermissionGroupDrawer";
import { UserOverridesPanel } from "./UserOverridesPanel";

type RbacTab = "GROUPS" | "OVERRIDES" | "APPROVALS";

export function RbacWorkspaceShell({ initialData }: { initialData: RbacWorkspacePayload }): ReactElement {
  const { data, setData } = useWorkspaceQuery({
    apiUrl: initialData.permissions.canManageRbac
      ? ROUTE_API_PREFETCH_MAP["/company/rbac"]
      : "/api/company/rbac?tab=APPROVALS",
    initialData,
  });
  const canManageRbac = data.permissions.canManageRbac;
  const [activeTab, setActiveTab] = useState<RbacTab>(() => (initialData.permissions.canManageRbac ? "GROUPS" : "APPROVALS"));
  const [groupDrawer, setGroupDrawer] = useState<{
    open: boolean;
    editing: PermissionGroupDto | null;
    cloneFrom: PermissionGroupDto | null;
  }>({ open: false, editing: null, cloneFrom: null });
  const [busy, setBusy] = useState(false);
  const loadedTabsRef = useRef<Record<string, boolean>>({
    GROUPS: initialData.permissions.canManageRbac,
    APPROVALS: !initialData.permissions.canManageRbac,
  });

  function ensureRbacTabLoaded(tab: RbacTab): void {
    if (loadedTabsRef.current[tab]) return;
    loadedTabsRef.current[tab] = true;
    void adminApi<RbacWorkspacePayload>(`/api/company/rbac?tab=${tab}`)
      .then((slice) => {
        setData((prev) => ({
          ...prev,
          kpis: slice.kpis,
          groups: slice.groups.length > 0 ? slice.groups : prev.groups,
          members: tab === "OVERRIDES" ? slice.members : prev.members,
          approvals: tab === "APPROVALS" ? slice.approvals : prev.approvals,
        }));
      })
      .catch(() => {
        loadedTabsRef.current[tab] = false;
      });
  }

  function selectTab(tab: RbacTab): void {
    setActiveTab(tab);
    ensureRbacTabLoaded(tab);
  }

  async function refresh(): Promise<void> {
    loadedTabsRef.current = { GROUPS: true, OVERRIDES: true, APPROVALS: true };
    setData(await adminApi<RbacWorkspacePayload>("/api/company/rbac?tab=ALL"));
  }

  async function handleSaveGroup(payload: Record<string, unknown>, isEdit: boolean): Promise<{ ok: boolean; error?: string }> {
    const res = await runAdminAction(setBusy, async () => {
      await adminApi("/api/company/rbac", { method: isEdit ? "PATCH" : "POST", body: JSON.stringify(payload) });
      await refresh();
      return isEdit ? "Permission group updated." : "Permission group created.";
    });
    if (res.ok) setGroupDrawer({ open: false, editing: null, cloneFrom: null });
    return res;
  }

  function handleDeleteGroup(g: PermissionGroupDto): void {
    void runAdminAction(setBusy, async () => {
      await adminApi(`/api/company/rbac?groupId=${encodeURIComponent(g.id)}`, { method: "DELETE" });
      await refresh();
      return `Permission group '${g.groupName}' deleted.`;
    });
  }

  async function handleSaveOverrides(payload: Record<string, unknown>): Promise<{ ok: boolean }> {
    return runAdminAction(setBusy, async () => {
      await adminApi("/api/company/rbac", { method: "PATCH", body: JSON.stringify(payload) });
      await refresh();
      return "User permission overrides saved and active sessions refreshed.";
    });
  }

  function handleResolveApproval(approvalId: string, decision: "APPROVED" | "REJECTED", reason: string): void {
    void runAdminAction(setBusy, async () => {
      await adminApi("/api/company/rbac", {
        method: "PATCH",
        body: JSON.stringify({
          kind: "APPROVAL_DECISION",
          approvalId,
          decision,
          reason: reason.trim() || undefined,
        }),
      });
      await refresh();
      return `Approval request ${decision.toLowerCase()}.`;
    });
  }

  const tabs: RbacTab[] = canManageRbac ? ["GROUPS", "OVERRIDES", "APPROVALS"] : ["APPROVALS"];

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="typo-h1 text-foreground">Roles & Access Control</h1>
          <p className="text-xs text-muted-foreground">Permission groups, per-user GRANT/DENY overrides, and maker-checker approvals.</p>
        </div>
        {canManageRbac && (
          <button
            type="button"
            onClick={() => setGroupDrawer({ open: true, editing: null, cloneFrom: null })}
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover"
          >
            + New Permission Group
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {canManageRbac && (
          <>
            <button type="button" onClick={() => selectTab("GROUPS")} className="rounded-2xl border border-border-subtle bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Permission Groups</p>
              <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{data.kpis.groupsCount}</p>
              <p className="mt-1 text-xs text-muted-foreground">Reusable module.action templates</p>
            </button>
            <button type="button" onMouseEnter={() => ensureRbacTabLoaded("OVERRIDES")} onClick={() => selectTab("OVERRIDES")} className="rounded-2xl border border-border-subtle bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Custom User Overrides</p>
              <p className="mt-1.5 font-mono text-xl font-bold text-primary">{data.kpis.usersWithOverridesCount}</p>
              <p className="mt-1 text-xs text-muted-foreground">Staff with explicit grant/deny rules</p>
            </button>
          </>
        )}
        <button type="button" onMouseEnter={() => ensureRbacTabLoaded("APPROVALS")} onClick={() => selectTab("APPROVALS")} className="rounded-2xl border border-warning-border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-warning">Pending Approvals</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{data.kpis.pendingApprovalsCount}</p>
          <p className="mt-1 text-xs text-muted-foreground">Maker-checker queue awaiting decision</p>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-border-subtle bg-card p-1 shadow-sm">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            onMouseEnter={() => ensureRbacTabLoaded(t)}
            onClick={() => selectTab(t)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${activeTab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-card-subtle hover:text-foreground"}`}
          >
            {t === "GROUPS" ? `Permission Groups (${data.kpis.groupsCount})` : t === "OVERRIDES" ? `User Overrides (${data.members.length || (data.kpis.membersCount ?? 0)})` : `Approvals (${data.kpis.pendingApprovalsCount})`}
          </button>
        ))}
      </div>

      {activeTab === "GROUPS" && canManageRbac && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.groups.map((g) => (
            <div key={g.id} className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm font-bold text-foreground">{g.groupName}</h2>
                  {g.isSystemDefault && (
                    <span className="rounded-full border border-border bg-card-subtle px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">System</span>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{g.description ?? "Custom tenant permission template."}</p>
                <div className="mt-3 flex flex-wrap gap-2 font-mono text-[11px] text-muted-foreground">
                  <span className="rounded-full bg-card-subtle px-2.5 py-0.5 text-foreground">{g.permissionSlugs.length} permissions</span>
                  <span className="rounded-full bg-card-subtle px-2.5 py-0.5 text-foreground">{g.memberCount} members</span>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-end gap-2 border-t border-border-subtle pt-3">
                {!g.isSystemDefault && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteGroup(g)}
                    className="rounded-full border border-destructive-border bg-destructive-subtle px-3 py-1 text-xs font-semibold text-destructive disabled:opacity-50"
                  >
                    Delete
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setGroupDrawer({ open: true, editing: null, cloneFrom: g })}
                  className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-muted-foreground hover:bg-card-subtle hover:text-foreground disabled:opacity-50"
                >
                  Clone
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setGroupDrawer({ open: true, editing: g, cloneFrom: null })}
                  className="rounded-full border border-border bg-background px-3.5 py-1 text-xs font-semibold text-foreground hover:bg-card-subtle disabled:opacity-50"
                >
                  Edit Matrix
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === "OVERRIDES" && canManageRbac && (
        <UserOverridesPanel
          members={data.members}
          catalog={data.catalog}
          groups={data.groups}
          currentUserId={data.currentUserId}
          busy={busy}
          onSave={handleSaveOverrides}
        />
      )}

      {activeTab === "APPROVALS" && (
        <ApprovalsQueuePanel
          approvals={data.approvals}
          currentUserId={data.currentUserId}
          currentUserRole={data.currentUserRole}
          busy={busy}
          onResolve={handleResolveApproval}
        />
      )}

      {groupDrawer.open && canManageRbac && (
        <PermissionGroupDrawer
          key={groupDrawer.editing?.id ?? (groupDrawer.cloneFrom ? `clone-${groupDrawer.cloneFrom.id}` : "new")}
          open={groupDrawer.open}
          editing={groupDrawer.editing}
          cloneFrom={groupDrawer.cloneFrom}
          catalog={data.catalog}
          busy={busy}
          onClose={() => setGroupDrawer({ open: false, editing: null, cloneFrom: null })}
          onSubmit={handleSaveGroup}
        />
      )}
    </section>
  );
}
