import { and, eq } from "drizzle-orm";
import { withTenantContext, type DatabaseTransaction } from "@/db";
import { tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { routeBeats } from "@/db/schema/06-customer-schemes-sales";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { isEligibleDriverRole, isEligibleOrderTakerRole } from "@/lib/company/admin/staff-role-filters";
import {
  makeDirectoryCode,
  mapDirectoryPgError,
  writeDirectoryAuditLog,
} from "./directory-portal-helper";
import { listTradeDirectoryData } from "./directory-queries";
import {
  DirectoryDomainError,
  type AuditMetaInput,
  type RouteBeatDto,
} from "./types";
import {
  assertManageB2bPermission,
  isValidUuid,
  optionalText,
  requireText,
} from "./validators";

async function findBeatOrThrow(
  session: HydratedSessionPayload,
  beatId: string
): Promise<RouteBeatDto> {
  await invalidateTenantTags(session.activeTenantId, ["directory", "sales"]);
  const payload = await listTradeDirectoryData(session);
  const found = payload.beats.find((b) => b.id === beatId);
  if (!found) throw new DirectoryDomainError("NOT_FOUND", "Route beat not found.", 404);
  return found;
}

async function assertBeatStaffEligibilityInTx(
  tx: DatabaseTransaction,
  tenantId: string,
  userId: string | null,
  roleKind: "ORDER_TAKER" | "DRIVER"
): Promise<void> {
  if (!userId) return;
  const [m] = await tx
    .select({ roleType: tenantMemberships.roleType })
    .from(tenantMemberships)
    .where(and(eq(tenantMemberships.tenantId, tenantId), eq(tenantMemberships.globalUserId, userId), eq(tenantMemberships.isActive, true)))
    .limit(1);
  if (!m) throw new DirectoryDomainError("NOT_FOUND", "Assigned staff member is not active in this tenant.", 404);
  const ok = roleKind === "ORDER_TAKER" ? isEligibleOrderTakerRole(m.roleType) : isEligibleDriverRole(m.roleType);
  if (!ok) {
    throw new DirectoryDomainError("VALIDATION_ERROR", `Staff role ${m.roleType} cannot be assigned as beat ${roleKind === "ORDER_TAKER" ? "Order Taker" : "Driver"}.`, 400);
  }
}

export async function createRouteBeat(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<RouteBeatDto> {
  assertManageB2bPermission(session);
  const branchId = isValidUuid(body.branchId) ? body.branchId.trim() : session.activeBranchId;
  if (!branchId) {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Branch selection is required for route beat.", 400);
  }
  const beatCode = optionalText(body.beatCode, 50)?.toUpperCase() ?? makeDirectoryCode("BT");
  const beatName = requireText(body.beatName, "Beat Name", 150);
  const cityOrZone = requireText(body.cityOrZone, "City / Zone", 100);
  const territoryName = optionalText(body.territoryName, 100);
  const scheduledDayOfWeek = optionalText(body.scheduledDayOfWeek, 30);
  const assignedOrderTakerUserId = isValidUuid(body.assignedOrderTakerUserId)
    ? body.assignedOrderTakerUserId.trim()
    : null;
  const assignedDriverUserId = isValidUuid(body.assignedDriverUserId)
    ? body.assignedDriverUserId.trim()
    : null;

  const beatId = await withTenantContext(session.activeTenantId, async (tx) => {
    try {
      await assertBeatStaffEligibilityInTx(tx, session.activeTenantId, assignedOrderTakerUserId, "ORDER_TAKER");
      await assertBeatStaffEligibilityInTx(tx, session.activeTenantId, assignedDriverUserId, "DRIVER");
      const [inserted] = await tx
        .insert(routeBeats)
        .values({
          tenantId: session.activeTenantId,
          branchId,
          beatCode,
          beatName,
          cityOrZone,
          territoryName,
          scheduledDayOfWeek,
          assignedOrderTakerUserId,
          assignedDriverUserId,
          isActive: body.isActive !== false,
        })
        .returning({ id: routeBeats.id });

      await writeDirectoryAuditLog(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actionType: "CREATE_ROUTE_BEAT",
        entityTable: "route_beats",
        entityId: inserted.id,
        newValues: { beatCode, beatName, cityOrZone },
        meta,
      });

      return inserted.id;
    } catch (err) {
      mapDirectoryPgError(err, `Route beat code "${beatCode}" already exists.`);
    }
  });

  await invalidateTenantTags(session.activeTenantId, ["directory", "sales"]);
  return findBeatOrThrow(session, beatId);
}

export async function updateRouteBeat(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<RouteBeatDto> {
  assertManageB2bPermission(session);
  if (!isValidUuid(body.id)) {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Valid route beat id is required.", 400);
  }
  const beatId = body.id.trim();

  await withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(routeBeats)
      .where(and(eq(routeBeats.id, beatId), eq(routeBeats.tenantId, session.activeTenantId)))
      .limit(1);

    if (!existing) throw new DirectoryDomainError("NOT_FOUND", "Route beat not found.", 404);

    const nextOtId =
      body.assignedOrderTakerUserId !== undefined
        ? isValidUuid(body.assignedOrderTakerUserId)
          ? body.assignedOrderTakerUserId.trim()
          : null
        : existing.assignedOrderTakerUserId;
    const nextDriverId =
      body.assignedDriverUserId !== undefined
        ? isValidUuid(body.assignedDriverUserId)
          ? body.assignedDriverUserId.trim()
          : null
        : existing.assignedDriverUserId;
    if (body.assignedOrderTakerUserId !== undefined) {
      await assertBeatStaffEligibilityInTx(tx, session.activeTenantId, nextOtId, "ORDER_TAKER");
    }
    if (body.assignedDriverUserId !== undefined) {
      await assertBeatStaffEligibilityInTx(tx, session.activeTenantId, nextDriverId, "DRIVER");
    }

    await tx
      .update(routeBeats)
      .set({
        beatName: body.beatName !== undefined ? requireText(body.beatName, "Beat Name", 150) : existing.beatName,
        cityOrZone:
          body.cityOrZone !== undefined ? requireText(body.cityOrZone, "City / Zone", 100) : existing.cityOrZone,
        territoryName:
          body.territoryName !== undefined ? optionalText(body.territoryName, 100) : existing.territoryName,
        scheduledDayOfWeek:
          body.scheduledDayOfWeek !== undefined
            ? optionalText(body.scheduledDayOfWeek, 30)
            : existing.scheduledDayOfWeek,
        assignedOrderTakerUserId: nextOtId,
        assignedDriverUserId: nextDriverId,
        isActive: body.isActive !== undefined ? body.isActive === true : existing.isActive,
      })
      .where(eq(routeBeats.id, existing.id));

    await writeDirectoryAuditLog(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "UPDATE_ROUTE_BEAT",
      entityTable: "route_beats",
      entityId: existing.id,
      oldValues: { beatName: existing.beatName, isActive: existing.isActive },
      newValues: { beatName: body.beatName ?? existing.beatName, isActive: body.isActive ?? existing.isActive },
      meta,
    });
  });

  await invalidateTenantTags(session.activeTenantId, ["directory", "sales"]);
  const payload = await listTradeDirectoryData(session);
  const found = payload.beats.find((b) => b.id === beatId);
  if (!found) throw new DirectoryDomainError("NOT_FOUND", "Updated route beat not found.", 404);
  return found;
}
