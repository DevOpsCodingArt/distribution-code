import type { NextRequest, NextResponse } from "next/server";
import type { DatabaseTransaction } from "@/db";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { apiError, apiSuccess, type ApiEnvelope } from "@/lib/api-response";
import { AuthError, getServerSession, type HydratedSessionPayload } from "@/lib/auth/session";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { withApiServerTiming } from "@/lib/perf/request-profiler";
import { assertObjectKeyAccess, parseAndValidateObjectKey } from "@/lib/storage/media-presets";
import { StorageDomainError } from "@/lib/storage/types";
import { PlanQuotaExceededError } from "../plan-quota-guard";
import { type AdminAuditMeta, AdminDomainError } from "./admin-types";

export function assertCompanyStaffSession(session: HydratedSessionPayload): void {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Portal accounts cannot access company administration.");
  }
}

export function assertStaffAccess(session: HydratedSessionPayload): void {
  assertCompanyStaffSession(session);
  const ok = session.permissions.includes("staff.manage_members") || session.permissions.includes("rbac.manage_users");
  if (!ok) throw new AuthError("FORBIDDEN", 403, "Requires staff.manage_members or rbac.manage_users permission.");
}

export function assertRbacAccess(session: HydratedSessionPayload): void {
  assertCompanyStaffSession(session);
  if (!session.permissions.includes("rbac.manage_users")) {
    throw new AuthError("FORBIDDEN", 403, "Requires rbac.manage_users permission.");
  }
}

export function assertApprovalAccess(session: HydratedSessionPayload): void {
  assertCompanyStaffSession(session);
  const ok =
    session.permissions.includes("rbac.approve_requests") ||
    session.permissions.includes("rbac.manage_users");
  if (!ok) {
    throw new AuthError("FORBIDDEN", 403, "Requires rbac.approve_requests or rbac.manage_users permission.");
  }
}

export function assertAuditAccess(session: HydratedSessionPayload): void {
  assertCompanyStaffSession(session);
  const ok =
    session.roleType === "OWNER_CEO" ||
    session.isPlatformSuperAdmin ||
    session.permissions.includes("audit.view_logs") ||
    session.permissions.includes("audit.export_logs");
  if (!ok) throw new AuthError("FORBIDDEN", 403, "Requires audit.view_logs permission.");
}

export function assertWhiteLabelAccess(session: HydratedSessionPayload): void {
  assertCompanyStaffSession(session);
  const ok =
    session.roleType === "OWNER_CEO" ||
    session.isPlatformSuperAdmin ||
    session.permissions.includes("settings.white_label");
  if (!ok) throw new AuthError("FORBIDDEN", 403, "Requires settings.white_label permission.");
}

export function sanitizeAdminMediaKey(
  session: HydratedSessionPayload,
  rawKey: string | null,
  expectedSegment: "logos" | "avatars"
): string | null {
  if (!rawKey) return null;
  const parsed = parseAndValidateObjectKey(rawKey);
  if (parsed.categorySegment !== expectedSegment) {
    throw new AdminDomainError("VALIDATION_ERROR", `Image must belong to ${expectedSegment} media bucket.`, 400);
  }
  assertObjectKeyAccess(session, parsed, "CONFIRM");
  return parsed.rawKey;
}

export async function writeAdminAudit(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    actorUserId: string;
    moduleName: "staff" | "rbac" | "audit" | "settings";
    actionType: string;
    entityTable: string;
    entityId: string;
    oldValues?: Record<string, unknown>;
    newValues: Record<string, unknown>;
    reason?: string | null;
    meta: AdminAuditMeta;
  }
): Promise<void> {
  await tx.insert(immutableAuditLogs).values({
    tenantId: params.tenantId,
    actorUserId: params.actorUserId,
    moduleName: params.moduleName,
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

export async function withAdminApiSession<T>(
  request: NextRequest,
  handler: (ctx: { session: HydratedSessionPayload; meta: AdminAuditMeta }) => Promise<{ data: T; status?: number }>
): Promise<NextResponse<ApiEnvelope<T | null>>> {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";
  return withApiServerTiming<ApiEnvelope<T | null>>(`${request.method} ${request.nextUrl.pathname}`, async () => {
    try {
      const session = await getServerSession();
      if (!session) return { response: apiError("UNAUTHORIZED", "Authentication required.", 401, fallbackSlug) };
      const meta: AdminAuditMeta = {
        ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? null,
        deviceInfo: request.headers.get("user-agent") ?? null,
      };
      const out = await handler({ session, meta });
      if (request.method !== "GET" && request.method !== "HEAD") {
        await invalidateTenantTags(session.activeTenantId, [
          "dashboard",
          "staff",
          "rbac",
          "settings",
          "logs",
          "sales",
          "finance",
          "directory",
          "announcements",
        ]);
      }
      return {
        response: apiSuccess(out.data, out.status ?? 200, session.activeTenantSlug),
        rawData: out.data,
      };
    } catch (err) {
      if (
        err instanceof AuthError ||
        err instanceof AdminDomainError ||
        err instanceof StorageDomainError ||
        err instanceof PlanQuotaExceededError
      ) {
        return { response: apiError(err.code, err.message, err.status, fallbackSlug) };
      }
      console.error("[company/admin/api] Unhandled error:", err);
      return { response: apiError("INTERNAL_ERROR", "Unable to process administration request.", 500, fallbackSlug) };
    }
  });
}

export async function readAdminJsonBody(request: NextRequest): Promise<Record<string, unknown>> {
  const parsed = await request.json().catch(() => null);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new AdminDomainError("VALIDATION_ERROR", "Invalid JSON request body.", 400);
  }
  return parsed as Record<string, unknown>;
}
