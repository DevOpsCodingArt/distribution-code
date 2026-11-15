import type { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getServerSession } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const tenantSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";
  try {
    const session = await getServerSession();
    return apiSuccess(
      {
        authenticated: Boolean(session),
        session,
      },
      200,
      session?.activeTenantSlug ?? tenantSlug
    );
  } catch (error) {
    console.error("[auth/session] Unexpected error:", error);
    return apiError(
      "INTERNAL_SERVER_ERROR",
      "Failed to load session.",
      500,
      tenantSlug
    );
  }
}
