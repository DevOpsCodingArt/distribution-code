"use client";

import { useState, type ReactElement } from "react";
import type {
  PermissionCatalogItemDto,
  PermissionGroupDto,
  RbacMemberDto,
} from "@/lib/company/admin/admin-types";
import { ROLE_LABELS } from "../admin/admin-format";

type TriState = "INHERIT" | "GRANT" | "DENY";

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

  const activeGroup = groups.find((g) => g.id === groupId);
  const baseSet = new Set(activeGroup && activeGroup.permissionSlugs.length > 0 ? activeGroup.permissionSlugs : member.baseSlugs);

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
            className="rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs font-semibold text-foreground"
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
            className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
          >
            Save Overrides
          </button>
        </div>
      </div>

      <div>
        <label htmlFor="ov-reason" className="block text-xs font-semibold text-foreground">Audit Reason (Optional)</label>
        <input
          id="ov-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Temporary override approved by branch manager"
          className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground"
        />
      </div>

      <div className="max-h-[56vh] space-y-2 overflow-y-auto pr-1">
        {catalog.map((item) => {
          const st: TriState = states[item.slug] ?? "INHERIT";
          const effective = st === "GRANT" ? true : st === "DENY" ? false : baseSet.has(item.slug);
          const selfRbacLocked = member.userId === currentUserId && item.slug === "rbac.manage_users";
          return (
            <div key={item.slug} className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-card-subtle px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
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
                    className={`rounded-full px-2.5 py-1 transition-colors disabled:opacity-35 ${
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
  const activeMember = members.find((m) => m.membershipId === selectedId) ?? members[0] ?? null;

  if (!activeMember) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center text-xs text-muted-foreground">
        No staff members found in this organization.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="space-y-1.5 rounded-2xl border border-border-subtle bg-card p-3 shadow-sm lg:col-span-4">
        <p className="px-2 pb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Select Team Member</p>
        {members.map((m) => (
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
