import { and, asc, eq, inArray } from "drizzle-orm";
import { withTenantContext } from "@/db";
import {
  brandDivisions,
  globalUsers,
  tenantBranches,
  tenantMemberships,
} from "@/db/schema/01-tenant-and-network";
import { permissionGroups, userPermissionOverrides } from "@/db/schema/02-rbac-and-security";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { routeBeats } from "@/db/schema/06-customer-schemes-sales";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { assertStaffAccess } from "./admin-route-helpers";
import { COMPANY_STAFF_ROLES, type StaffWorkspacePayload } from "./admin-types";

const FIELD_ROLES = new Set(["ORDER_TAKER_SFA", "VAN_SALESMAN", "DELIVERY_DRIVER"]);

export async function getStaffWorkspaceData(session: HydratedSessionPayload): Promise<StaffWorkspacePayload> {
  assertStaffAccess(session);
  return withTenantContext(session.activeTenantId, async (tx) => {
    const [memberships, branches, divisions, groups, overrides, beats, vanWarehouses] = await Promise.all([
      tx
        .select({
          membershipId: tenantMemberships.id,
          userId: globalUsers.id,
          fullName: globalUsers.fullName,
          phone: globalUsers.phone,
          email: globalUsers.email,
          avatarUrl: globalUsers.avatarUrl,
          roleType: tenantMemberships.roleType,
          employeeCode: tenantMemberships.employeeCode,
          branchId: tenantMemberships.branchId,
          brandDivisionId: tenantMemberships.brandDivisionId,
          permissionGroupId: tenantMemberships.permissionGroupId,
          managerOverridePinHash: tenantMemberships.managerOverridePinHash,
          isActive: tenantMemberships.isActive,
          lastLoginAt: globalUsers.lastLoginAt,
          joinedAt: tenantMemberships.joinedAt,
        })
        .from(tenantMemberships)
        .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
        .where(
          and(
            eq(tenantMemberships.tenantId, session.activeTenantId),
            inArray(tenantMemberships.roleType, [...COMPANY_STAFF_ROLES])
          )
        )
        .orderBy(asc(globalUsers.fullName)),
      tx
        .select({ id: tenantBranches.id, branchCode: tenantBranches.branchCode, branchName: tenantBranches.branchName, city: tenantBranches.city })
        .from(tenantBranches)
        .where(and(eq(tenantBranches.tenantId, session.activeTenantId), eq(tenantBranches.isActive, true)))
        .orderBy(asc(tenantBranches.branchName)),
      tx
        .select({ id: brandDivisions.id, divisionCode: brandDivisions.divisionCode, divisionName: brandDivisions.divisionName })
        .from(brandDivisions)
        .where(and(eq(brandDivisions.tenantId, session.activeTenantId), eq(brandDivisions.isActive, true)))
        .orderBy(asc(brandDivisions.divisionName)),
      tx
        .select({ id: permissionGroups.id, groupName: permissionGroups.groupName })
        .from(permissionGroups)
        .where(eq(permissionGroups.tenantId, session.activeTenantId))
        .orderBy(asc(permissionGroups.groupName)),
      tx
        .select({ membershipId: userPermissionOverrides.membershipId })
        .from(userPermissionOverrides)
        .where(eq(userPermissionOverrides.tenantId, session.activeTenantId)),
      tx
        .select({
          id: routeBeats.id,
          beatCode: routeBeats.beatCode,
          beatName: routeBeats.beatName,
          cityOrZone: routeBeats.cityOrZone,
          scheduledDayOfWeek: routeBeats.scheduledDayOfWeek,
          assignedOrderTakerUserId: routeBeats.assignedOrderTakerUserId,
          assignedDriverUserId: routeBeats.assignedDriverUserId,
        })
        .from(routeBeats)
        .where(and(eq(routeBeats.tenantId, session.activeTenantId), eq(routeBeats.isActive, true)))
        .orderBy(asc(routeBeats.beatName)),
      tx
        .select({
          id: warehouses.id,
          warehouseCode: warehouses.warehouseCode,
          warehouseName: warehouses.warehouseName,
          vehiclePlateNumber: warehouses.vehiclePlateNumber,
          assignedVehicleUserId: warehouses.assignedVehicleUserId,
        })
        .from(warehouses)
        .where(
          and(
            eq(warehouses.tenantId, session.activeTenantId),
            eq(warehouses.warehouseType, "VAN_VEHICLE"),
            eq(warehouses.isActive, true)
          )
        )
        .orderBy(asc(warehouses.warehouseName)),
    ]);

    const branchMap = new Map(branches.map((b) => [b.id, b.branchName]));
    const divMap = new Map(divisions.map((d) => [d.id, d.divisionName]));
    const grpMap = new Map(groups.map((g) => [g.id, g.groupName]));
    const overrideCountMap = new Map<string, number>();
    for (const o of overrides) {
      overrideCountMap.set(o.membershipId, (overrideCountMap.get(o.membershipId) ?? 0) + 1);
    }

    const members = memberships.map((m) => ({
      membershipId: m.membershipId,
      userId: m.userId,
      fullName: m.fullName,
      phone: m.phone,
      email: m.email,
      avatarUrl: m.avatarUrl,
      roleType: m.roleType,
      employeeCode: m.employeeCode,
      branchId: m.branchId,
      branchName: m.branchId ? (branchMap.get(m.branchId) ?? null) : null,
      brandDivisionId: m.brandDivisionId,
      divisionName: m.brandDivisionId ? (divMap.get(m.brandDivisionId) ?? null) : null,
      permissionGroupId: m.permissionGroupId,
      permissionGroupName: m.permissionGroupId ? (grpMap.get(m.permissionGroupId) ?? null) : null,
      overrideCount: overrideCountMap.get(m.membershipId) ?? 0,
      hasManagerPin: Boolean(m.managerOverridePinHash),
      isActive: m.isActive,
      lastLoginAt: m.lastLoginAt ? m.lastLoginAt.toISOString() : null,
      joinedAt: m.joinedAt.toISOString(),
    }));

    const activeMembers = members.filter((m) => m.isActive);
    const fieldForceCount = activeMembers.filter((m) => FIELD_ROLES.has(m.roleType)).length;
    const unassignedBeats = beats.filter((b) => !b.assignedOrderTakerUserId || !b.assignedDriverUserId).length;
    const unassignedVehicles = vanWarehouses.filter((v) => !v.assignedVehicleUserId).length;

    return {
      permissions: { canManageRbac: session.permissions.includes("rbac.manage_users") },
      kpis: {
        activeTeamCount: activeMembers.length,
        inactiveTeamCount: members.length - activeMembers.length,
        fieldForceCount,
        officeCounterCount: activeMembers.length - fieldForceCount,
        unassignedFieldSlotsCount: unassignedBeats + unassignedVehicles,
      },
      members,
      branches,
      divisions,
      permissionGroups: groups,
      beats,
      vehicles: vanWarehouses,
    };
  });
}
