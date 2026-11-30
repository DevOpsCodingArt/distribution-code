import { randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import type { DatabaseTransaction } from "@/db";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { apiError, apiSuccess, type ApiEnvelope } from "@/lib/api-response";
import { AuthError, getServerSession, type HydratedSessionPayload } from "@/lib/auth/session";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { withApiServerTiming } from "@/lib/perf/request-profiler";
import { assertObjectKeyAccess, parseAndValidateObjectKey } from "@/lib/storage/media-presets";
import { deleteMediaObjectIfOwned } from "@/lib/storage/media-service";
import { StorageDomainError } from "@/lib/storage/types";
import { PlanQuotaExceededError } from "../plan-quota-guard";
import { type AuditMetaInput, InventoryDomainError } from "./inventory-types";

export function makeSecureCode(prefix: string): string {
  return `${prefix}-${randomBytes(6).toString("hex").toUpperCase()}`;
}

export function assertInventoryView(session: HydratedSessionPayload): void {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Buyer accounts cannot access company inventory.");
  }
  const ok =
    session.roleType === "OWNER_CEO" ||
    session.isPlatformSuperAdmin ||
    session.permissions.includes("inventory.blind_grn") ||
    session.permissions.includes("inventory.transfer_stock") ||
    session.permissions.includes("claims.inspect") ||
    session.permissions.includes("depot.consignment");
  if (!ok) throw new AuthError("FORBIDDEN", 403, "Missing inventory permission.");
}

export function assertInventoryManage(session: HydratedSessionPayload): void {
  assertInventoryView(session);
}

export function sanitizeProductMediaKey(session: HydratedSessionPayload, rawKey: string | null): string | null {
  if (!rawKey) return null;
  const parsed = parseAndValidateObjectKey(rawKey);
  if (parsed.categorySegment !== "products") {
    throw new InventoryDomainError("VALIDATION_ERROR", "Product image must belong to products media bucket.", 400);
  }
  assertObjectKeyAccess(session, parsed, "CONFIRM");
  return parsed.rawKey;
}

export async function cleanupReplacedProductImage(
  session: HydratedSessionPayload,
  oldKey: string | null,
  newKey: string | null
): Promise<void> {
  if (oldKey && oldKey !== newKey) {
    await deleteMediaObjectIfOwned(session, oldKey);
  }
}

export function mapPgInventoryError(err: unknown, dupMessage: string): never {
  if (err && typeof err === "object" && "code" in err) {
    const code = (err as { code?: string }).code;
    if (code === "23505") throw new InventoryDomainError("DUPLICATE_RECORD", dupMessage, 409);
    if (code === "23503") throw new InventoryDomainError("INVALID_REFERENCE", "Referenced record missing.", 400);
  }
  throw err;
}

export async function writeInventoryAudit(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    actorUserId: string;
    actionType: string;
    entityTable: string;
    entityId: string;
    oldValues?: Record<string, unknown>;
    newValues: Record<string, unknown>;
    meta: AuditMetaInput;
  }
): Promise<void> {
  await tx.insert(immutableAuditLogs).values({
    tenantId: params.tenantId,
    actorUserId: params.actorUserId,
    moduleName: "inventory",
    actionType: params.actionType,
    entityTable: params.entityTable,
    entityId: params.entityId,
    oldValues: params.oldValues ?? {},
    newValues: params.newValues,
    ipAddress: params.meta.ipAddress,
    deviceInfo: params.meta.deviceInfo,
  });
}

export async function withInventoryApiSession<T>(
  request: NextRequest,
  handler: (ctx: { session: HydratedSessionPayload; meta: AuditMetaInput }) => Promise<{ data: T; status?: number }>
): Promise<NextResponse<ApiEnvelope<T | null>>> {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";
  return withApiServerTiming<ApiEnvelope<T | null>>(`${request.method} ${request.nextUrl.pathname}`, async () => {
    try {
      const session = await getServerSession();
      if (!session) return { response: apiError("UNAUTHORIZED", "Authentication required.", 401, fallbackSlug) };
      const meta: AuditMetaInput = {
        ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? null,
        deviceInfo: request.headers.get("user-agent") ?? null,
      };
      const out = await handler({ session, meta });
      if (request.method !== "GET" && request.method !== "HEAD") {
        await invalidateTenantTags(session.activeTenantId, ["dashboard", "inventory", "sales", "logs"]);
      }
      return {
        response: apiSuccess(out.data, out.status ?? 200, session.activeTenantSlug),
        rawData: out.data,
      };
    } catch (err) {
      if (
        err instanceof AuthError ||
        err instanceof InventoryDomainError ||
        err instanceof StorageDomainError ||
        err instanceof PlanQuotaExceededError
      ) {
        return { response: apiError(err.code, err.message, err.status, fallbackSlug) };
      }
      console.error("[company/inventory/api] Unhandled error:", err);
      return { response: apiError("INTERNAL_ERROR", "Unable to process inventory request.", 500, fallbackSlug) };
    }
  });
}

export async function readJsonBody(request: NextRequest): Promise<Record<string, unknown>> {
  const parsed = await request.json().catch(() => null);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new InventoryDomainError("VALIDATION_ERROR", "Invalid JSON request body.", 400);
  }
  return parsed as Record<string, unknown>;
}
