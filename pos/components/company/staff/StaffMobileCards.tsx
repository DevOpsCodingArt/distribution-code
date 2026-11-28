"use client";

import Image from "next/image";
import type { ReactElement } from "react";
import type { StaffMemberRowDto } from "@/lib/company/admin/admin-types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { formatDateTime, initialsFor, ROLE_LABELS } from "../admin/admin-format";

export function StaffMobileCards({
  members,
  busy,
  onEdit,
  onToggleStatus,
}: {
  members: StaffMemberRowDto[];
  busy: boolean;
  onEdit: (m: StaffMemberRowDto) => void;
  onToggleStatus: (m: StaffMemberRowDto) => void;
}): ReactElement {
  return (
    <div className="space-y-2.5 md:hidden">
      {members.map((m) => (
        <div key={m.membershipId} className="space-y-2.5 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs shadow-xs">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              {m.avatarUrl ? (
                <Image
                  src={buildMediaViewUrl(m.avatarUrl)}
                  alt={m.fullName}
                  width={40}
                  height={40}
                  unoptimized
                  className="h-10 w-10 shrink-0 rounded-full border border-border-subtle object-cover"
                />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary-subtle font-mono text-xs font-bold text-primary">
                  {initialsFor(m.fullName)}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">
                  {m.fullName}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                  <a href={`tel:${m.phone}`} className="underline">{m.phone}</a>
                  {m.employeeCode ? ` · ${m.employeeCode}` : ""}
                </p>
              </div>
            </div>

            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                m.isActive
                  ? "border-success-border bg-success-subtle text-success"
                  : "border-destructive-border bg-destructive-subtle text-destructive"
              }`}
            >
              {m.isActive ? "Active" : "Suspended"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-border bg-card-subtle px-2.5 py-0.5 text-[10px] font-semibold text-foreground">
              {ROLE_LABELS[m.roleType]}
            </span>
            <span className="rounded-full bg-card-subtle px-2 py-0.5 text-[10px] text-muted-foreground">
              {m.branchName ?? "All Branches"}
            </span>
            {m.hasManagerPin && (
              <span className="rounded-full bg-success-subtle px-2 py-0.5 text-[10px] font-semibold text-success">
                PIN Set
              </span>
            )}
            {m.overrideCount > 0 && (
              <span className="rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-semibold text-primary">
                {m.overrideCount} overrides
              </span>
            )}
          </div>

          <p className="font-mono text-[11px] text-muted-foreground">
            Last login: {formatDateTime(m.lastLoginAt)}
          </p>

          <div className="flex items-center gap-2 border-t border-border-subtle pt-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => onEdit(m)}
              className="min-h-11 flex-1 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground active:bg-card-subtle disabled:opacity-50"
            >
              Edit Member
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onToggleStatus(m)}
              className={`min-h-11 flex-1 rounded-xl border px-3 text-xs font-semibold disabled:opacity-50 ${
                m.isActive
                  ? "border-destructive-border bg-destructive-subtle text-destructive"
                  : "border-success-border bg-success-subtle text-success"
              }`}
            >
              {m.isActive ? "Suspend" : "Activate"}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
