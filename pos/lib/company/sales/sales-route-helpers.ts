import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import type { NextRequest, NextResponse } from "next/server";
import type { DatabaseTransaction } from "@/db";
import { tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { apiError, apiSuccess, type ApiEnvelope } from "@/lib/api-response";
import { verifySecretAsync } from "@/lib/auth/password";
import {
  clearAuthFailures,
  isRateLimited,
  recordAuthFailure,
} from "@/lib/auth/rate-limit";
import { AuthError, getServerSession, type HydratedSessionPayload } from "@/lib/auth/session";
import { writeStandaloneAuditSafe } from "@/lib/company/admin/standalone-audit";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import { emitSecurityAlertNotification } from "@/lib/notifications/emit-admin-security";
import { withApiServerTiming } from "@/lib/perf/request-profiler";
import { assertObjectKeyAccess, parseAndValidateObjectKey } from "@/lib/storage/media-presets";
import { StorageDomainError } from "@/lib/storage/types";
import { type SalesAuditMeta, SalesDomainError, type SalesPermissionsDto } from "./sales-types";

export function makeSalesCode(prefix: string): string {
  return `${prefix}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

export function buildSalesPermissions(
  session: HydratedSessionPayload,
  lockedVanWarehouseId: string | null = null
): SalesPermissionsDto {
  const p = new Set(session.permissions);
  const isOwner = session.roleType === "OWNER_CEO" || session.isPlatformSuperAdmin;
  const canDeskBill = p.has("pos.counter_bill") || isOwner;
  const canApplyDiscount = p.has("pos.apply_discount") || p.has("pos.override_floor_price") || isOwner;
  const canBookOrder = p.has("orders.soft_lock") || p.has("orders.scope_any_customer") || isOwner;
  const canDispatchFleet = p.has("dispatch.manage_epod") || p.has("dispatch.create_load_sheet") || isOwner;
  const canManageAllFleet = isOwner || p.has("dispatch.create_load_sheet") || p.has("inventory.blind_grn");
  const canPrintDocs = isOwner || p.has("sales.print_documents") || canDeskBill || canBookOrder || canDispatchFleet;
  const isDriverOnly = !canDeskBill && !canBookOrder && canDispatchFleet;
  return {
    canDeskBill,
    canApplyDiscount,
    canPrintDocs,
    canBookOrder,
    canDispatchFleet,
    canManageAllFleet,
    canApproveCreditHold: p.has("rbac.approve_requests") || isOwner,
    canPreemptSoftLock: p.has("orders.override_soft_lock") || isOwner,
    canOverrideFloor: p.has("pos.override_floor_price") || isOwner,
    canTransferStock: p.has("inventory.transfer_stock") || p.has("inventory.blind_grn") || canManageAllFleet || isOwner,
    canViewWholesale: p.has("pricing.view_wholesale") || isOwner,
    canViewFloor: p.has("pricing.view_floor") || isOwner,
    canCollectKhata: p.has("khata.manage_ledgers") || p.has("finance.roznamcha") || canDispatchFleet || isOwner,
    isDriverOnly,
    lockedVanWarehouseId: session.roleType === "VAN_SALESMAN" ? lockedVanWarehouseId : null,
  };
}

export function assertSalesWorkspaceAccess(session: HydratedSessionPayload): SalesPermissionsDto {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Portal accounts cannot access company Sales & Dispatch.");
  }
  const perms = buildSalesPermissions(session);
  if (!perms.canDeskBill && !perms.canBookOrder && !perms.canDispatchFleet) {
    throw new AuthError("FORBIDDEN", 403, "Missing sales, POS, or dispatch permission.");
  }
  return perms;
}

export async function findAssignedVanWarehouseIdInTx(
  tx: DatabaseTransaction,
  tenantId: string,
  userId: string
): Promise<string | null> {
  const [van] = await tx
    .select({ id: warehouses.id })
    .from(warehouses)
    .where(
      and(
        eq(warehouses.tenantId, tenantId),
        eq(warehouses.warehouseType, "VAN_VEHICLE"),
        eq(warehouses.assignedVehicleUserId, userId),
        eq(warehouses.isActive, true)
      )
    )
    .limit(1);
  return van?.id ?? null;
}

export async function verifyManagerOverridePinInTx(
  tx: DatabaseTransaction,
  tenantId: string,
  pin: string | null | undefined,
  actorUserId?: string
): Promise<string | null> {
  if (!pin || pin.trim().length < 4) return null;
  const rateKey = `pin:${tenantId}:${actorUserId ?? "staff"}`;
  const limit = isRateLimited(rateKey, 5);
  if (limit.limited) {
    throw new SalesDomainError(
      "PIN_LOCKED_OUT",
      `Too many invalid Manager PIN attempts. Try again in ${limit.retryAfterSeconds}s.`,
      429
    );
  }

  const managers = await tx
    .select({ userId: tenantMemberships.globalUserId, hash: tenantMemberships.managerOverridePinHash })
    .from(tenantMemberships)
    .where(
      and(
        eq(tenantMemberships.tenantId, tenantId),
        eq(tenantMemberships.isActive, true),
        inArray(tenantMemberships.roleType, ["OWNER_CEO", "OPERATIONS_MANAGER"]),
        isNotNull(tenantMemberships.managerOverridePinHash)
      )
    );
  const trimmedPin = pin.trim();
  for (const m of managers) {
    if (await verifySecretAsync(trimmedPin, m.hash)) {
      clearAuthFailures(rateKey);
      return m.userId;
    }
  }

  const fails = recordAuthFailure(rateKey, 15 * 60_000);
  void writeStandaloneAuditSafe({
    tenantId,
    actorUserId: actorUserId ?? null,
    moduleName: "rbac",
    actionType: "MANAGER_PIN_FAILED",
    entityTable: "tenant_memberships",
    entityId: actorUserId ?? tenantId,
    newValues: { failedAttemptsInWindow: fails },
  });
  if (fails >= 3) {
    scheduleNotificationsAfter(() =>
      emitSecurityAlertNotification({
        kind: "PIN_FAILURE_ALERT",
        tenantId,
        actorUserId: actorUserId ?? null,
        failedAttempts: fails,
      })
    );
  }
  return null;
}

export function sanitizeEpodPhotoKey(session: HydratedSessionPayload, rawKey: string | null): string | null {
  if (!rawKey) return null;
  const parsed = parseAndValidateObjectKey(rawKey);
  if (parsed.categorySegment !== "epod") {
    throw new SalesDomainError("VALIDATION_ERROR", "e-POD image must belong to epod media bucket.", 400);
  }
  assertObjectKeyAccess(session, parsed, "CONFIRM");
  return parsed.rawKey;
}

export async function writeSalesAudit(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    actorUserId: string;
    actionType: string;
    entityTable: string;
    entityId: string;
    oldValues?: Record<string, unknown>;
    newValues: Record<string, unknown>;
    reason?: string | null;
    meta: SalesAuditMeta;
  }
): Promise<void> {
  await tx.insert(immutableAuditLogs).values({
    tenantId: params.tenantId,
    actorUserId: params.actorUserId,
    moduleName: "sales",
    actionType: params.actionType,
    entityTable: params.entityTable,
    entityId: params.entityId,
    oldValues: params.oldValues ?? {},
    newValues: params.newValues,
    reason: params.reason ?? null,
    ipAddress: params.meta.ipAddress,
    deviceInfo: params.meta.deviceInfo,
  });
}

export async function withSalesApiSession<T>(
  request: NextRequest,
  handler: (ctx: { session: HydratedSessionPayload; meta: SalesAuditMeta }) => Promise<{ data: T; status?: number }>
): Promise<NextResponse<ApiEnvelope<T | null>>> {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";
  return withApiServerTiming<ApiEnvelope<T | null>>(`${request.method} ${request.nextUrl.pathname}`, async () => {
    try {
      const session = await getServerSession();
      if (!session) return { response: apiError("UNAUTHORIZED", "Authentication required.", 401, fallbackSlug) };
      const meta: SalesAuditMeta = {
        ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? null,
        deviceInfo: request.headers.get("user-agent") ?? null,
      };
      const out = await handler({ session, meta });
      if (request.method !== "GET" && request.method !== "HEAD") {
        await invalidateTenantTags(session.activeTenantId, [
          "dashboard",
          "sales",
          "inventory",
          "khata",
          "finance",
          "logs",
        ]);
      }
      return {
        response: apiSuccess(out.data, out.status ?? 200, session.activeTenantSlug),
        rawData: out.data,
      };
    } catch (err) {
      if (err instanceof AuthError || err instanceof SalesDomainError || err instanceof StorageDomainError) {
        return { response: apiError(err.code, err.message, err.status, fallbackSlug) };
      }
      console.error("[company/sales/api] Unhandled error:", err);
      return { response: apiError("INTERNAL_ERROR", "Unable to process sales or dispatch request.", 500, fallbackSlug) };
    }
  });
}

export async function readSalesJsonBody(request: NextRequest): Promise<Record<string, unknown>> {
  const parsed = await request.json().catch(() => null);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new SalesDomainError("VALIDATION_ERROR", "Invalid JSON request body.", 400);
  }
  return parsed as Record<string, unknown>;
}
