"use client";

import { useState, type ReactElement } from "react";
import { ShellMediaBadge } from "@/components/shell/ShellMediaBadge";
import {
  applyRowOptionSelection,
  getCustomerAccessSections,
  getCustomerQuickPresets,
  resolveRowOptionId,
  STAFF_ACCESS_SECTIONS,
  STAFF_QUICK_PRESETS,
  type AccessTone,
} from "@/lib/auth/rbac-access-matrix";
import type { RbacMemberDto } from "@/lib/company/admin/admin-types";
import { ROLE_LABELS } from "../admin/admin-format";

const SELECT_TONE_CLASS: Record<AccessTone, string> = {
  NONE: "border-border bg-muted text-muted-foreground",
  BASIC: "border-warning-border bg-warning-subtle text-warning",
  WRITE: "border-success-border bg-success-subtle text-success",
  FULL: "border-destructive-border bg-destructive-subtle text-destructive",
};

const PRESET_BTN_CLASS: Record<AccessTone, string> = {
  NONE: "border-border bg-muted/80 text-muted-foreground hover:bg-muted hover:text-foreground",
  BASIC: "border-warning-border bg-warning-subtle text-warning hover:opacity-90",
  WRITE: "border-success-border bg-success-subtle text-success hover:opacity-90",
  FULL: "border-destructive-border bg-destructive-subtle text-destructive hover:opacity-90",
};

export function DirectAccessCard({
  member,
  audience,
  currentUserId,
  actorPermissions,
  isOwnerActor,
  busy,
  onSave,
}: {
  member: RbacMemberDto;
  audience: "STAFF" | "CUSTOMER";
  currentUserId: string;
  actorPermissions: readonly string[];
  isOwnerActor: boolean;
  busy: boolean;
  onSave: (payload: {
    membershipId: string;
    permissionSlugs: string[];
    isActive: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement {
  const [slugs, setSlugs] = useState<Set<string>>(() => new Set(member.effectiveSlugs));
  const [isActive, setIsActive] = useState<boolean>(() => member.isActive);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const sections =
    audience === "CUSTOMER"
      ? getCustomerAccessSections(member.roleType)
      : STAFF_ACCESS_SECTIONS;
  const presets =
    audience === "CUSTOMER"
      ? getCustomerQuickPresets(member.roleType)
      : STAFF_QUICK_PRESETS;

  const isSelf = member.userId === currentUserId;
  const isOwnerMember = member.roleType === "OWNER_CEO";
  const actorPermSet = new Set(actorPermissions);
  const origSet = new Set(member.effectiveSlugs);

  const isDirty =
    isActive !== member.isActive ||
    slugs.size !== origSet.size ||
    [...slugs].some((s) => !origSet.has(s));

  const displayName =
    audience === "CUSTOMER"
      ? member.linkedCustomerName || member.fullName
      : member.fullName;
  const subtitle =
    audience === "CUSTOMER"
      ? [
          member.roleType === "B2B_RETAILER_BUYER" ? "B2B Retailer Portal" : "B2C Direct Buyer",
          member.linkedCustomerCode,
          member.phone,
        ]
          .filter(Boolean)
          .join(" · ")
      : [ROLE_LABELS[member.roleType], member.branchName, member.phone]
          .filter(Boolean)
          .join(" · ");
  const initials =
    displayName
      .split(" ")
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "U";

  function applyQuickPreset(presetSlugs: readonly string[]): void {
    const next = new Set<string>();
    for (const s of presetSlugs) {
      if (isOwnerActor || actorPermSet.has(s) || origSet.has(s)) {
        next.add(s);
      }
    }
    if (isSelf || isOwnerMember) {
      next.add("rbac.manage_users");
      next.add("account.manage_self");
    }
    setSlugs(next);
  }

  async function handleSave(): Promise<void> {
    setErrMsg(null);
    const res = await onSave({
      membershipId: member.membershipId,
      permissionSlugs: [...slugs],
      isActive,
    });
    if (!res.ok) setErrMsg(res.error ?? "Failed to update access.");
  }

  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden">
      {/* Top Identity Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <ShellMediaBadge
            mediaKey={member.avatarUrl}
            fallbackText={initials}
            alt={displayName}
            variant="avatar"
            className="h-11 w-11 text-sm"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-sm sm:text-base font-bold text-foreground">
                {displayName}
              </h2>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                  isActive
                    ? "border-success-border bg-success-subtle text-success"
                    : "border-border bg-muted text-muted-foreground"
                }`}
              >
                {isActive ? "Active" : "Disabled"}
              </span>
            </div>
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSlugs(new Set(member.effectiveSlugs));
                setIsActive(member.isActive);
                setErrMsg(null);
              }}
              className="min-h-10 md:min-h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            disabled={busy || !isDirty}
            onClick={() => void handleSave()}
            className="min-h-10 md:min-h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-45 cursor-pointer"
          >
            Save Changes
          </button>
        </div>
      </div>

      {errMsg && (
        <div className="mx-4 mt-3 rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2 text-xs font-medium text-destructive sm:mx-5">
          {errMsg}
        </div>
      )}

      {/* Collapsible Category Sections */}
      <div className="space-y-3 p-4 sm:p-5">
        {sections.map((section) => {
          const isCollapsed = Boolean(collapsed[section.id]);
          const enabledInSection = section.rows.filter(
            (r) => resolveRowOptionId(r, slugs) !== "NONE"
          ).length;

          return (
            <div
              key={section.id}
              className="rounded-xl border border-border bg-card-subtle/60 overflow-hidden"
            >
              <button
                type="button"
                onClick={() =>
                  setCollapsed((prev) => ({ ...prev, [section.id]: !prev[section.id] }))
                }
                className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-card-subtle cursor-pointer"
              >
                <span className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <span className="text-[10px] text-muted-foreground">
                    {isCollapsed ? "▸" : "▾"}
                  </span>
                  {section.title}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {enabledInSection}/{section.rows.length} enabled
                </span>
              </button>

              {!isCollapsed && (
                <div className="divide-y divide-border/60 border-t border-border bg-card">
                  {section.rows.map((row) => {
                    const currentOptionId = resolveRowOptionId(row, slugs);
                    const currentOpt =
                      row.options.find((o) => o.id === currentOptionId) ?? row.options[0];
                    const rowDisabled = Boolean(row.lockedForB2c);

                    return (
                      <div
                        key={row.id}
                        className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-[13px] font-semibold text-foreground">
                            {row.title}
                          </p>
                          <p className="text-[11px] text-muted-foreground leading-snug">
                            {row.description}
                          </p>
                        </div>

                        <div className="shrink-0 sm:w-52">
                          <select
                            aria-label={`${row.title} access level`}
                            disabled={rowDisabled || busy}
                            value={currentOptionId}
                            onChange={(e) => {
                              const next = applyRowOptionSelection(slugs, row, e.target.value);
                              if (isSelf || isOwnerMember) {
                                next.add("rbac.manage_users");
                                next.add("account.manage_self");
                              }
                              setSlugs(next);
                            }}
                            className={`min-h-11 md:min-h-9 w-full rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                              SELECT_TONE_CLASS[currentOpt?.tone ?? "NONE"]
                            }`}
                          >
                            {row.options.map((opt) => {
                              const blockedByEscalation =
                                !isOwnerActor &&
                                opt.grants.some((g) => !actorPermSet.has(g) && !origSet.has(g));
                              const blockedSelfLockout =
                                (isSelf || isOwnerMember) &&
                                row.managedSlugs.includes("rbac.manage_users") &&
                                !opt.grants.includes("rbac.manage_users");

                              return (
                                <option
                                  key={opt.id}
                                  value={opt.id}
                                  disabled={blockedByEscalation || blockedSelfLockout}
                                  className="bg-card text-foreground"
                                >
                                  {opt.label}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Quick Set Preset Bar */}
      <div className="flex flex-wrap items-center gap-2 border-t border-border bg-card-subtle/40 px-4 py-3 sm:px-5">
        <span className="text-xs font-semibold text-muted-foreground mr-1">Quick Set:</span>
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            disabled={busy}
            onClick={() => applyQuickPreset(preset.slugs)}
            className={`min-h-10 md:min-h-8 rounded-lg border px-3 text-xs font-semibold transition-opacity cursor-pointer disabled:opacity-45 ${PRESET_BTN_CLASS[preset.tone]}`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Bottom Profile Active Toggle Switch */}
      <div className="flex items-center justify-between gap-4 border-t border-border px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <p className="text-xs sm:text-[13px] font-semibold text-foreground">
            {audience === "CUSTOMER" ? "Portal Account Active" : "Profile Active"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {isSelf
              ? "Your own active session cannot be disabled here."
              : "Disable to immediately block login and revoke active sessions."}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          aria-label={audience === "CUSTOMER" ? "Portal Account Active" : "Profile Active"}
          disabled={busy || isSelf}
          onClick={() => setIsActive((v) => !v)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            isActive ? "bg-success" : "bg-muted"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-card shadow-xs transition-transform ${
              isActive ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>
    </div>
  );
}
