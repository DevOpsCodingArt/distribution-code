"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactElement } from "react";
import { MobileKpiGrid, type MobileKpiItem } from "@/components/ui/MobileKpiGrid";
import { ScrollableTabStrip } from "@/components/ui/ScrollableTabStrip";
import { useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import type { RbacWorkspacePayload } from "@/lib/company/admin/admin-types";
import { adminApi, runAdminAction } from "../admin/admin-format";
import { ApprovalsQueuePanel } from "./ApprovalsQueuePanel";
import { MemberDirectorySplit } from "./MemberDirectorySplit";

export type RbacTab = "STAFF" | "CUSTOMERS" | "APPROVALS";

function resolveInitialRbacTab(
  initialTab: RbacTab | undefined,
  canManageRbac: boolean
): { resolvedInitialTab: RbacTab; apiUrl: string } {
  let resolvedInitialTab: RbacTab = canManageRbac ? "STAFF" : "APPROVALS";
  if (initialTab === "APPROVALS") resolvedInitialTab = "APPROVALS";
  else if (initialTab === "CUSTOMERS" && canManageRbac) resolvedInitialTab = "CUSTOMERS";
  const apiUrl = `/api/company/rbac?tab=${resolvedInitialTab}`;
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
  const [busy, setBusy] = useState(false);
  const loadedTabsRef = useRef<Record<string, boolean>>({
    [resolvedInitialTab]: true,
  });

  function ensureTabLoaded(tab: RbacTab): void {
    if (loadedTabsRef.current[tab]) return;
    loadedTabsRef.current[tab] = true;
    void adminApi<RbacWorkspacePayload>(`/api/company/rbac?tab=${tab}`)
      .then((slice) => {
        setData((prev) => ({
          ...prev,
          kpis: slice.kpis,
          members: tab === "STAFF" ? slice.members : prev.members,
          customerMembers: tab === "CUSTOMERS" ? (slice.customerMembers ?? []) : prev.customerMembers,
          approvals: tab === "APPROVALS" ? slice.approvals : prev.approvals,
        }));
      })
      .catch(() => {
        loadedTabsRef.current[tab] = false;
      });
  }

  function selectTab(tab: RbacTab): void {
    setActiveTab(tab);
    ensureTabLoaded(tab);
  }

  async function refresh(): Promise<void> {
    loadedTabsRef.current = { STAFF: true, CUSTOMERS: true, APPROVALS: true };
    setData(await adminApi<RbacWorkspacePayload>("/api/company/rbac?tab=ALL"));
    router.refresh();
  }

  async function handleSaveDirectAccess(payload: {
    membershipId: string;
    permissionSlugs: string[];
    isActive: boolean;
  }): Promise<{ ok: boolean; error?: string }> {
    return runAdminAction(setBusy, async () => {
      await adminApi("/api/company/rbac", {
        method: "PATCH",
        body: JSON.stringify({ kind: "DIRECT_USER_ACCESS", ...payload }),
      });
      await refresh();
      return "Access permissions updated.";
    });
  }

  function handleResolveApproval(
    approvalId: string,
    decision: "APPROVED" | "REJECTED",
    reason: string
  ): void {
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

  const tabs: RbacTab[] = canManageRbac ? ["STAFF", "CUSTOMERS", "APPROVALS"] : ["APPROVALS"];
  const staffCount = data.members.length || (data.kpis.membersCount ?? 0);
  const customerCount = (data.customerMembers?.length ?? 0) || (data.kpis.customersCount ?? 0);

  const mobileKpis: MobileKpiItem[] = [
    ...(canManageRbac
      ? [
          { id: "stf", label: "Staff", value: String(staffCount), sub: "Team access", onClick: () => selectTab("STAFF") },
          { id: "cus", label: "Customers", value: String(customerCount), sub: "Portal accounts", valueClass: "text-primary", onClick: () => selectTab("CUSTOMERS") },
        ]
      : []),
    { id: "app", label: "Approvals", value: String(data.kpis.pendingApprovalsCount), sub: "Pending queue", valueClass: "text-warning", borderClass: "border-warning-border", onClick: () => selectTab("APPROVALS") },
  ];

  return (
    <section className="space-y-3.5 sm:space-y-4">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
          Roles &amp; Access Control
        </h1>
        <p className="text-xs text-muted-foreground">
          Simple dropdown permissions for Staff and Customer Portal accounts, plus manager approvals.
        </p>
      </div>

      <MobileKpiGrid items={mobileKpis} />

      <div className="hidden md:grid md:grid-cols-3 gap-3">
        {canManageRbac && (
          <>
            <button
              type="button"
              onClick={() => selectTab("STAFF")}
              className="rounded-2xl border border-border bg-card p-3.5 text-left transition-colors hover:border-primary/50 cursor-pointer"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Staff Access</p>
              <p className="mt-1 font-mono text-xl font-bold text-foreground">{staffCount}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">POS, sales, warehouse &amp; finance staff</p>
            </button>
            <button
              type="button"
              onMouseEnter={() => ensureTabLoaded("CUSTOMERS")}
              onClick={() => selectTab("CUSTOMERS")}
              className="rounded-2xl border border-border bg-card p-3.5 text-left transition-colors hover:border-primary/50 cursor-pointer"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Customer Portals</p>
              <p className="mt-1 font-mono text-xl font-bold text-primary">{customerCount}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">B2B retailers &amp; B2C buyer logins</p>
            </button>
          </>
        )}
        <button
          type="button"
          onMouseEnter={() => ensureTabLoaded("APPROVALS")}
          onClick={() => selectTab("APPROVALS")}
          className="rounded-2xl border border-warning-border bg-card p-3.5 text-left transition-colors hover:border-warning cursor-pointer"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-warning">Pending Approvals</p>
          <p className="mt-1 font-mono text-xl font-bold text-foreground">{data.kpis.pendingApprovalsCount}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Maker-checker queue</p>
        </button>
      </div>

      <ScrollableTabStrip
        tabs={tabs.map((t) => ({
          id: t,
          label: t === "STAFF" ? "Staff Access" : t === "CUSTOMERS" ? "Customer Access" : "Approvals",
          count:
            t === "STAFF"
              ? staffCount
              : t === "CUSTOMERS"
                ? customerCount
                : data.kpis.pendingApprovalsCount,
        }))}
        activeId={activeTab}
        onHover={ensureTabLoaded}
        onSelect={selectTab}
        ariaLabel="Access control sections"
      />

      {activeTab === "STAFF" && canManageRbac && (
        <MemberDirectorySplit
          members={data.members}
          audience="STAFF"
          currentUserId={data.currentUserId}
          actorPermissions={actorPermissions}
          isOwnerActor={isOwnerActor}
          busy={busy}
          onSave={handleSaveDirectAccess}
        />
      )}

      {activeTab === "CUSTOMERS" && canManageRbac && (
        <MemberDirectorySplit
          members={data.customerMembers ?? []}
          audience="CUSTOMER"
          currentUserId={data.currentUserId}
          actorPermissions={actorPermissions}
          isOwnerActor={isOwnerActor}
          busy={busy}
          onSave={handleSaveDirectAccess}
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
