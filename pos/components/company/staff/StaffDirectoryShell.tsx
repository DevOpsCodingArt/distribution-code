"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import type { StaffMemberRowDto, StaffWorkspacePayload } from "@/lib/company/admin/admin-types";
import { adminApi, ROLE_LABELS, runAdminAction } from "../admin/admin-format";
import { StaffMemberDrawer } from "./StaffMemberDrawer";
import { FieldAssignmentsPanel, StaffDirectoryTable } from "./StaffTablesPanel";

type StaffTabMode = "DIRECTORY" | "ASSIGNMENTS";
type RoleBucket = "ALL" | "FIELD" | "OFFICE" | "MANAGEMENT" | "INACTIVE";

const FIELD_SET = new Set(["ORDER_TAKER_SFA", "VAN_SALESMAN", "DELIVERY_DRIVER"]);
const MGMT_SET = new Set(["OWNER_CEO", "OPERATIONS_MANAGER"]);

function StaffKpiStrip({
  kpis,
  onSelectBucket,
  onOpenAssignments,
}: {
  kpis: StaffWorkspacePayload["kpis"];
  onSelectBucket: (b: RoleBucket) => void;
  onOpenAssignments: () => void;
}): ReactElement {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <button type="button" onClick={() => onSelectBucket("ALL")} className="rounded-2xl border border-border-subtle bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Active Team</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{kpis.activeTeamCount}</p>
        <p className="mt-1 text-xs text-muted-foreground">{kpis.inactiveTeamCount} suspended</p>
      </button>
      <button type="button" onClick={() => onSelectBucket("FIELD")} className="rounded-2xl border border-border-subtle bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Field Force</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-primary">{kpis.fieldForceCount}</p>
        <p className="mt-1 text-xs text-muted-foreground">Order takers, van & delivery</p>
      </button>
      <button type="button" onClick={() => onSelectBucket("OFFICE")} className="rounded-2xl border border-border-subtle bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Counter & Office</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{kpis.officeCounterCount}</p>
        <p className="mt-1 text-xs text-muted-foreground">POS, warehouse, finance & ops</p>
      </button>
      <button type="button" onClick={onOpenAssignments} className="rounded-2xl border border-warning-border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-warning">Unassigned Beats / Vans</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{kpis.unassignedFieldSlotsCount}</p>
        <p className="mt-1 text-xs text-muted-foreground">Open route & vehicle slots</p>
      </button>
    </div>
  );
}

export function StaffDirectoryShell({ initialData }: { initialData: StaffWorkspacePayload }): ReactElement {
  const { data, setData } = useWorkspaceQuery({
    apiUrl: ROUTE_API_PREFETCH_MAP["/company/staff"],
    initialData,
  });
  const [activeTab, setActiveTab] = useState<StaffTabMode>("DIRECTORY");
  const [roleBucket, setRoleBucket] = useState<RoleBucket>("ALL");
  const [search, setSearch] = useState("");
  const [drawer, setDrawer] = useState<{ open: boolean; editing: StaffMemberRowDto | null }>({ open: false, editing: null });
  const [busy, setBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const loadedRef = useRef<{ assign: boolean; pickers: boolean }>({
    assign: initialData.beats.length > 0 || initialData.vehicles.length > 0,
    pickers: initialData.branches.length > 0,
  });

  function ensureAssignmentsLoaded(): void {
    if (loadedRef.current.assign) return;
    loadedRef.current.assign = true;
    void adminApi<StaffWorkspacePayload>("/api/company/staff?tab=ASSIGNMENTS")
      .then((s) => setData((prev) => ({ ...prev, kpis: s.kpis, beats: s.beats, vehicles: s.vehicles })))
      .catch(() => { loadedRef.current.assign = false; });
  }

  function openStaffDrawer(editing: StaffMemberRowDto | null): void {
    setDrawer({ open: true, editing });
    if (!loadedRef.current.pickers) {
      loadedRef.current.pickers = true;
      void adminApi<StaffWorkspacePayload>("/api/company/staff?tab=PICKERS")
        .then((s) => setData((prev) => ({ ...prev, branches: s.branches, divisions: s.divisions, permissionGroups: s.permissionGroups })))
        .catch(() => { loadedRef.current.pickers = false; });
    }
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function refresh(): Promise<void> {
    loadedRef.current = { assign: true, pickers: true };
    setData(await adminApi<StaffWorkspacePayload>("/api/company/staff?tab=ALL"));
  }

  const q = search.trim().toLowerCase();
  const filteredMembers = data.members.filter((m) => {
    if (roleBucket === "INACTIVE" && m.isActive) return false;
    if (roleBucket !== "INACTIVE" && roleBucket !== "ALL" && !m.isActive) return false;
    if (roleBucket === "FIELD" && !FIELD_SET.has(m.roleType)) return false;
    if (roleBucket === "MANAGEMENT" && !MGMT_SET.has(m.roleType)) return false;
    if (roleBucket === "OFFICE" && (FIELD_SET.has(m.roleType) || MGMT_SET.has(m.roleType))) return false;
    if (!q) return true;
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q) ||
      (m.email?.toLowerCase().includes(q) ?? false) ||
      (m.employeeCode?.toLowerCase().includes(q) ?? false) ||
      ROLE_LABELS[m.roleType].toLowerCase().includes(q) ||
      (m.branchName?.toLowerCase().includes(q) ?? false)
    );
  });

  async function handleSaveStaff(payload: Record<string, unknown>, isEdit: boolean): Promise<{ ok: boolean; error?: string }> {
    const res = await runAdminAction(setBusy, async () => {
      await adminApi("/api/company/staff", { method: isEdit ? "PATCH" : "POST", body: JSON.stringify(payload) });
      await refresh();
      return isEdit ? "Staff member updated." : "Team member onboarded.";
    });
    if (res.ok) setDrawer({ open: false, editing: null });
    return res;
  }

  function handleToggleStatus(m: StaffMemberRowDto): void {
    void runAdminAction(setBusy, async () => {
      await adminApi("/api/company/staff", {
        method: "PATCH",
        body: JSON.stringify({ kind: "TOGGLE_STATUS", membershipId: m.membershipId, isActive: !m.isActive }),
      });
      await refresh();
      return m.isActive ? `${m.fullName} suspended and active sessions revoked.` : `${m.fullName} reactivated.`;
    });
  }

  function handleAssign(targetType: "BEAT_ORDER_TAKER" | "BEAT_DRIVER" | "VEHICLE_DRIVER", targetId: string, userId: string | null): void {
    void runAdminAction(setBusy, async () => {
      await adminApi("/api/company/staff", {
        method: "PATCH",
        body: JSON.stringify({ kind: "FIELD_ASSIGNMENT", targetType, targetId, userId }),
      });
      await refresh();
      return "Field assignment updated.";
    });
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-3">
          <h1 className="typo-h1 text-foreground">Team Members</h1>
          <span className="rounded-full bg-card-subtle px-3 py-1 text-xs font-semibold text-muted-foreground">F10</span>
        </div>

        <div className="relative w-full max-w-xl flex-1">
          <input
            ref={searchRef}
            aria-label="Search team member name, phone, code, role, or branch"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, employee code, role, or branch..."
            className="w-full rounded-full border border-input bg-card py-2.5 pl-4 pr-14 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-kbd-border bg-kbd-bg px-1.5 py-0.5 font-mono text-[11px] font-semibold text-kbd-foreground">
            ⌘K
          </kbd>
        </div>

        <button
          type="button"
          onClick={() => openStaffDrawer(null)}
          className="shrink-0 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover"
        >
          + Onboard Staff
        </button>
      </div>

      <StaffKpiStrip
        kpis={data.kpis}
        onSelectBucket={(b) => {
          setActiveTab("DIRECTORY");
          setRoleBucket(b);
        }}
        onOpenAssignments={() => {
          ensureAssignmentsLoaded();
          setActiveTab("ASSIGNMENTS");
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 rounded-full border border-border-subtle bg-card p-1 shadow-sm">
          {(["DIRECTORY", "ASSIGNMENTS"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onMouseEnter={() => { if (t === "ASSIGNMENTS") ensureAssignmentsLoaded(); }}
              onClick={() => { if (t === "ASSIGNMENTS") ensureAssignmentsLoaded(); setActiveTab(t); }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${activeTab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-card-subtle hover:text-foreground"}`}
            >
              {t === "DIRECTORY" ? `Team Directory (${filteredMembers.length})` : `Beats & Fleet (${(data.beats.length + data.vehicles.length) || (data.kpis.assignmentsCount ?? 0)})`}
            </button>
          ))}
        </div>

        {activeTab === "DIRECTORY" && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
            {(["ALL", "FIELD", "OFFICE", "MANAGEMENT", "INACTIVE"] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setRoleBucket(b)}
                className={`rounded-full border px-3 py-1 transition-colors ${roleBucket === b ? "border-primary bg-primary-subtle text-primary" : "border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}
              >
                {b === "ALL" ? "All" : b === "FIELD" ? "Field" : b === "OFFICE" ? "Office / Counter" : b === "MANAGEMENT" ? "Management" : "Suspended"}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === "DIRECTORY" ? (
        <StaffDirectoryTable
          members={filteredMembers}
          busy={busy}
          onEdit={(m) => openStaffDrawer(m)}
          onToggleStatus={handleToggleStatus}
        />
      ) : (
        <FieldAssignmentsPanel
          beats={data.beats}
          vehicles={data.vehicles}
          members={data.members}
          busy={busy}
          onAssign={handleAssign}
        />
      )}

      {drawer.open && (
        <StaffMemberDrawer
          key={drawer.editing?.membershipId ?? "new"}
          open={drawer.open}
          editing={drawer.editing}
          branches={data.branches}
          divisions={data.divisions}
          permissionGroups={data.permissionGroups}
          busy={busy}
          onClose={() => setDrawer({ open: false, editing: null })}
          onSubmit={handleSaveStaff}
        />
      )}
    </section>
  );
}
