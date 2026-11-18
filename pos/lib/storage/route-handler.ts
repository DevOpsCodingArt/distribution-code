import type { NextRequest, NextResponse } from "next/server";
import { apiError, apiSuccess, type ApiEnvelope } from "@/lib/api-response";
import { AuthError, getServerSession, type HydratedSessionPayload } from "@/lib/auth/session";
import { StorageDomainError } from "./types";

export async function withStorageApiSession<T>(
  request: NextRequest,
  handler: (params: {
    session: HydratedSessionPayload;
    meta: { ipAddress: string | null; deviceInfo: string | null };
  }) => Promise<{ data: T; status?: number }>
): Promise<NextResponse<ApiEnvelope<T | null>>> {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";

  try {
    const session = await getServerSession();
    if (!session) {
      return apiError("UNAUTHORIZED", "Authentication required.", 401, fallbackSlug);
    }

    const meta = {
      ipAddress:
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
        request.headers.get("x-real-ip") ??
        null,
      deviceInfo: request.headers.get("user-agent") ?? null,
    };

    const result = await handler({ session, meta });
    return apiSuccess(result.data, result.status ?? 200, session.activeTenantSlug);
  } catch (err) {
    if (err instanceof AuthError) {
      return apiError(err.code, err.message, err.status, fallbackSlug);
    }
    if (err instanceof StorageDomainError) {
      return apiError(err.code, err.message, err.status, fallbackSlug);
    }
    console.error("[storage/api] Unhandled error:", err);
    return apiError("INTERNAL_ERROR", "Unable to process media request.", 500, fallbackSlug);
  }
}

export async function readStorageJsonBody(
  request: NextRequest
): Promise<Record<string, unknown>> {
  const parsed = await request.json().catch(() => null);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new StorageDomainError("VALIDATION_ERROR", "Invalid JSON request body.", 400);
  }
  return parsed as Record<string, unknown>;
}
