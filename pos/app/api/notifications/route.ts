import type { NextRequest } from "next/server";
import { apiError, apiSuccess, type ApiEnvelope } from "@/lib/api-response";
import { getServerSession } from "@/lib/auth/session";
import {
  getNotificationsForSession,
  getShellBootstrapAlerts,
  listNotificationsInboxPage,
} from "@/lib/notifications/queries";
import { withApiServerTiming } from "@/lib/perf/request-profiler";
import type {
  NotificationCategoryFilter,
  NotificationReadFilter,
} from "@/lib/notifications/types";

const ALLOWED_STATUS = new Set<NotificationReadFilter>(["all", "unread", "read"]);
const ALLOWED_CATEGORY = new Set<NotificationCategoryFilter>([
  "ALL",
  "CHAT",
  "ORDERS",
  "CLAIMS",
  "FINANCE",
  "INVENTORY",
  "SYSTEM",
]);

export async function GET(request: NextRequest) {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";

  return withApiServerTiming<ApiEnvelope<unknown>>("GET /api/notifications", async () => {
    try {
      const session = await getServerSession();
      if (!session) {
        return {
          response: apiError("UNAUTHORIZED", "Authentication required.", 401, fallbackSlug),
        };
      }

      const params = request.nextUrl.searchParams;
      const isInboxMode =
        params.get("view") === "inbox" ||
        params.has("offset") ||
        params.has("status") ||
        params.has("category") ||
        params.has("search");

      const limitParam = Number(params.get("limit") ?? (isInboxMode ? "25" : "20"));
      const limit = Number.isFinite(limitParam) ? limitParam : 20;
      const includeAnnouncements = params.get("includeAnnouncements") === "1";

      if (isInboxMode) {
        const offsetParam = Number(params.get("offset") ?? "0");
        const rawStatus = params.get("status") ?? "all";
        const rawCategory = params.get("category") ?? "ALL";
        const status: NotificationReadFilter = ALLOWED_STATUS.has(rawStatus as NotificationReadFilter)
          ? (rawStatus as NotificationReadFilter)
          : "all";
        const category: NotificationCategoryFilter = ALLOWED_CATEGORY.has(rawCategory as NotificationCategoryFilter)
          ? (rawCategory as NotificationCategoryFilter)
          : "ALL";

        const inbox = await listNotificationsInboxPage(session, {
          limit,
          offset: Number.isFinite(offsetParam) ? offsetParam : 0,
          status,
          category,
          search: params.get("search") ?? undefined,
        });

        return { response: apiSuccess(inbox, 200, session.activeTenantSlug), rawData: inbox };
      }

      if (includeAnnouncements) {
        const both = await getShellBootstrapAlerts(session, limit);
        const data = { ...both.initialNotifications, announcements: both.initialAnnouncements };
        return { response: apiSuccess(data, 200, session.activeTenantSlug), rawData: data };
      }
      const summary = await getNotificationsForSession(session, limit);
      return { response: apiSuccess(summary, 200, session.activeTenantSlug), rawData: summary };
    } catch (error) {
      console.error("[api/notifications] Unexpected error:", error);
      return {
        response: apiError("INTERNAL_SERVER_ERROR", "Failed to load notifications.", 500, fallbackSlug),
      };
    }
  });
}
