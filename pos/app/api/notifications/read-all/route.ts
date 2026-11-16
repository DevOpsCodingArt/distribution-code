import type { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getServerSession } from "@/lib/auth/session";
import { markAllNotificationsRead } from "@/lib/notifications/queries";

export async function POST(request: NextRequest) {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";

  try {
    const session = await getServerSession();
    if (!session) {
      return apiError(
        "UNAUTHORIZED",
        "Authentication required.",
        401,
        fallbackSlug
      );
    }

    await markAllNotificationsRead(session);
    return apiSuccess({ markedAllRead: true }, 200, session.activeTenantSlug);
  } catch (error) {
    console.error("[api/notifications/read-all] Unexpected error:", error);
    return apiError(
      "INTERNAL_SERVER_ERROR",
      "Failed to mark notifications as read.",
      500,
      fallbackSlug
    );
  }
}
