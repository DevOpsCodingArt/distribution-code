"use client";

import { useState, type ReactElement } from "react";
import { ShellMediaBadge } from "@/components/shell/ShellMediaBadge";
import {
  getPermissionMeta,
  RBAC_DOMAINS,
  type RbacRiskTier,
} from "@/lib/auth/rbac-catalog-meta";
import { resolveEffectivePermissions } from "@/lib/auth/rbac-engine";
import type {
  PermissionCatalogItemDto,
  PermissionGroupDto,
  RbacMemberDto,
} from "@/lib/company/admin/admin-types";
import { ROLE_LABELS } from "../admin/admin-format";
import { EffectiveAccessPreview } from "./EffectiveAccessPreview";

type TriState = "INHERIT" | "GRANT" | "DENY";
type FilterKind = "ALL" | "EXCEPTIONS" | "SENSITIVE";

const RISK_PILL: Record<RbacRiskTier, string> = {
  STANDARD: "",
  FINANCIAL: "border-info-border bg-info-subtle text-info",
  SENSITIVE: "border-warning-border bg-warning-subtle text-warning",
  ADMIN: "border-destructive-border bg-destructive-subtle text-destructive",
};

interface OverrideEntry {
  state: "GRANT" | "DENY";
  reason: string;
}

function buildOverrideEntries(member: RbacMemberDto): Record<string, OverrideEntry> {
  const out: Record<string, OverrideEntry> = {};
  for (const ov of member.overrides) {
    out[ov.slug] = { state: ov.isGranted ? "GRANT" : "DENY", reason: ov.reason ?? "" };
  }
  return out;
}

function MemberAccessEditor({
  member,
  catalog,
  groups,
  currentUserId,
  actorPermissions,
  isOwnerActor,
  busy,
  onSave,
}: {
  member: RbacMemberDto;
  catalog: PermissionCatalogItemDto[];
  groups: PermissionGroupDto[];
  currentUserId: string;
  actorPermissions: readonly string[];
  isOwnerActor: boolean;
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement {
  const [groupId, setGroupId] = useState<string>(() => member.permissionGroupId ?? "");
  const [entries, setEntries] = useState<Record<string, OverrideEntry>>(() => buildOverrideEntries(member));
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKind>("ALL");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const selectedGroup = groupId ? groups.find((g) => g.id === groupId) ?? null : null;
  const overridesList = Object.entries(entries).map(([slug, v]) => ({
    slug,
    isGranted: v.state === "GRANT",
    reason: v.reason.trim() || null,
  }));

  const baseSlugs = resolveEffectivePermissions({
    roleType: member.roleType,
    permissionGroupId: groupId || null,
    groupSlugs: selectedGroup?.permissionSlugs ?? [],
    overrides: [],
  });
  const baseSet = new Set(baseSlugs);

  const effectiveSlugs = resolveEffectivePermissions({
    roleType: member.roleType,
    permissionGroupId: groupId || null,
    groupSlugs: selectedGroup?.permissionSlugs ?? [],
    overrides: overridesList,
  });
  const effectiveSet = new Set(effectiveSlugs);

  const actorPermSet = new Set(actorPermissions);
  const origEffectiveSet = new Set(member.effectiveSlugs);
  const origEntries = buildOverrideEntries(member);
  const isDirty =
    (groupId || null) !== member.permissionGroupId ||
    Object.keys(entries).length !== Object.keys(origEntries).length ||
    Object.entries(entries).some(
      ([slug, val]) => origEntries[slug]?.state !== val.state || origEntries[slug]?.reason !== val.reason
    );

  const grantCount = overridesList.filter((o) => o.isGranted).length;
  const denyCount = overridesList.filter((o) => !o.isGranted).length;
  const initials = member.fullName.split(" ").slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "U";

  function setSlugState(slug: string, next: TriState): void {
    setEntries((prev) => {
      const copy = { ...prev };
      if (next === "INHERIT") delete copy[slug];
      else copy[slug] = { state: next, reason: prev[slug]?.reason ?? "" };
      return copy;
    });
  }

  function setSlugReason(slug: string, nextReason: string): void {
    setEntries((prev) => {
      const existing = prev[slug];
      if (!existing) return prev;
      return { ...prev, [slug]: { ...existing, reason: nextReason } };
    });
  }

  async function handleSave(): Promise<void> {
    setErrMsg(null);
    const res = await onSave({
      kind: "USER_OVERRIDES",
      membershipId: member.membershipId,
      permissionGroupId: groupId || null,
      overrides: overridesList,
    });
    if (!res.ok) setErrMsg(res.error ?? "Failed to save member access.");
  }

  const q = search.trim().toLowerCase();
  const domains = RBAC_DOMAINS.map((dom) => {
    const items = catalog
      .map((c) => ({ item: c, meta: getPermissionMeta(c.slug) }))
      .filter(({ item, meta }) => {
        if (meta.domain !== dom.id) return false;
        if (filter === "EXCEPTIONS" && !entries[item.slug]) return false;
        if (filter === "SENSITIVE" && meta.riskTier === "STANDARD") return false;
        if (
          q &&
          !meta.label.toLowerCase().includes(q) &&
          !meta.summary.toLowerCase().includes(q) &&
          !item.slug.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
    return { dom, items };
  }).filter((d) => d.items.length > 0);

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-col gap-3 border-b border-border pb-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <ShellMediaBadge mediaKey={member.avatarUrl} fallbackText={initials} alt={member.fullName} variant="avatar" className="h-10 w-10" />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-foreground">{member.fullName}</h3>
            <p className="truncate text-xs text-muted-foreground">
              {ROLE_LABELS[member.roleType]}
              {member.branchName ? ` · ${member.branchName}` : ""} · {member.phone}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Assigned access role"
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl border border-input bg-input-background px-3 text-xs font-semibold text-foreground"
          >
            <option value="">Built-in Job Defaults ({ROLE_LABELS[member.roleType]})</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                Role: {g.groupName} ({g.permissionSlugs.length})
              </option>
            ))}
          </select>
          {Object.keys(entries).length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setEntries({})}
              className="min-h-11 md:min-h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Clear Exceptions
            </button>
          )}
          <button
            type="button"
            disabled={busy || !isDirty}
            onClick={() => void handleSave()}
            className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
          >
            Save Access
          </button>
        </div>
      </div>

      {errMsg && (
        <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2 text-xs font-medium text-destructive">
          {errMsg}
        </div>
      )}

      {isDirty && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-subtle px-3.5 py-2 text-xs">
          <span className="font-semibold text-warning">
            Unsaved changes: Role Base ({baseSet.size}) · +{grantCount} Grants · -{denyCount} Denies → Effective {effectiveSlugs.length}
          </span>
          <button
            type="button"
            onClick={() => {
              setGroupId(member.permissionGroupId ?? "");
              setEntries(buildOverrideEntries(member));
            }}
            className="font-bold text-foreground underline cursor-pointer"
          >
            Discard
          </button>
        </div>
      )}

      <EffectiveAccessPreview
        effectiveSlugs={effectiveSlugs}
        roleType={member.roleType}
        title={`Effective Access for ${member.fullName}`}
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs font-semibold no-scrollbar">
          {(
            [
              ["ALL", "All Capabilities"],
              ["EXCEPTIONS", `Exceptions (${overridesList.length})`],
              ["SENSITIVE", "Financial & Sensitive"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-11 md:min-h-8 shrink-0 rounded-full border px-3 py-1 transition-colors cursor-pointer ${
                filter === id
                  ? "border-primary bg-primary-subtle text-primary"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="Search member capabilities"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search capability..."
          className="min-h-11 md:min-h-8 w-full sm:w-64 rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground"
        />
      </div>

      <div className="max-h-[54vh] space-y-3 overflow-y-auto pr-1">
        {domains.map(({ dom, items }) => (
          <div key={dom.id} className="space-y-1.5">
            <p className="px-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              {dom.title}
            </p>
            {items.map(({ item, meta }) => {
              const entry = entries[item.slug];
              const st: TriState = entry ? entry.state : "INHERIT";
              const allowed = effectiveSet.has(item.slug);
              const fromBase = baseSet.has(item.slug);
              const selfLocked = member.userId === currentUserId && item.slug === "rbac.manage_users";
              const escalationBlocked =
                !isOwnerActor && !actorPermSet.has(item.slug) && !origEffectiveSet.has(item.slug);

              return (
                <div
                  key={item.slug}
                  className="space-y-2 rounded-xl border border-border bg-card-subtle px-3.5 py-2.5"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-foreground">{meta.label}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            allowed
                              ? "border-success-border bg-success-subtle text-success"
                              : "border-border bg-muted text-muted-foreground"
                          }`}
                        >
                          {allowed ? "Allowed" : "Blocked"}
                        </span>
                        {meta.riskTier !== "STANDARD" && (
                          <span className={`rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold ${RISK_PILL[meta.riskTier]}`}>
                            {meta.riskTier}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {meta.summary}{" "}
                        <span className="font-mono text-[10px]">
                          ({fromBase ? "Role allows" : "Role blocks"})
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 rounded-full border border-border bg-card p-0.5 text-[11px] font-semibold">
                      {(["INHERIT", "GRANT", "DENY"] as const).map((opt) => {
                        const disabled =
                          (selfLocked && opt === "DENY") ||
                          (opt === "GRANT" && escalationBlocked);
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={disabled}
                            onClick={() => setSlugState(item.slug, opt)}
                            className={`min-h-11 md:min-h-7 flex-1 sm:flex-none rounded-full px-3 py-1 transition-colors disabled:opacity-35 cursor-pointer ${
                              st === opt
                                ? opt === "GRANT"
                                  ? "bg-success text-success-foreground"
                                  : opt === "DENY"
                                    ? "bg-destructive text-destructive-foreground"
                                    : "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {opt === "INHERIT" ? "Role Default" : opt === "GRANT" ? "+ Grant" : "- Deny"}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {entry && (
                    <input
                      aria-label={`Audit reason for ${meta.label}`}
                      value={entry.reason}
                      onChange={(e) => setSlugReason(item.slug, e.target.value)}
                      placeholder={`Why ${entry.state === "GRANT" ? "grant" : "deny"} "${meta.label}"? (saved per exception)`}
                      className="min-h-9 w-full rounded-lg border border-input bg-card px-2.5 py-1 text-[11px] text-foreground"
                    />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function StaffAccessPanel({
  members,
  catalog,
  groups,
  selectedMembershipId,
  currentUserId,
  actorPermissions,
  isOwnerActor,
  busy,
  onSelectMember,
  onSave,
}: {
  members: RbacMemberDto[];
  catalog: PermissionCatalogItemDto[];
  groups: PermissionGroupDto[];
  selectedMembershipId: string;
  currentUserId: string;
  actorPermissions: readonly string[];
  isOwnerActor: boolean;
  busy: boolean;
  onSelectMember: (membershipId: string) => void;
  onSave: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement {
  const [memberSearch, setMemberSearch] = useState("");
  const mq = memberSearch.trim().toLowerCase();
  const visibleMembers = members.filter((m) =>
    !mq
      ? true
      : m.fullName.toLowerCase().includes(mq) ||
        m.phone.includes(mq) ||
        (m.permissionGroupName ?? "").toLowerCase().includes(mq) ||
        ROLE_LABELS[m.roleType].toLowerCase().includes(mq)
  );
  const activeMember =
    members.find((m) => m.membershipId === selectedMembershipId) ?? visibleMembers[0] ?? members[0] ?? null;

  if (!activeMember) {
    return (
      <div className="rounded-2xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
        No staff members found in this organization.
      </div>
    );
  }

  const editorKey = `${activeMember.membershipId}|${activeMember.permissionGroupId ?? ""}|${activeMember.overrides.map((o) => `${o.slug}:${o.isGranted}:${o.reason ?? ""}`).join(",")}`;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="rounded-2xl border border-border bg-card p-3 lg:hidden">
        <label htmlFor="mob-rbac-staff" className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Select Team Member
        </label>
        <select
          id="mob-rbac-staff"
          value={activeMember.membershipId}
          onChange={(e) => onSelectMember(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-sm font-semibold text-foreground"
        >
          {members.map((m) => (
            <option key={m.membershipId} value={m.membershipId}>
              {m.fullName} · {m.permissionGroupName ?? ROLE_LABELS[m.roleType]}
              {m.overrides.length > 0 ? ` (${m.overrides.length} exc)` : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="hidden lg:block space-y-2 rounded-2xl border border-border bg-card p-3 lg:col-span-4 xl:col-span-3">
        <p className="px-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Team Members ({members.length})
        </p>
        <input
          type="search"
          aria-label="Search staff members"
          value={memberSearch}
          onChange={(e) => setMemberSearch(e.target.value)}
          placeholder="Search name, phone, or role..."
          className="w-full rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground"
        />
        <div className="max-h-[60vh] space-y-1 overflow-y-auto pr-0.5">
          {visibleMembers.map((m) => {
            const initials = m.fullName.split(" ").slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "U";
            const grants = m.overrides.filter((o) => o.isGranted).length;
            const denies = m.overrides.length - grants;
            return (
              <button
                key={m.membershipId}
                type="button"
                onClick={() => onSelectMember(m.membershipId)}
                className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  activeMember.membershipId === m.membershipId
                    ? "border-primary bg-primary-subtle"
                    : "border-transparent hover:bg-card-subtle"
                }`}
              >
                <ShellMediaBadge mediaKey={m.avatarUrl} fallbackText={initials} alt={m.fullName} variant="avatar" className="h-8 w-8" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-foreground">{m.fullName}</p>
                  <p className="truncate text-[10.5px] text-muted-foreground">
                    {m.permissionGroupName ?? ROLE_LABELS[m.roleType]}
                  </p>
                </div>
                {(grants > 0 || denies > 0) && (
                  <span className="shrink-0 font-mono text-[10px] font-bold">
                    {grants > 0 && <span className="text-success">+{grants}</span>}
                    {grants > 0 && denies > 0 && <span className="text-muted-foreground">/</span>}
                    {denies > 0 && <span className="text-destructive">-{denies}</span>}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-8 xl:col-span-9">
        <MemberAccessEditor
          key={editorKey}
          member={activeMember}
          catalog={catalog}
          groups={groups}
          currentUserId={currentUserId}
          actorPermissions={actorPermissions}
          isOwnerActor={isOwnerActor}
          busy={busy}
          onSave={onSave}
        />
      </div>
    </div>
  );
}
