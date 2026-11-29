"use client";

import Image from "next/image";
import type { ReactElement } from "react";
import type {
  BeatAssignmentDto,
  StaffMemberRowDto,
  VehicleAssignmentDto,
} from "@/lib/company/admin/admin-types";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import { isEligibleDriverRole, isEligibleOrderTakerRole } from "@/lib/company/admin/staff-role-filters";
import { formatDateTime, initialsFor, ROLE_LABELS } from "../admin/admin-format";
import { StaffMobileCards } from "./StaffMobileCards";

function StaffAvatar({ member }: { member: StaffMemberRowDto }): ReactElement {
  if (member.avatarUrl) {
    return (
      <Image
        src={buildMediaViewUrl(member.avatarUrl)}
        alt={member.fullName}
        width={36}
        height={36}
        unoptimized
        className="h-9 w-9 rounded-full border border-border-subtle object-cover"
      />
    );
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary-subtle font-mono text-xs font-bold text-primary">
      {initialsFor(member.fullName)}
    </span>
  );
}

export function StaffDirectoryTable({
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
  if (members.length === 0) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center shadow-sm">
        <p className="text-sm font-bold text-foreground">No staff members match your filters</p>
        <p className="mt-1 text-xs text-muted-foreground">Try clearing filters or onboard a new team member.</p>
      </div>
    );
  }

  return (
    <>
      <StaffMobileCards members={members} busy={busy} onEdit={onEdit} onToggleStatus={onToggleStatus} />
      <div className="hidden md:block overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-sm">
      <table className="w-full text-left">
        <thead className="bg-card-subtle text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5">Member</th>
            <th className="px-4 py-2.5">Role & Access</th>
            <th className="px-4 py-2.5">Branch / Division</th>
            <th className="px-4 py-2.5">Last Login</th>
            <th className="px-4 py-2.5">Status</th>
            <th className="px-4 py-2.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.membershipId} className="border-t border-border-subtle transition-colors hover:bg-card-subtle">
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <StaffAvatar member={m} />
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {m.fullName}
                      {m.employeeCode && <span className="ml-2 font-mono text-[11px] text-muted-foreground">({m.employeeCode})</span>}
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {m.phone}{m.email ? ` · ${m.email}` : ""}
                    </p>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3">
                <span className="rounded-full border border-border bg-card-subtle px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                  {ROLE_LABELS[m.roleType]}
                </span>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span>{m.permissionGroupName ?? "Role Defaults"}</span>
                  {m.overrideCount > 0 && <span className="font-semibold text-primary">· {m.overrideCount} overrides</span>}
                  {m.hasManagerPin && <span className="font-semibold text-success">· PIN Set</span>}
                </div>
              </td>
              <td className="px-4 py-3 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">{m.branchName ?? "All Branches"}</p>
                <p>{m.divisionName ?? "All Divisions"}</p>
              </td>
              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                {formatDateTime(m.lastLoginAt)}
              </td>
              <td className="px-4 py-3">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    m.isActive
                      ? "border-success-border bg-success-subtle text-success"
                      : "border-destructive-border bg-destructive-subtle text-destructive"
                  }`}
                >
                  {m.isActive ? "Active" : "Suspended"}
                </span>
              </td>
              <td className="px-4 py-3 text-right">
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onEdit(m)}
                    className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle disabled:opacity-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onToggleStatus(m)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                      m.isActive
                        ? "border-destructive-border bg-destructive-subtle text-destructive"
                        : "border-success-border bg-success-subtle text-success"
                    }`}
                  >
                    {m.isActive ? "Suspend" : "Activate"}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}

export function FieldAssignmentsPanel({
  beats,
  vehicles,
  members,
  busy,
  onAssign,
}: {
  beats: BeatAssignmentDto[];
  vehicles: VehicleAssignmentDto[];
  members: StaffMemberRowDto[];
  busy: boolean;
  onAssign: (targetType: "BEAT_ORDER_TAKER" | "BEAT_DRIVER" | "VEHICLE_DRIVER", targetId: string, userId: string | null) => void;
}): ReactElement {
  const activeStaff = members.filter((m) => m.isActive);
  const orderTakerStaff = activeStaff.filter((m) => isEligibleOrderTakerRole(m.roleType));
  const driverStaff = activeStaff.filter((m) => isEligibleDriverRole(m.roleType));

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-card shadow-sm">
        <div className="border-b border-border-subtle bg-card-subtle px-4 py-3">
          <h2 className="text-xs font-bold uppercase tracking-wide text-foreground">Route Beat Assignments ({beats.length})</h2>
        </div>
        {beats.length === 0 ? (
          <p className="p-6 text-center text-xs text-muted-foreground">No active route beats configured yet.</p>
        ) : (
          <div className="divide-y divide-border-subtle">
            {beats.map((b) => (
              <div key={b.id} className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-3 sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-foreground">{b.beatName}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {b.beatCode} · {b.cityOrZone}{b.scheduledDayOfWeek ? ` · ${b.scheduledDayOfWeek}` : ""}
                  </p>
                </div>
                <div>
                  <label htmlFor={`ot-${b.id}`} className="block text-[10px] font-semibold uppercase text-muted-foreground">Order Taker</label>
                  <select
                    id={`ot-${b.id}`}
                    disabled={busy}
                    value={b.assignedOrderTakerUserId ?? ""}
                    onChange={(e) => onAssign("BEAT_ORDER_TAKER", b.id, e.target.value || null)}
                    className="mt-1 min-h-11 md:min-h-0 w-full rounded-lg border border-input bg-input-background px-2.5 py-1.5 text-xs text-foreground"
                  >
                    <option value="">Unassigned</option>
                    {orderTakerStaff.map((s) => (
                      <option key={s.userId} value={s.userId}>{s.fullName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={`dr-${b.id}`} className="block text-[10px] font-semibold uppercase text-muted-foreground">Delivery Driver</label>
                  <select
                    id={`dr-${b.id}`}
                    disabled={busy}
                    value={b.assignedDriverUserId ?? ""}
                    onChange={(e) => onAssign("BEAT_DRIVER", b.id, e.target.value || null)}
                    className="mt-1 min-h-11 md:min-h-0 w-full rounded-lg border border-input bg-input-background px-2.5 py-1.5 text-xs text-foreground"
                  >
                    <option value="">Unassigned</option>
                    {driverStaff.map((s) => (
                      <option key={s.userId} value={s.userId}>{s.fullName}</option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-card shadow-sm">
        <div className="border-b border-border-subtle bg-card-subtle px-4 py-3">
          <h2 className="text-xs font-bold uppercase tracking-wide text-foreground">Delivery Vans & Fleet Custody ({vehicles.length})</h2>
        </div>
        {vehicles.length === 0 ? (
          <p className="p-6 text-center text-xs text-muted-foreground">No mobile van warehouses registered yet.</p>
        ) : (
          <div className="divide-y divide-border-subtle">
            {vehicles.map((v) => (
              <div key={v.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-foreground">{v.warehouseName}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {v.warehouseCode}{v.vehiclePlateNumber ? ` · Plate ${v.vehiclePlateNumber}` : ""}
                  </p>
                </div>
                <select
                  aria-label={`Assigned driver for ${v.warehouseName}`}
                  disabled={busy}
                  value={v.assignedVehicleUserId ?? ""}
                  onChange={(e) => onAssign("VEHICLE_DRIVER", v.id, e.target.value || null)}
                  className="min-h-11 md:min-h-0 rounded-lg border border-input bg-input-background px-2.5 py-1.5 text-xs text-foreground sm:w-52"
                >
                  <option value="">Unassigned</option>
                  {driverStaff.map((s) => (
                    <option key={s.userId} value={s.userId}>{s.fullName}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
