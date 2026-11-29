"use client";

import { useState, type ReactElement } from "react";
import type {
  PermissionCatalogItemDto,
  PermissionGroupDto,
  RbacMemberDto,
} from "@/lib/company/admin/admin-types";
import { ROLE_LABELS } from "../admin/admin-format";

type TriState = "INHERIT" | "GRANT" | "DENY";
type PermViewFilter = "ALL" | "OVERRIDES" | "SENSITIVE";

function buildOverrideMap(member: RbacMemberDto | null): Record<string, TriState> {
  const out: Record<string, TriState> = {};
  if (!member) return out;
  for (const ov of member.overrides) out[ov.slug] = ov.isGranted ? "GRANT" : "DENY";
  return out;
}

function MemberOverrideEditor({
  member,
  catalog,
  groups,
  currentUserId,
  busy,
  onSave,
}: {
  member: RbacMemberDto;
  catalog: PermissionCatalogItemDto[];
  groups: PermissionGroupDto[];
  currentUserId: string;
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
}): ReactElement {
  const [groupId, setGroupId] = useState<string>(() => member.permissionGroupId ?? "");
  const [states, setStates] = useState<Record<string, TriState>>(() => buildOverrideMap(member));
  const [reason, setReason] = useState("");
  const [permSearch, setPermSearch] = useState("");
  const [viewFilter, setViewFilter] = useState<PermViewFilter>("ALL");

  const activeGroup = groups.find((g) => g.id === groupId);
  const baseSet = new Set(activeGroup && activeGroup.permissionSlugs.length > 0 ? activeGroup.permissionSlugs : member.baseSlugs);

  const grantCount = Object.values(states).filter((v) => v === "GRANT").length;
  const denyCount = Object.values(states).filter((v) => v === "DENY").length;
  const effectiveCount = catalog.filter((item) => {
    const st = states[item.slug] ?? "INHERIT";
    return st === "GRANT" ? true : st === "DENY" ? false : baseSet.has(item.slug);
  }).length;

  const q = permSearch.trim().toLowerCase();
  const byModule = new Map<string, PermissionCatalogItemDto[]>();
  for (const item of catalog) {
    const hasOv = Boolean(states[item.slug]);
    if (viewFilter === "OVERRIDES" && !hasOv) continue;
    if (viewFilter === "SENSITIVE" && !item.isSensitiveFinancialOrCost) continue;
    if (
      q &&
      !item.slug.toLowerCase().includes(q) &&
      !item.moduleName.toLowerCase().includes(q) &&
      !item.description.toLowerCase().includes(q)
    ) {
      continue;
    }
    const list = byModule.get(item.moduleName) ?? [];
    list.push(item);
    byModule.set(item.moduleName, list);
  }

  function setSlugState(slug: string, next: TriState): void {
    setStates((prev) => {
      const copy = { ...prev };
      if (next === "INHERIT") delete copy[slug];
      else copy[slug] = next;
      return copy;
    });
  }

  async function handleSave(): Promise<void> {
    const overrides = Object.entries(states).map(([slug, st]) => ({
      slug,
      isGranted: st === "GRANT",
      reason: reason.trim() || null,
    }));
    await onSave({
      kind: "USER_OVERRIDES",
      membershipId: member.membershipId,
      permissionGroupId: groupId || null,
      overrides,
    });
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
      <div className="flex flex-col gap-3 border-b border-border-subtle pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-bold text-foreground">{member.fullName}</h3>
          <p className="font-mono text-xs text-muted-foreground">
            {ROLE_LABELS[member.roleType]} · {member.phone}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Assigned Permission Group"
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            className="min-h-11 md:min-h-0 flex-1 sm:flex-none rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs font-semibold text-foreground"
          >
            <option value="">Role Defaults</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.groupName}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSave()}
            className="min-h-11 md:min-h-0 flex-1 sm:flex-none rounded-xl md:rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
          >
            Save Overrides
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-card-subtle px-3.5 py-2 font-mono text-[11px]">
        <span className="text-muted-foreground">Base: <strong className="text-foreground">{baseSet.size}</strong></span>
        <span className="text-success">+{grantCount} Grants</span>
        <span className="text-destructive">-{denyCount} Denies</span>
        <span className="ml-auto font-bold text-primary">Effective: {effectiveCount}</span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input
          aria-label="Audit reason for override"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Audit reason (optional)..."
          className="min-h-11 md:min-h-0 rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground"
        />
        <input
          type="search"
          enterKeyHint="search"
          aria-label="Search permissions"
          value={permSearch}
          onChange={(e) => setPermSearch(e.target.value)}
          placeholder="Search module or permission slug..."
          className="min-h-11 md:min-h-0 rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground"
        />
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs font-semibold no-scrollbar">
        {(["ALL", "OVERRIDES", "SENSITIVE"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setViewFilter(f)}
            className={`min-h-11 md:min-h-0 shrink-0 rounded-full border px-3.5 md:px-3 py-1 transition-colors ${
              viewFilter === f
                ? "border-primary bg-primary-subtle text-primary"
                : "border-border-subtle bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {f === "ALL" ? "All Permissions" : f === "OVERRIDES" ? "Overrides Only" : "Sensitive Only"}
          </button>
        ))}
      </div>

      <div className="max-h-[52vh] space-y-3 overflow-y-auto pr-1">
        {[...byModule.entries()].map(([mod, items]) => (
          <div key={mod} className="space-y-1.5">
            <p className="px-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              {mod} ({items.length})
            </p>
            {items.map((item) => {
              const st: TriState = states[item.slug] ?? "INHERIT";
              const effective = st === "GRANT" ? true : st === "DENY" ? false : baseSet.has(item.slug);
              const selfRbacLocked = member.userId === currentUserId && item.slug === "rbac.manage_users";
              return (
                <div key={item.slug} className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-card-subtle px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-foreground">{item.slug}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          effective
                            ? "border-success-border bg-success-subtle text-success"
                            : "border-border bg-muted text-muted-foreground"
                        }`}
                      >
                        {effective ? "Allowed" : "Blocked"}
                      </span>
                      {item.isSensitiveFinancialOrCost && (
                        <span className="rounded bg-warning-subtle px-1.5 py-0.5 text-[10px] font-bold text-warning">Sensitive</span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">{item.description}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 rounded-full border border-border bg-card p-0.5 text-[11px] font-semibold">
                    {(["INHERIT", "GRANT", "DENY"] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        disabled={selfRbacLocked && opt === "DENY"}
                        onClick={() => setSlugState(item.slug, opt)}
                        className={`min-h-11 md:min-h-0 flex-1 sm:flex-none rounded-full px-3 py-1 transition-colors disabled:opacity-35 ${
                          st === opt
                            ? opt === "GRANT"
                              ? "bg-success text-success-foreground"
                              : opt === "DENY"
                                ? "bg-destructive text-destructive-foreground"
                                : "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {opt === "INHERIT" ? "Inherit" : opt === "GRANT" ? "Grant" : "Deny"}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function UserOverridesPanel({
  members,
  catalog,
  groups,
  currentUserId,
  busy,
  onSave,
}: {
  members: RbacMemberDto[];
  catalog: PermissionCatalogItemDto[];
  groups: PermissionGroupDto[];
  currentUserId: string;
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
}): ReactElement {
  const [selectedId, setSelectedId] = useState<string>(() => members[0]?.membershipId ?? "");
  const [memberSearch, setMemberSearch] = useState("");
  const mq = memberSearch.trim().toLowerCase();
  const visibleMembers = members.filter((m) =>
    !mq ? true : m.fullName.toLowerCase().includes(mq) || m.phone.includes(mq) || ROLE_LABELS[m.roleType].toLowerCase().includes(mq)
  );
  const activeMember = members.find((m) => m.membershipId === selectedId) ?? visibleMembers[0] ?? members[0] ?? null;

  if (!activeMember) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center text-xs text-muted-foreground">
        No staff members found in this organization.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="rounded-2xl border border-border-subtle bg-card p-3 shadow-xs lg:hidden">
        <label htmlFor="mob-rbac-member" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Select Team Member
        </label>
        <select
          id="mob-rbac-member"
          value={activeMember.membershipId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-base font-semibold text-foreground"
        >
          {members.map((m) => (
            <option key={m.membershipId} value={m.membershipId}>
              {m.fullName} · {ROLE_LABELS[m.roleType]}{m.overrides.length > 0 ? ` (${m.overrides.length})` : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="hidden lg:block space-y-2 rounded-2xl border border-border-subtle bg-card p-3 shadow-sm lg:col-span-4">
        <p className="px-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Select Team Member</p>
        <input
          aria-label="Search staff members"
          value={memberSearch}
          onChange={(e) => setMemberSearch(e.target.value)}
          placeholder="Search name, phone, or role..."
          className="w-full rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground"
        />
        <div className="max-h-[56vh] space-y-1 overflow-y-auto">
          {visibleMembers.map((m) => (
            <button
              key={m.membershipId}
              type="button"
              onClick={() => setSelectedId(m.membershipId)}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-colors ${
                activeMember.membershipId === m.membershipId
                  ? "border-primary bg-primary-subtle"
                  : "border-transparent hover:bg-card-subtle"
              }`}
            >
              <div>
                <p className="text-xs font-bold text-foreground">{m.fullName}</p>
                <p className="text-[11px] text-muted-foreground">{ROLE_LABELS[m.roleType]}</p>
              </div>
              {m.overrides.length > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 font-mono text-[10px] font-bold text-primary-foreground">
                  {m.overrides.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-8">
        <MemberOverrideEditor
          key={`${activeMember.membershipId}-${activeMember.overrides.length}-${activeMember.permissionGroupId ?? "none"}`}
          member={activeMember}
          catalog={catalog}
          groups={groups}
          currentUserId={currentUserId}
          busy={busy}
          onSave={onSave}
        />
      </div>
    </div>
  );
}
