import type { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getServerSession } from "@/lib/auth/session";
import { markSingleNotificationRead } from "@/lib/notifications/queries";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid notification ID.",
        400,
        session.activeTenantSlug
      );
    }

    const updated = await markSingleNotificationRead(session, id);
    if (!updated) {
      return apiError(
        "NOT_FOUND",
        "Notification not found.",
        404,
        session.activeTenantSlug
      );
    }

    return apiSuccess({ id, isRead: true }, 200, session.activeTenantSlug);
  } catch (error) {
    console.error("[api/notifications/read] Unexpected error:", error);
    return apiError(
      "INTERNAL_SERVER_ERROR",
      "Failed to update notification.",
      500,
      fallbackSlug
    );
  }
}
