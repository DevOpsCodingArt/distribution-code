import type { NextRequest, NextResponse } from "next/server";
import { apiError, apiSuccess, type ApiEnvelope } from "@/lib/api-response";
import { AuthError, getServerSession, type HydratedSessionPayload } from "@/lib/auth/session";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { withApiServerTiming } from "@/lib/perf/request-profiler";
import { DirectoryDomainError, type AuditMetaInput } from "./types";

export async function withDirectoryApiSession<T>(
  request: NextRequest,
  handler: (params: {
    session: HydratedSessionPayload;
    meta: AuditMetaInput;
  }) => Promise<{ data: T; status?: number }>
): Promise<NextResponse<ApiEnvelope<T | null>>> {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";

  return withApiServerTiming<ApiEnvelope<T | null>>(`${request.method} ${request.nextUrl.pathname}`, async () => {
    try {
      const session = await getServerSession();
      if (!session) {
        return { response: apiError("UNAUTHORIZED", "Authentication required.", 401, fallbackSlug) };
      }

      const meta: AuditMetaInput = {
        ipAddress:
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
          request.headers.get("x-real-ip") ??
          null,
        deviceInfo: request.headers.get("user-agent") ?? null,
      };

      const result = await handler({ session, meta });
      if (request.method !== "GET" && request.method !== "HEAD") {
        await invalidateTenantTags(session.activeTenantId, [
          "dashboard",
          "directory",
          "sales",
          "khata",
          "staff",
          "logs",
        ]);
      }
      return {
        response: apiSuccess(result.data, result.status ?? 200, session.activeTenantSlug),
        rawData: result.data,
      };
    } catch (err) {
      if (err instanceof AuthError) {
        return { response: apiError(err.code, err.message, err.status, fallbackSlug) };
      }
      if (err instanceof DirectoryDomainError) {
        return { response: apiError(err.code, err.message, err.status, fallbackSlug) };
      }
      console.error("[company/directory/api] Unhandled error:", err);
      return { response: apiError("INTERNAL_ERROR", "Unable to process directory request.", 500, fallbackSlug) };
    }
  });
}

export async function readJsonObjectBody(request: NextRequest): Promise<Record<string, unknown>> {
  const parsed = await request.json().catch(() => null);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Invalid JSON request body.", 400);
  }
  return parsed as Record<string, unknown>;
}
