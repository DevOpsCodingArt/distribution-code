import { queryTenantSingleRtt } from "@/db/single-rtt";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { getOrLoadTenantCache } from "@/lib/cache/tenant-cache";
import { assertStaffAccess } from "./admin-route-helpers";
import {
  type BeatAssignmentDto,
  COMPANY_STAFF_ROLES,
  type StaffMemberRowDto,
  type StaffWorkspacePayload,
  type VehicleAssignmentDto,
} from "./admin-types";

export type StaffTabScope = "DIRECTORY" | "ASSIGNMENTS" | "PICKERS" | "ALL";

interface RawStaffCtePayload {
  activeTeamCount: number;
  inactiveTeamCount: number;
  fieldForceCount: number;
  unassignedFieldSlotsCount: number;
  assignmentsCount: number;
  members: StaffMemberRowDto[];
  branches: StaffWorkspacePayload["branches"];
  divisions: StaffWorkspacePayload["divisions"];
  permissionGroups: StaffWorkspacePayload["permissionGroups"];
  beats: BeatAssignmentDto[];
  vehicles: VehicleAssignmentDto[];
}

const STAFF_ROLES_SQL_LIST = COMPANY_STAFF_ROLES.map((r) => `'${r}'`).join(", ");

const STAFF_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
p AS (
  SELECT
    ($2->>'incDir')::boolean AS inc_dir,
    ($2->>'incAssign')::boolean AS inc_assign,
    ($2->>'incPickers')::boolean AS inc_pick
),
members_all AS (
  SELECT
    tm.id AS "membershipId",
    gu.id AS "userId",
    gu.full_name AS "fullName",
    gu.phone,
    gu.email,
    gu.avatar_url AS "avatarUrl",
    tm.role_type AS "roleType",
    tm.employee_code AS "employeeCode",
    tm.branch_id AS "branchId",
    tb.branch_name AS "branchName",
    tm.brand_division_id AS "brandDivisionId",
    bd.division_name AS "divisionName",
    tm.permission_group_id AS "permissionGroupId",
    pg.group_name AS "permissionGroupName",
    COALESCE((
      SELECT COUNT(*)::int FROM _rls r2 CROSS JOIN user_permission_overrides upo
      WHERE r2.ok IS NOT NULL AND upo.tenant_id = $1::uuid AND upo.membership_id = tm.id
    ), 0) AS "overrideCount",
    (tm.manager_override_pin_hash IS NOT NULL) AS "hasManagerPin",
    tm.is_active AS "isActive",
    CASE WHEN gu.last_login_at IS NULL THEN NULL ELSE to_jsonb(gu.last_login_at)#>>'{}' END AS "lastLoginAt",
    to_jsonb(tm.joined_at)#>>'{}' AS "joinedAt"
  FROM _rls CROSS JOIN tenant_memberships tm
  INNER JOIN global_users gu ON gu.id = tm.global_user_id
  LEFT JOIN tenant_branches tb ON tb.id = tm.branch_id AND tb.tenant_id = $1::uuid
  LEFT JOIN brand_divisions bd ON bd.id = tm.brand_division_id AND bd.tenant_id = $1::uuid
  LEFT JOIN permission_groups pg ON pg.id = tm.permission_group_id AND pg.tenant_id = $1::uuid
  WHERE _rls.ok IS NOT NULL
    AND tm.tenant_id = $1::uuid
    AND tm.role_type IN (${STAFF_ROLES_SQL_LIST})
  ORDER BY gu.full_name ASC
),
beats_all AS (
  SELECT
    rb.id,
    rb.beat_code AS "beatCode",
    rb.beat_name AS "beatName",
    rb.city_or_zone AS "cityOrZone",
    rb.scheduled_day_of_week AS "scheduledDayOfWeek",
    rb.assigned_order_taker_user_id AS "assignedOrderTakerUserId",
    rb.assigned_driver_user_id AS "assignedDriverUserId"
  FROM _rls CROSS JOIN route_beats rb
  WHERE _rls.ok IS NOT NULL AND rb.tenant_id = $1::uuid AND rb.is_active = true
  ORDER BY rb.beat_name ASC
),
vans_all AS (
  SELECT
    w.id,
    w.warehouse_code AS "warehouseCode",
    w.warehouse_name AS "warehouseName",
    w.vehicle_plate_number AS "vehiclePlateNumber",
    w.assigned_vehicle_user_id AS "assignedVehicleUserId"
  FROM _rls CROSS JOIN warehouses w
  WHERE _rls.ok IS NOT NULL
    AND w.tenant_id = $1::uuid
    AND w.warehouse_type = 'VAN_VEHICLE'
    AND w.is_active = true
  ORDER BY w.warehouse_name ASC
),
branches_cte AS (
  SELECT tb.id, tb.branch_code AS "branchCode", tb.branch_name AS "branchName", tb.city
  FROM _rls CROSS JOIN p CROSS JOIN tenant_branches tb
  WHERE _rls.ok IS NOT NULL AND p.inc_pick AND tb.tenant_id = $1::uuid AND tb.is_active = true
  ORDER BY tb.branch_name ASC
),
divs_cte AS (
  SELECT bd.id, bd.division_code AS "divisionCode", bd.division_name AS "divisionName"
  FROM _rls CROSS JOIN p CROSS JOIN brand_divisions bd
  WHERE _rls.ok IS NOT NULL AND p.inc_pick AND bd.tenant_id = $1::uuid AND bd.is_active = true
  ORDER BY bd.division_name ASC
),
grps_cte AS (
  SELECT pg.id, pg.group_name AS "groupName"
  FROM _rls CROSS JOIN p CROSS JOIN permission_groups pg
  WHERE _rls.ok IS NOT NULL AND p.inc_pick AND pg.tenant_id = $1::uuid
  ORDER BY pg.group_name ASC
)
SELECT jsonb_build_object(
  'activeTeamCount', COALESCE((SELECT COUNT(*)::int FROM members_all WHERE "isActive" = true), 0),
  'inactiveTeamCount', COALESCE((SELECT COUNT(*)::int FROM members_all WHERE "isActive" = false), 0),
  'fieldForceCount', COALESCE((SELECT COUNT(*)::int FROM members_all WHERE "isActive" = true AND "roleType" IN ('ORDER_TAKER_SFA', 'VAN_SALESMAN', 'DELIVERY_DRIVER')), 0),
  'unassignedFieldSlotsCount', (
    COALESCE((SELECT COUNT(*)::int FROM beats_all WHERE "assignedOrderTakerUserId" IS NULL OR "assignedDriverUserId" IS NULL), 0) +
    COALESCE((SELECT COUNT(*)::int FROM vans_all WHERE "assignedVehicleUserId" IS NULL), 0)
  ),
  'assignmentsCount', (
    COALESCE((SELECT COUNT(*)::int FROM beats_all), 0) +
    COALESCE((SELECT COUNT(*)::int FROM vans_all), 0)
  ),
  'members', CASE WHEN (SELECT inc_dir FROM p) THEN COALESCE((SELECT jsonb_agg(row_to_json(m)) FROM members_all m), '[]'::jsonb) ELSE '[]'::jsonb END,
  'beats', CASE WHEN (SELECT inc_assign FROM p) THEN COALESCE((SELECT jsonb_agg(row_to_json(b)) FROM beats_all b), '[]'::jsonb) ELSE '[]'::jsonb END,
  'vehicles', CASE WHEN (SELECT inc_assign FROM p) THEN COALESCE((SELECT jsonb_agg(row_to_json(v)) FROM vans_all v), '[]'::jsonb) ELSE '[]'::jsonb END,
  'branches', COALESCE((SELECT jsonb_agg(row_to_json(br)) FROM branches_cte br), '[]'::jsonb),
  'divisions', COALESCE((SELECT jsonb_agg(row_to_json(dv)) FROM divs_cte dv), '[]'::jsonb),
  'permissionGroups', COALESCE((SELECT jsonb_agg(row_to_json(gp)) FROM grps_cte gp), '[]'::jsonb)
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;

export async function getStaffWorkspaceData(
  session: HydratedSessionPayload,
  options: { tab?: StaffTabScope } = {}
): Promise<StaffWorkspacePayload> {
  assertStaffAccess(session);
  const tab = options.tab ?? "ALL";
  const canManageRbac = session.permissions.includes("rbac.manage_users");
  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["staff-workspace", tab, canManageRbac],
      tags: ["staff"],
      ttlMs: 45_000,
    },
    async () => {
      const raw = await queryTenantSingleRtt<RawStaffCtePayload>(
        session.activeTenantId,
        STAFF_SINGLE_RTT_SQL,
        {
          incDir: tab === "DIRECTORY" || tab === "ALL",
          incAssign: tab === "ASSIGNMENTS" || tab === "ALL",
          incPickers: tab === "PICKERS" || tab === "ALL",
        }
      );

      return {
        permissions: { canManageRbac },
        kpis: {
          activeTeamCount: raw.activeTeamCount,
          inactiveTeamCount: raw.inactiveTeamCount,
          fieldForceCount: raw.fieldForceCount,
          officeCounterCount: Math.max(0, raw.activeTeamCount - raw.fieldForceCount),
          unassignedFieldSlotsCount: raw.unassignedFieldSlotsCount,
          assignmentsCount: raw.assignmentsCount,
        },
        members: raw.members,
        branches: raw.branches,
        divisions: raw.divisions,
        permissionGroups: raw.permissionGroups,
        beats: raw.beats,
        vehicles: raw.vehicles,
      };
    }
  );
}
