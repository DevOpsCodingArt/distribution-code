import type { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api-response";
import { AuthError, requirePermission } from "@/lib/auth/session";
import { toggleAnnouncementActiveState } from "@/lib/notifications/queries";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";

  try {
    const session = await requirePermission(
      "notifications.manage_announcements"
    );

    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid announcement ID.",
        400,
        session.activeTenantSlug
      );
    }

    const body = (await request.json()) as { isActive?: unknown };
    if (typeof body.isActive !== "boolean") {
      return apiError(
        "VALIDATION_ERROR",
        "Boolean isActive field is required.",
        400,
        session.activeTenantSlug
      );
    }

    const updated = await toggleAnnouncementActiveState(
      session,
      id,
      body.isActive
    );
    if (!updated) {
      return apiError(
        "NOT_FOUND",
        "Announcement not found.",
        404,
        session.activeTenantSlug
      );
    }

    return apiSuccess(
      { id, isActive: body.isActive },
      200,
      session.activeTenantSlug
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.code, error.message, error.status, fallbackSlug);
    }
    console.error("[api/announcements PATCH] Unexpected error:", error);
    return apiError(
      "INTERNAL_SERVER_ERROR",
      "Failed to update announcement.",
      500,
      fallbackSlug
    );
  }
}
