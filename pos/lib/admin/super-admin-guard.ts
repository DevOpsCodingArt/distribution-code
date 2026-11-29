import type { NextRequest, NextResponse } from "next/server";
import { apiError, apiSuccess } from "@/lib/api-response";
import { AuthError, getServerSession, type HydratedSessionPayload } from "@/lib/auth/session";
import { AdminDomainError, type AdminAuditMeta } from "./admin-types";

export async function requireSuperAdminSession(): Promise<HydratedSessionPayload> {
  const session = await getServerSession();
  if (!session) {
    throw new AuthError("UNAUTHORIZED", 401, "Authentication required.");
  }
  if (!session.isPlatformSuperAdmin || !session.permissions.includes("admin.manage_tenants")) {
    throw new AuthError(
      "FORBIDDEN",
      403,
      "Super Admin privilege (`isPlatformSuperAdmin`) is required for this endpoint."
    );
  }
  return session;
}

export function extractAdminAuditMeta(request: NextRequest): AdminAuditMeta {
  return {
    ipAddress:
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      null,
    deviceInfo: request.headers.get("user-agent")?.slice(0, 240) ?? null,
  };
}

export async function withSuperAdminApi<T>(
  request: NextRequest,
  handler: (session: HydratedSessionPayload, meta: AdminAuditMeta) => Promise<{ data: T; status?: number }>
): Promise<NextResponse> {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "platform";
  try {
    const session = await requireSuperAdminSession();
    const meta = extractAdminAuditMeta(request);
    const out = await handler(session, meta);
    return apiSuccess(out.data, out.status ?? 200, session.activeTenantSlug);
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.code, error.message, error.status, fallbackSlug);
    }
    if (error instanceof AdminDomainError) {
      return apiError(error.code, error.message, error.status, fallbackSlug);
    }
    console.error("[api/admin] Unexpected error:", error);
    return apiError("INTERNAL_SERVER_ERROR", "Unable to process Super Admin request.", 500, fallbackSlug);
  }
}
