"use client";

import { useState, type ReactElement } from "react";
import { ShellMediaBadge } from "@/components/shell/ShellMediaBadge";
import type { RbacMemberDto } from "@/lib/company/admin/admin-types";
import { ROLE_LABELS } from "../admin/admin-format";
import { DirectAccessCard } from "./DirectAccessCard";

export function MemberDirectorySplit({
  members,
  audience,
  currentUserId,
  actorPermissions,
  isOwnerActor,
  busy,
  onSave,
}: {
  members: RbacMemberDto[];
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
  const [selectedId, setSelectedId] = useState<string>(() => members[0]?.membershipId ?? "");
  const [search, setSearch] = useState("");
  const [customerFilter, setCustomerFilter] = useState<"ALL" | "B2B" | "B2C">("ALL");

  const q = search.trim().toLowerCase();
  const visible = members.filter((m) => {
    if (audience === "CUSTOMER") {
      if (customerFilter === "B2B" && m.roleType !== "B2B_RETAILER_BUYER") return false;
      if (customerFilter === "B2C" && m.roleType !== "B2C_END_USER_BUYER") return false;
    }
    if (!q) return true;
    return (
      m.fullName.toLowerCase().includes(q) ||
      (m.linkedCustomerName ?? "").toLowerCase().includes(q) ||
      (m.linkedCustomerCode ?? "").toLowerCase().includes(q) ||
      m.phone.includes(q) ||
      ROLE_LABELS[m.roleType].toLowerCase().includes(q)
    );
  });

  const active =
    members.find((m) => m.membershipId === selectedId) ?? visible[0] ?? members[0] ?? null;

  if (!active) {
    return (
      <div className="rounded-2xl border border-border bg-card p-10 text-center">
        <p className="text-sm font-bold text-foreground">
          {audience === "CUSTOMER"
            ? "No customer portal accounts found yet"
            : "No staff members found in this organization"}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {audience === "CUSTOMER"
            ? "Create or enable portal logins for Retailers or Direct Consumers to manage their access rights here."
            : "Onboard staff in Team Directory to configure their access rights here."}
        </p>
      </div>
    );
  }

  const cardKey = `${active.membershipId}|${active.isActive}|${active.effectiveSlugs.join(",")}`;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Mobile Member Selector */}
      <div className="rounded-2xl border border-border bg-card p-3 space-y-2 lg:hidden">
        <label
          htmlFor={`mob-rbac-${audience}`}
          className="block text-[11px] font-bold uppercase tracking-wide text-muted-foreground"
        >
          {audience === "CUSTOMER" ? "Select Customer Account" : "Select Staff Member"}
        </label>
        <select
          id={`mob-rbac-${audience}`}
          value={active.membershipId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3 text-sm font-semibold text-foreground"
        >
          {visible.map((m) => {
            const label =
              audience === "CUSTOMER"
                ? `${m.linkedCustomerName || m.fullName} · ${m.roleType === "B2B_RETAILER_BUYER" ? "B2B" : "B2C"}`
                : `${m.fullName} · ${ROLE_LABELS[m.roleType]}`;
            return (
              <option key={m.membershipId} value={m.membershipId}>
                {label} {!m.isActive ? "(Disabled)" : ""}
              </option>
            );
          })}
        </select>
      </div>

      {/* Desktop Left Directory Rail */}
      <div className="hidden lg:block space-y-2.5 rounded-2xl border border-border bg-card p-3 lg:col-span-4 xl:col-span-3">
        <div className="flex items-center justify-between px-1">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            {audience === "CUSTOMER" ? `Customers (${visible.length})` : `Staff (${visible.length})`}
          </p>
        </div>

        <input
          type="search"
          aria-label={audience === "CUSTOMER" ? "Search customer accounts" : "Search staff members"}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={audience === "CUSTOMER" ? "Search shop, buyer, phone..." : "Search name, phone, role..."}
          className="w-full rounded-xl border border-input bg-input-background px-3 py-1.5 text-xs text-foreground"
        />

        {audience === "CUSTOMER" && (
          <div className="flex items-center gap-1 text-[11px] font-semibold">
            {(["ALL", "B2B", "B2C"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setCustomerFilter(f)}
                className={`flex-1 rounded-lg border py-1 cursor-pointer ${
                  customerFilter === f
                    ? "border-primary bg-primary-subtle text-primary"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {f === "ALL" ? "All" : f === "B2B" ? "B2B" : "B2C"}
              </button>
            ))}
          </div>
        )}

        <div className="max-h-[68vh] space-y-1 overflow-y-auto pr-0.5">
          {visible.map((m) => {
            const name = audience === "CUSTOMER" ? m.linkedCustomerName || m.fullName : m.fullName;
            const sub =
              audience === "CUSTOMER"
                ? `${m.roleType === "B2B_RETAILER_BUYER" ? "B2B Retailer" : "B2C Buyer"} · ${m.phone}`
                : ROLE_LABELS[m.roleType];
            const initials =
              name
                .split(" ")
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase() ?? "")
                .join("") || "U";
            const isSelected = active.membershipId === m.membershipId;

            return (
              <button
                key={m.membershipId}
                type="button"
                onClick={() => setSelectedId(m.membershipId)}
                className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? "border-primary bg-primary-subtle"
                    : "border-transparent hover:bg-card-subtle"
                }`}
              >
                <ShellMediaBadge
                  mediaKey={m.avatarUrl}
                  fallbackText={initials}
                  alt={name}
                  variant="avatar"
                  className="h-8 w-8"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-foreground">{name}</p>
                  <p className="truncate text-[10.5px] text-muted-foreground">{sub}</p>
                </div>
                <span
                  title={m.isActive ? "Active" : "Disabled"}
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    m.isActive ? "bg-success" : "bg-muted-foreground/40"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Direct Access Editor */}
      <div className="lg:col-span-8 xl:col-span-9">
        <DirectAccessCard
          key={cardKey}
          member={active}
          audience={audience}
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
