import { randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import type { DatabaseTransaction } from "@/db";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { apiError, apiSuccess, type ApiEnvelope } from "@/lib/api-response";
import { AuthError, getServerSession, type HydratedSessionPayload } from "@/lib/auth/session";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { withApiServerTiming } from "@/lib/perf/request-profiler";
import { assertObjectKeyAccess, parseAndValidateObjectKey } from "@/lib/storage/media-presets";
import { StorageDomainError } from "@/lib/storage/types";
import { type AuditMetaInput, FinanceDomainError } from "./finance-types";

export function makeFinanceCode(prefix: string): string {
  return `${prefix}-${randomBytes(5).toString("hex").toUpperCase()}`;
}

export function assertKhataAccess(session: HydratedSessionPayload): void {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Portal accounts cannot access company ledgers.");
  }
  const ok =
    session.roleType === "OWNER_CEO" ||
    session.isPlatformSuperAdmin ||
    session.permissions.includes("khata.manage_ledgers") ||
    session.permissions.includes("finance.roznamcha") ||
    session.permissions.includes("dispatch.manage_epod");
  if (!ok) throw new AuthError("FORBIDDEN", 403, "Missing party ledger permission.");
}

export function assertFinanceView(session: HydratedSessionPayload): void {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Portal accounts cannot access company finance.");
  }
  const ok =
    session.roleType === "OWNER_CEO" ||
    session.isPlatformSuperAdmin ||
    session.permissions.includes("finance.roznamcha") ||
    session.permissions.includes("finance.manual_journal") ||
    session.permissions.includes("dashboard.view_kpi");
  if (!ok) throw new AuthError("FORBIDDEN", 403, "Missing finance permission.");
}

export function assertFinanceWrite(session: HydratedSessionPayload): void {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Portal accounts cannot post financial entries.");
  }
  const ok =
    session.roleType === "OWNER_CEO" ||
    session.isPlatformSuperAdmin ||
    session.permissions.includes("finance.roznamcha");
  if (!ok) throw new AuthError("FORBIDDEN", 403, "Requires finance.roznamcha permission.");
}

export function sanitizeChequePhotoKey(session: HydratedSessionPayload, rawKey: string | null): string | null {
  if (!rawKey) return null;
  const parsed = parseAndValidateObjectKey(rawKey);
  if (parsed.categorySegment !== "cheques") {
    throw new FinanceDomainError("VALIDATION_ERROR", "Cheque image must belong to cheques media bucket.", 400);
  }
  assertObjectKeyAccess(session, parsed, "CONFIRM");
  return parsed.rawKey;
}

export async function writeFinanceAudit(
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
    moduleName: "finance",
    actionType: params.actionType,
    entityTable: params.entityTable,
    entityId: params.entityId,
    oldValues: params.oldValues ?? {},
    newValues: params.newValues,
    ipAddress: params.meta.ipAddress,
    deviceInfo: params.meta.deviceInfo,
  });
}

export async function withFinanceApiSession<T>(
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
        await invalidateTenantTags(session.activeTenantId, [
          "dashboard",
          "finance",
          "khata",
          "sales",
          "directory",
          "logs",
        ]);
      }
      return {
        response: apiSuccess(out.data, out.status ?? 200, session.activeTenantSlug),
        rawData: out.data,
      };
    } catch (err) {
      if (err instanceof AuthError || err instanceof FinanceDomainError || err instanceof StorageDomainError) {
        return { response: apiError(err.code, err.message, err.status, fallbackSlug) };
      }
      console.error("[company/finance/api] Unhandled error:", err);
      return { response: apiError("INTERNAL_ERROR", "Unable to process financial request.", 500, fallbackSlug) };
    }
  });
}

export async function readFinanceJsonBody(request: NextRequest): Promise<Record<string, unknown>> {
  const parsed = await request.json().catch(() => null);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Invalid JSON request body.", 400);
  }
  return parsed as Record<string, unknown>;
}
