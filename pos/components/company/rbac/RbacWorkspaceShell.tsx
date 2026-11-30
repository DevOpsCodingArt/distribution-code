"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactElement } from "react";
import { MobileKpiGrid, type MobileKpiItem } from "@/components/ui/MobileKpiGrid";
import { ScrollableTabStrip } from "@/components/ui/ScrollableTabStrip";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import type { RbacWorkspacePayload } from "@/lib/company/admin/admin-types";
import { adminApi, runAdminAction } from "../admin/admin-format";
import { ApprovalsQueuePanel } from "./ApprovalsQueuePanel";
import { RoleMatrixPanel } from "./RoleMatrixPanel";
import { RoleStudioPanel } from "./RoleStudioPanel";
import { StaffAccessPanel } from "./StaffAccessPanel";

export type RbacTab = "GROUPS" | "MATRIX" | "OVERRIDES" | "APPROVALS";

function resolveInitialRbacTab(
  initialTab: RbacTab | undefined,
  canManageRbac: boolean
): { resolvedInitialTab: RbacTab; apiUrl: string } {
  let resolvedInitialTab: RbacTab = canManageRbac ? "GROUPS" : "APPROVALS";
  if (initialTab === "APPROVALS") resolvedInitialTab = "APPROVALS";
  else if ((initialTab === "OVERRIDES" || initialTab === "MATRIX") && canManageRbac) {
    resolvedInitialTab = initialTab;
  }
  const apiUrl =
    resolvedInitialTab === "GROUPS" || resolvedInitialTab === "MATRIX"
      ? ROUTE_API_PREFETCH_MAP["/company/rbac"]
      : `/api/company/rbac?tab=${resolvedInitialTab}`;
  return { resolvedInitialTab, apiUrl };
}

export function RbacWorkspaceShell({
  initialData,
  initialTab,
}: {
  initialData: RbacWorkspacePayload;
  initialTab?: RbacTab;
}): ReactElement {
  const router = useRouter();
  const { resolvedInitialTab, apiUrl } = resolveInitialRbacTab(
    initialTab,
    initialData.permissions.canManageRbac
  );

  const { data, setData } = useWorkspaceQuery({ apiUrl, initialData });
  const canManageRbac = data.permissions.canManageRbac;
  const isOwnerActor = data.currentUserRole === "OWNER_CEO";
  const actorPermissions = data.currentUserPermissions ?? [];

  const [activeTab, setActiveTab] = useState<RbacTab>(resolvedInitialTab);
  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => data.groups[0]?.id ?? "");
  const [selectedMembershipId, setSelectedMembershipId] = useState<string>(
    () => data.members[0]?.membershipId ?? ""
  );
  const [busy, setBusy] = useState(false);
  const loadedTabsRef = useRef<Record<string, boolean>>({
    [resolvedInitialTab]: true,
    GROUPS: resolvedInitialTab === "GROUPS" || resolvedInitialTab === "MATRIX",
    MATRIX: resolvedInitialTab === "GROUPS" || resolvedInitialTab === "MATRIX",
  });

  function ensureTabLoaded(tab: RbacTab): void {
    const fetchTab = tab === "MATRIX" ? "GROUPS" : tab;
    if (loadedTabsRef.current[fetchTab]) return;
    loadedTabsRef.current[fetchTab] = true;
    void adminApi<RbacWorkspacePayload>(`/api/company/rbac?tab=${fetchTab}`)
      .then((slice) => {
        setData((prev) => ({
          ...prev,
          kpis: slice.kpis,
          groups: slice.groups.length > 0 ? slice.groups : prev.groups,
          members: slice.members.length > 0 ? slice.members : prev.members,
          approvals: fetchTab === "APPROVALS" ? slice.approvals : prev.approvals,
        }));
      })
      .catch(() => {
        loadedTabsRef.current[fetchTab] = false;
      });
  }

  function selectTab(tab: RbacTab): void {
    setActiveTab(tab);
    ensureTabLoaded(tab);
  }

  async function refresh(): Promise<void> {
    loadedTabsRef.current = { GROUPS: true, MATRIX: true, OVERRIDES: true, APPROVALS: true };
    const next = await adminApi<RbacWorkspacePayload>("/api/company/rbac?tab=ALL");
    setData(next);
    router.refresh();
  }

  async function handleSaveRole(
    payload: Record<string, unknown>,
    isEdit: boolean
  ): Promise<{ ok: boolean; error?: string; groupId?: string }> {
    let savedId: string | undefined;
    const res = await runAdminAction(setBusy, async () => {
      const out = await adminApi<{ groupId: string }>("/api/company/rbac", {
        method: isEdit ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      savedId = out.groupId;
      await refresh();
      return isEdit ? "Role permissions updated and sessions synced." : "New role created.";
    });
    return { ...res, groupId: savedId };
  }

  async function handleDeleteRole(
    groupId: string,
    reassignToGroupId: string | null
  ): Promise<{ ok: boolean; error?: string }> {
    return runAdminAction(setBusy, async () => {
      const params = new URLSearchParams({ groupId });
      if (reassignToGroupId) params.set("reassignToGroupId", reassignToGroupId);
      await adminApi(`/api/company/rbac?${params.toString()}`, { method: "DELETE" });
      await refresh();
      return "Role deleted and team assignments updated.";
    });
  }

  async function handleAssignMembers(
    groupId: string,
    membershipIds: string[]
  ): Promise<{ ok: boolean; error?: string }> {
    return runAdminAction(setBusy, async () => {
      await adminApi("/api/company/rbac", {
        method: "PATCH",
        body: JSON.stringify({ kind: "ASSIGN_MEMBERS", groupId, membershipIds }),
      });
      await refresh();
      return "Team member assigned to role.";
    });
  }

  async function handleSaveOverrides(
    payload: Record<string, unknown>
  ): Promise<{ ok: boolean; error?: string }> {
    return runAdminAction(setBusy, async () => {
      await adminApi("/api/company/rbac", { method: "PATCH", body: JSON.stringify(payload) });
      await refresh();
      return "Member access & exceptions saved.";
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

  const tabs: RbacTab[] = canManageRbac ? ["GROUPS", "MATRIX", "OVERRIDES", "APPROVALS"] : ["APPROVALS"];
  const membersTotal = data.members.length || (data.kpis.membersCount ?? 0);

  const mobileKpis: MobileKpiItem[] = [
    ...(canManageRbac
      ? [
          { id: "roles", label: "Roles", value: String(data.kpis.groupsCount), sub: "Access templates", onClick: () => selectTab("GROUPS") },
          { id: "staff", label: "Team", value: String(membersTotal), sub: `${data.kpis.usersWithOverridesCount} w/ exceptions`, valueClass: "text-primary", onClick: () => selectTab("OVERRIDES") },
        ]
      : []),
    { id: "app", label: "Pending Approvals", value: String(data.kpis.pendingApprovalsCount), sub: "Maker-checker queue", valueClass: "text-warning", borderClass: "border-warning-border", onClick: () => selectTab("APPROVALS") },
  ];

  return (
    <section className="space-y-3.5 sm:space-y-4">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
          Roles &amp; Access Control
        </h1>
        <p className="text-xs text-muted-foreground">
          Configure role permissions with live screen previews, compare roles side-by-side, and manage per-user exceptions.
        </p>
      </div>

      <MobileKpiGrid items={mobileKpis} />

      <div className="hidden md:grid md:grid-cols-4 gap-3">
        {canManageRbac && (
          <>
            <button type="button" onClick={() => selectTab("GROUPS")} className="rounded-2xl border border-border bg-card p-3.5 text-left transition-colors hover:border-primary/50 cursor-pointer">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Active Roles</p>
              <p className="mt-1 font-mono text-xl font-bold text-foreground">{data.kpis.groupsCount}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Built-in &amp; custom roles</p>
            </button>
            <button type="button" onClick={() => selectTab("MATRIX")} className="rounded-2xl border border-border bg-card p-3.5 text-left transition-colors hover:border-primary/50 cursor-pointer">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Team Covered</p>
              <p className="mt-1 font-mono text-xl font-bold text-foreground">{membersTotal}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Compare access side-by-side</p>
            </button>
            <button type="button" onMouseEnter={() => ensureTabLoaded("OVERRIDES")} onClick={() => selectTab("OVERRIDES")} className="rounded-2xl border border-border bg-card p-3.5 text-left transition-colors hover:border-primary/50 cursor-pointer">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Staff Exceptions</p>
              <p className="mt-1 font-mono text-xl font-bold text-primary">{data.kpis.usersWithOverridesCount}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Per-user grants or blocks</p>
            </button>
          </>
        )}
        <button type="button" onMouseEnter={() => ensureTabLoaded("APPROVALS")} onClick={() => selectTab("APPROVALS")} className="rounded-2xl border border-warning-border bg-card p-3.5 text-left transition-colors hover:border-warning cursor-pointer">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-warning">Pending Approvals</p>
          <p className="mt-1 font-mono text-xl font-bold text-foreground">{data.kpis.pendingApprovalsCount}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Maker-checker queue</p>
        </button>
      </div>

      <ScrollableTabStrip
        tabs={tabs.map((t) => ({
          id: t,
          label:
            t === "GROUPS"
              ? "Role Studio"
              : t === "MATRIX"
                ? "Compare Matrix"
                : t === "OVERRIDES"
                  ? "Staff Access"
                  : "Approvals",
          count:
            t === "GROUPS"
              ? data.kpis.groupsCount
              : t === "OVERRIDES"
                ? membersTotal
                : t === "APPROVALS"
                  ? data.kpis.pendingApprovalsCount
                  : undefined,
        }))}
        activeId={activeTab}
        onHover={ensureTabLoaded}
        onSelect={selectTab}
        ariaLabel="RBAC workspace views"
      />

      {activeTab === "GROUPS" && canManageRbac && (
        <RoleStudioPanel
          groups={data.groups}
          members={data.members}
          catalog={data.catalog}
          selectedGroupId={selectedGroupId}
          actorPermissions={actorPermissions}
          isOwnerActor={isOwnerActor}
          busy={busy}
          onSelectGroup={setSelectedGroupId}
          onSaveRole={handleSaveRole}
          onDeleteRole={handleDeleteRole}
          onAssignMembers={handleAssignMembers}
          onOpenMemberAccess={(membershipId) => {
            setSelectedMembershipId(membershipId);
            selectTab("OVERRIDES");
          }}
        />
      )}

      {activeTab === "MATRIX" && canManageRbac && (
        <RoleMatrixPanel
          groups={data.groups}
          catalog={data.catalog}
          onInspectRole={(groupId) => {
            setSelectedGroupId(groupId);
            selectTab("GROUPS");
          }}
        />
      )}

      {activeTab === "OVERRIDES" && canManageRbac && (
        <StaffAccessPanel
          members={data.members}
          catalog={data.catalog}
          groups={data.groups}
          selectedMembershipId={selectedMembershipId}
          currentUserId={data.currentUserId}
          actorPermissions={actorPermissions}
          isOwnerActor={isOwnerActor}
          busy={busy}
          onSelectMember={setSelectedMembershipId}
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
    </section>
  );
}
