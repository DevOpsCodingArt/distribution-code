"use client";

import { useState, type ReactElement } from "react";
import { ShellMediaBadge } from "@/components/shell/ShellMediaBadge";
import type { PersonaRoleType } from "@/lib/auth/permissions-catalog";
import {
  getPermissionMeta,
  RBAC_DOMAINS,
  RBAC_QUICK_TEMPLATES,
  type RbacRiskTier,
} from "@/lib/auth/rbac-catalog-meta";
import { permissionGroupSaveSchema, validateAdminSchema } from "@/lib/company/admin/admin-schemas";
import type {
  PermissionCatalogItemDto,
  PermissionGroupDto,
  RbacMemberDto,
} from "@/lib/company/admin/admin-types";
import { EffectiveAccessPreview } from "./EffectiveAccessPreview";

type RoleMode =
  | { kind: "EXISTING"; groupId: string }
  | { kind: "NEW"; templateName: string; templateDesc: string; templateSlugs: readonly string[] };

const RISK_BADGE: Record<RbacRiskTier, string> = {
  STANDARD: "",
  FINANCIAL: "border-info-border bg-info-subtle text-info",
  SENSITIVE: "border-warning-border bg-warning-subtle text-warning",
  ADMIN: "border-destructive-border bg-destructive-subtle text-destructive",
};

function RoleEditorCanvas({
  mode,
  group,
  allGroups,
  members,
  catalog,
  actorPermissions,
  isOwnerActor,
  busy,
  onSaveRole,
  onCloneRole,
  onDeleteRole,
  onAssignMembers,
  onOpenMemberAccess,
  onCancelNew,
}: {
  mode: RoleMode;
  group: PermissionGroupDto | null;
  allGroups: PermissionGroupDto[];
  members: RbacMemberDto[];
  catalog: PermissionCatalogItemDto[];
  actorPermissions: readonly string[];
  isOwnerActor: boolean;
  busy: boolean;
  onSaveRole: (payload: Record<string, unknown>, isEdit: boolean) => Promise<{ ok: boolean; error?: string; groupId?: string }>;
  onCloneRole: (g: PermissionGroupDto) => void;
  onDeleteRole: (groupId: string, reassignToGroupId: string | null) => Promise<{ ok: boolean; error?: string }>;
  onAssignMembers: (groupId: string, membershipIds: string[]) => Promise<{ ok: boolean; error?: string }>;
  onOpenMemberAccess: (membershipId: string) => void;
  onCancelNew: () => void;
}): ReactElement {
  const isNew = mode.kind === "NEW";
  const isLockedOwner = Boolean(group?.isSystemDefault && group.groupName === "Owner Full Access");
  const initialSlugs = isNew ? mode.templateSlugs : (group?.permissionSlugs ?? []);

  const [name, setName] = useState(() => (isNew ? mode.templateName : (group?.groupName ?? "")));
  const [desc, setDesc] = useState(() => (isNew ? mode.templateDesc : (group?.description ?? "")));
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialSlugs));
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | "SELECTED" | "RISK">("ALL");
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [showDeleteBox, setShowDeleteBox] = useState(false);
  const [reassignId, setReassignId] = useState("");
  const [assignMemberId, setAssignMemberId] = useState("");

  const actorPermSet = new Set(actorPermissions);
  const origSlugSet = new Set(initialSlugs);
  const isDirty =
    isNew ||
    name.trim() !== (group?.groupName ?? "") ||
    desc.trim() !== (group?.description ?? "") ||
    selected.size !== origSlugSet.size ||
    [...selected].some((s) => !origSlugSet.has(s));

  const assignedMembers = group ? members.filter((m) => m.permissionGroupId === group.id) : [];
  const unassignedMembers = group ? members.filter((m) => m.permissionGroupId !== group.id) : [];
  const otherGroups = group ? allGroups.filter((g) => g.id !== group.id) : [];

  function toggleSlug(slug: string): void {
    if (isLockedOwner) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  function setDomainAll(slugs: string[], grant: boolean): void {
    if (isLockedOwner) return;
    setSelected((prev) => {
      const next = new Set(prev);
      for (const s of slugs) {
        if (grant) {
          if (isOwnerActor || actorPermSet.has(s) || origSlugSet.has(s)) next.add(s);
        } else {
          next.delete(s);
        }
      }
      return next;
    });
  }

  async function handleSave(): Promise<void> {
    const check = validateAdminSchema(permissionGroupSaveSchema, {
      groupId: isNew ? undefined : group?.id,
      groupName: name,
      description: desc,
      permissionSlugs: [...selected],
    });
    if (!check.ok) {
      setErrMsg(check.firstError);
      return;
    }
    setErrMsg(null);
    const res = await onSaveRole(check.data, !isNew);
    if (!res.ok) setErrMsg(res.error ?? "Failed to save role.");
  }

  async function handleConfirmDelete(): Promise<void> {
    if (!group) return;
    setErrMsg(null);
    const res = await onDeleteRole(group.id, reassignId || null);
    if (!res.ok) setErrMsg(res.error ?? "Failed to delete role.");
    else setShowDeleteBox(false);
  }

  async function handleQuickAssign(): Promise<void> {
    if (!group || !assignMemberId) return;
    setErrMsg(null);
    const res = await onAssignMembers(group.id, [assignMemberId]);
    if (!res.ok) setErrMsg(res.error ?? "Failed to assign member.");
    else setAssignMemberId("");
  }

  const q = search.trim().toLowerCase();
  const domains = RBAC_DOMAINS.map((dom) => {
    const items = catalog
      .map((c) => ({ item: c, meta: getPermissionMeta(c.slug) }))
      .filter(({ item, meta }) => {
        if (meta.domain !== dom.id) return false;
        if (filter === "SELECTED" && !selected.has(item.slug)) return false;
        if (filter === "RISK" && meta.riskTier === "STANDARD") return false;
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
      <div className="flex flex-col gap-3 border-b border-border pb-3.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              {isNew ? "Create Custom Role" : isLockedOwner ? "Locked System Anchor Role" : "Role Configuration"}
            </span>
            {isDirty && !isLockedOwner && (
              <span className="rounded-full border border-warning-border bg-warning-subtle px-2 py-0.5 text-[10px] font-bold text-warning">
                Unsaved Changes
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              aria-label="Role name"
              disabled={isLockedOwner}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Role name (e.g. Branch Manager)"
              className="min-h-11 md:min-h-9 rounded-xl border border-input bg-input-background px-3 py-1.5 text-sm font-semibold text-foreground disabled:opacity-65"
            />
            <input
              aria-label="Role description"
              disabled={isLockedOwner}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Short description of responsibilities"
              className="min-h-11 md:min-h-9 rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground disabled:opacity-65"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isNew ? (
            <button
              type="button"
              disabled={busy}
              onClick={onCancelNew}
              className="min-h-11 md:min-h-9 rounded-xl border border-border bg-background px-3.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Cancel
            </button>
          ) : (
            group && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onCloneRole(group)}
                  className="min-h-11 md:min-h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-card-subtle cursor-pointer"
                >
                  Clone
                </button>
                {!group.isSystemDefault && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setShowDeleteBox((v) => !v)}
                    className="min-h-11 md:min-h-9 rounded-xl border border-destructive-border bg-destructive-subtle px-3 text-xs font-semibold text-destructive cursor-pointer"
                  >
                    Delete
                  </button>
                )}
              </>
            )
          )}
          {!isLockedOwner && (
            <button
              type="button"
              disabled={busy || !isDirty}
              onClick={() => void handleSave()}
              className="min-h-11 md:min-h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {isNew ? "Create Role" : "Save Role"}
            </button>
          )}
        </div>
      </div>

      {errMsg && (
        <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2 text-xs font-medium text-destructive">
          {errMsg}
        </div>
      )}

      {isLockedOwner && (
        <div className="rounded-xl border border-info-border bg-info-subtle px-3.5 py-2 text-xs text-info">
          <strong>Owner Full Access</strong> is permanently locked so no one can accidentally strip owner privileges. Click <strong>Clone</strong> to create a custom manager role.
        </div>
      )}

      {showDeleteBox && group && !group.isSystemDefault && (
        <div className="rounded-xl border border-destructive-border bg-destructive-subtle p-3.5 space-y-2.5">
          <p className="text-xs font-bold text-destructive">
            Delete &ldquo;{group.groupName}&rdquo;?
            {assignedMembers.length > 0 ? ` ${assignedMembers.length} staff member(s) currently use this role.` : ""}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {assignedMembers.length > 0 && (
              <select
                aria-label="Reassign members to role"
                value={reassignId}
                onChange={(e) => setReassignId(e.target.value)}
                className="min-h-11 md:min-h-9 flex-1 rounded-xl border border-input bg-card px-3 text-xs text-foreground"
              >
                <option value="">Move members back to built-in Job Role Defaults</option>
                {otherGroups.map((og) => (
                  <option key={og.id} value={og.id}>
                    Reassign to: {og.groupName}
                  </option>
                ))}
              </select>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteBox(false)}
                className="min-h-11 md:min-h-9 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground cursor-pointer"
              >
                Keep Role
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmDelete()}
                className="min-h-11 md:min-h-9 rounded-xl bg-destructive px-4 text-xs font-semibold text-destructive-foreground cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <EffectiveAccessPreview
        effectiveSlugs={[...selected]}
        roleType={(isLockedOwner ? "OWNER_CEO" : "BILLING_OPERATOR_POS") as PersonaRoleType}
        title="Role Access Preview (Exact Screens & Pricing Privacy)"
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs font-semibold no-scrollbar">
          {(
            [
              ["ALL", `All (${catalog.length})`],
              ["SELECTED", `Allowed (${selected.size})`],
              ["RISK", "Financial & Sensitive"],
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
          aria-label="Search role capabilities"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search capabilities (e.g. cost, discount, khata)..."
          className="min-h-11 md:min-h-8 w-full sm:w-64 rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground"
        />
      </div>

      <div className="space-y-3">
        {domains.map(({ dom, items }) => {
          const domSlugs = items.map((x) => x.item.slug);
          const countOn = domSlugs.filter((s) => selected.has(s)).length;
          return (
            <div key={dom.id} className="rounded-xl border border-border bg-card-subtle p-3">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-foreground">
                    {dom.title}{" "}
                    <span className="font-mono text-[11px] font-semibold text-primary">
                      ({countOn}/{items.length})
                    </span>
                  </p>
                  <p className="text-[11px] text-muted-foreground">{dom.subtitle}</p>
                </div>
                {!isLockedOwner && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDomainAll(domSlugs, false)}
                      className="min-h-9 md:min-h-7 rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      None
                    </button>
                    <button
                      type="button"
                      onClick={() => setDomainAll(domSlugs, true)}
                      className="min-h-9 md:min-h-7 rounded-lg border border-primary/40 bg-primary-subtle px-2.5 text-[11px] font-semibold text-primary cursor-pointer"
                    >
                      Allow All
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {items.map(({ item, meta }) => {
                  const checked = selected.has(item.slug);
                  const blockedByEscalation =
                    !isOwnerActor && !checked && !actorPermSet.has(item.slug) && !origSlugSet.has(item.slug);
                  return (
                    <label
                      key={item.slug}
                      title={blockedByEscalation ? "You cannot grant a permission you do not hold." : item.slug}
                      className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-xs transition-colors ${
                        checked
                          ? "border-primary/50 bg-card"
                          : "border-border bg-card/60"
                      } ${isLockedOwner || blockedByEscalation ? "opacity-65 cursor-not-allowed" : "cursor-pointer hover:border-primary/40"}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isLockedOwner || blockedByEscalation}
                        onChange={() => toggleSlug(item.slug)}
                        className="mt-0.5 h-4 w-4 accent-primary"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground">{meta.label}</span>
                          {meta.riskTier !== "STANDARD" && (
                            <span className={`rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold ${RISK_BADGE[meta.riskTier]}`}>
                              {meta.riskTier}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">{meta.summary}</span>
                        <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground/75">{item.slug}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {!isNew && group && (
        <div className="rounded-xl border border-border bg-card-subtle p-3.5 space-y-2.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold text-foreground">
                Assigned Team Members ({assignedMembers.length})
              </p>
              <p className="text-[11px] text-muted-foreground">
                Click a team member to inspect or customize their individual exceptions.
              </p>
            </div>
            {unassignedMembers.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Select staff member to assign"
                  value={assignMemberId}
                  onChange={(e) => setAssignMemberId(e.target.value)}
                  className="min-h-11 md:min-h-8 rounded-xl border border-input bg-card px-2.5 text-xs text-foreground"
                >
                  <option value="">+ Assign staff to this role...</option>
                  {unassignedMembers.map((m) => (
                    <option key={m.membershipId} value={m.membershipId}>
                      {m.fullName} ({m.permissionGroupName ?? "Job Defaults"})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy || !assignMemberId}
                  onClick={() => void handleQuickAssign()}
                  className="min-h-11 md:min-h-8 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50 cursor-pointer"
                >
                  Assign
                </button>
              </div>
            )}
          </div>

          {assignedMembers.length === 0 ? (
            <p className="text-xs text-muted-foreground">No staff members are currently assigned to this role.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {assignedMembers.map((m) => {
                const initials = m.fullName.split(" ").slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "U";
                return (
                  <button
                    key={m.membershipId}
                    type="button"
                    onClick={() => onOpenMemberAccess(m.membershipId)}
                    className="inline-flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1.5 pr-3 text-xs hover:border-primary cursor-pointer"
                  >
                    <ShellMediaBadge mediaKey={m.avatarUrl} fallbackText={initials} alt={m.fullName} variant="avatar" className="h-6 w-6" />
                    <span className="font-semibold text-foreground">{m.fullName}</span>
                    {m.overrides.length > 0 && (
                      <span className="rounded-full bg-primary-subtle px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary">
                        {m.overrides.length} exc
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function RoleStudioPanel({
  groups,
  members,
  catalog,
  selectedGroupId,
  actorPermissions,
  isOwnerActor,
  busy,
  onSelectGroup,
  onSaveRole,
  onDeleteRole,
  onAssignMembers,
  onOpenMemberAccess,
}: {
  groups: PermissionGroupDto[];
  members: RbacMemberDto[];
  catalog: PermissionCatalogItemDto[];
  selectedGroupId: string;
  actorPermissions: readonly string[];
  isOwnerActor: boolean;
  busy: boolean;
  onSelectGroup: (groupId: string) => void;
  onSaveRole: (payload: Record<string, unknown>, isEdit: boolean) => Promise<{ ok: boolean; error?: string; groupId?: string }>;
  onDeleteRole: (groupId: string, reassignToGroupId: string | null) => Promise<{ ok: boolean; error?: string }>;
  onAssignMembers: (groupId: string, membershipIds: string[]) => Promise<{ ok: boolean; error?: string }>;
  onOpenMemberAccess: (membershipId: string) => void;
}): ReactElement {
  const [newMode, setNewMode] = useState<Extract<RoleMode, { kind: "NEW" }> | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);

  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;
  const activeMode: RoleMode = newMode ?? { kind: "EXISTING", groupId: activeGroup?.id ?? "" };

  function startFromTemplate(tpl: (typeof RBAC_QUICK_TEMPLATES)[number]): void {
    setShowTemplates(false);
    setNewMode({
      kind: "NEW",
      templateName: tpl.name,
      templateDesc: tpl.description,
      templateSlugs: tpl.permissionSlugs,
    });
  }

  function startBlankRole(): void {
    setShowTemplates(false);
    setNewMode({
      kind: "NEW",
      templateName: "",
      templateDesc: "",
      templateSlugs: ["account.manage_self"],
    });
  }

  async function handleSaveWrapper(
    payload: Record<string, unknown>,
    isEdit: boolean
  ): Promise<{ ok: boolean; error?: string; groupId?: string }> {
    const res = await onSaveRole(payload, isEdit);
    if (res.ok) {
      setNewMode(null);
      if (res.groupId) onSelectGroup(res.groupId);
    }
    return res;
  }

  const editorKey =
    activeMode.kind === "NEW"
      ? `new-${activeMode.templateName}-${activeMode.templateSlugs.length}`
      : `grp-${activeGroup?.id ?? "none"}-${activeGroup?.groupName ?? ""}-${activeGroup?.permissionSlugs.join(",") ?? ""}`;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="space-y-3 lg:col-span-4 xl:col-span-3">
        <div className="rounded-2xl border border-border bg-card p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Organization Roles ({groups.length})
            </p>
            <button
              type="button"
              onClick={() => setShowTemplates((v) => !v)}
              className="min-h-9 md:min-h-7 rounded-lg bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
            >
              + New Role
            </button>
          </div>

          {showTemplates && (
            <div className="rounded-xl border border-primary/30 bg-primary-subtle/50 p-2.5 space-y-1.5">
              <p className="text-[11px] font-bold text-foreground">Start from Preset Template:</p>
              <button
                type="button"
                onClick={startBlankRole}
                className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-left text-xs font-semibold text-foreground hover:border-primary cursor-pointer"
              >
                + Blank Custom Role
              </button>
              {RBAC_QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => startFromTemplate(tpl)}
                  className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-left hover:border-primary cursor-pointer"
                >
                  <span className="block text-xs font-semibold text-foreground">{tpl.name}</span>
                  <span className="block text-[10.5px] text-muted-foreground">{tpl.description}</span>
                </button>
              ))}
            </div>
          )}

          <div className="lg:hidden">
            <select
              aria-label="Select role to configure"
              value={newMode ? "__NEW__" : (activeGroup?.id ?? "")}
              onChange={(e) => {
                if (e.target.value !== "__NEW__") {
                  setNewMode(null);
                  onSelectGroup(e.target.value);
                }
              }}
              className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-sm font-semibold text-foreground"
            >
              {newMode && <option value="__NEW__">New Role (Draft)</option>}
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.groupName} ({g.permissionSlugs.length} caps · {g.memberCount} staff)
                </option>
              ))}
            </select>
          </div>

          <div className="hidden lg:block space-y-1 max-h-[64vh] overflow-y-auto pr-0.5">
            {groups.map((g) => {
              const selectedRow = !newMode && activeGroup?.id === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setNewMode(null);
                    onSelectGroup(g.id);
                  }}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    selectedRow
                      ? "border-primary bg-primary-subtle"
                      : "border-transparent hover:bg-card-subtle"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-foreground">{g.groupName}</span>
                    {g.isSystemDefault && (
                      <span className="shrink-0 rounded-full border border-border bg-card px-1.5 py-0.5 text-[9.5px] font-semibold text-muted-foreground">
                        {g.groupName === "Owner Full Access" ? "Locked" : "System"}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-mono text-[10.5px] text-muted-foreground">
                    <span>{g.permissionSlugs.length} capabilities</span>
                    <span>·</span>
                    <span>{g.memberCount} staff</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="lg:col-span-8 xl:col-span-9">
        {activeGroup || newMode ? (
          <RoleEditorCanvas
            key={editorKey}
            mode={activeMode}
            group={activeGroup}
            allGroups={groups}
            members={members}
            catalog={catalog}
            actorPermissions={actorPermissions}
            isOwnerActor={isOwnerActor}
            busy={busy}
            onSaveRole={handleSaveWrapper}
            onCloneRole={(g) =>
              setNewMode({
                kind: "NEW",
                templateName: `${g.groupName} (Copy)`,
                templateDesc: g.description ?? "",
                templateSlugs: g.permissionSlugs,
              })
            }
            onDeleteRole={onDeleteRole}
            onAssignMembers={onAssignMembers}
            onOpenMemberAccess={onOpenMemberAccess}
            onCancelNew={() => setNewMode(null)}
          />
        ) : (
          <div className="rounded-2xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
            Click <strong>+ New Role</strong> to create your first role.
          </div>
        )}
      </div>
    </div>
  );
}
