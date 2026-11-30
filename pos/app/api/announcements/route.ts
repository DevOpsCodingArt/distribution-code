import { after, type NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api-response";
import { AuthError, getServerSession, requirePermission } from "@/lib/auth/session";
import { invalidateAllTenantCaches, invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { writeStandaloneAuditSafe } from "@/lib/company/admin/standalone-audit";
import {
  createAnnouncementRecord,
  getActiveAnnouncementsForSession,
  listAnnouncementRecipientCandidates,
  listTenantAnnouncements,
  validateTenantTargetUserIds,
} from "@/lib/notifications/queries";
import type {
  AnnouncementAudience,
  NotificationSeverity,
} from "@/lib/notifications/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_SEVERITIES = new Set<NotificationSeverity>([
  "INFO",
  "SUCCESS",
  "WARNING",
  "URGENT",
  "CRITICAL",
]);

const ALLOWED_AUDIENCES = new Set<AnnouncementAudience>([
  "ALL_USERS",
  "COMPANY_STAFF_ONLY",
  "CUSTOMERS_ONLY",
  "SELECTED_USERS",
]);

function sanitizeInternalActionUrl(raw: unknown): { ok: true; value: string | null } | { ok: false; message: string } {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false, message: "Action link must be a string path." };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.length > 255 || !trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return { ok: false, message: "Action link must be a valid internal route starting with '/'." };
  }
  return { ok: true, value: trimmed };
}

export async function GET(request: NextRequest) {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";

  try {
    const session = await getServerSession();
    if (!session) {
      return apiError("UNAUTHORIZED", "Authentication required.", 401, fallbackSlug);
    }

    const manage =
      request.nextUrl.searchParams.get("manage") === "1" &&
      session.permissions.includes("notifications.manage_announcements");

    const [active, managed, recipients] = await Promise.all([
      getActiveAnnouncementsForSession(session),
      manage ? listTenantAnnouncements(session) : Promise.resolve(undefined),
      manage ? listAnnouncementRecipientCandidates(session) : Promise.resolve(undefined),
    ]);

    return apiSuccess(
      managed !== undefined ? { active, managed, recipients: recipients ?? [] } : { active },
      200,
      session.activeTenantSlug
    );
  } catch (error) {
    console.error("[api/announcements GET] Unexpected error:", error);
    return apiError("INTERNAL_SERVER_ERROR", "Failed to load announcements.", 500, fallbackSlug);
  }
}

export async function POST(request: NextRequest) {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";

  try {
    const session = await requirePermission("notifications.manage_announcements");

    const body = (await request.json()) as {
      title?: unknown;
      message?: unknown;
      severity?: unknown;
      audience?: unknown;
      targetUserIds?: unknown;
      actionUrl?: unknown;
      isDismissible?: unknown;
      durationMinutes?: unknown;
      startsAt?: unknown;
      endsAt?: unknown;
      isGlobalPlatform?: unknown;
    };

    const title = typeof body.title === "string" ? body.title.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const severity =
      typeof body.severity === "string" && ALLOWED_SEVERITIES.has(body.severity as NotificationSeverity)
        ? (body.severity as NotificationSeverity)
        : "WARNING";
    const audience =
      typeof body.audience === "string" && ALLOWED_AUDIENCES.has(body.audience as AnnouncementAudience)
        ? (body.audience as AnnouncementAudience)
        : "ALL_USERS";

    if (!title || title.length > 100 || !message) {
      return apiError("VALIDATION_ERROR", "Title (max 100 chars) and message are required.", 400, session.activeTenantSlug);
    }

    const urlCheck = sanitizeInternalActionUrl(body.actionUrl);
    if (!urlCheck.ok) {
      return apiError("VALIDATION_ERROR", urlCheck.message, 400, session.activeTenantSlug);
    }

    let validTargetIds: string[] | null = null;
    if (audience === "SELECTED_USERS") {
      const rawIds = Array.isArray(body.targetUserIds)
        ? body.targetUserIds.filter((x): x is string => typeof x === "string" && UUID_RE.test(x.trim())).map((x) => x.trim())
        : [];
      const uniqueRequested = [...new Set(rawIds)];
      if (uniqueRequested.length === 0) {
        return apiError("VALIDATION_ERROR", "Select at least one person for a targeted notice.", 400, session.activeTenantSlug);
      }
      const verified = await validateTenantTargetUserIds(session.activeTenantId, uniqueRequested);
      if (verified.length !== uniqueRequested.length) {
        return apiError("VALIDATION_ERROR", "One or more selected recipients do not belong to your organization.", 400, session.activeTenantSlug);
      }
      validTargetIds = verified;
    }

    let startsIso: string | null = null;
    if (typeof body.startsAt === "string" && body.startsAt.trim()) {
      const d = new Date(body.startsAt);
      if (Number.isNaN(d.getTime())) {
        return apiError("VALIDATION_ERROR", "Invalid startsAt timestamp.", 400, session.activeTenantSlug);
      }
      startsIso = d.toISOString();
    }

    let endsIso: string | null = null;
    if (typeof body.endsAt === "string" && body.endsAt.trim()) {
      const d = new Date(body.endsAt);
      if (Number.isNaN(d.getTime())) {
        return apiError("VALIDATION_ERROR", "Invalid endsAt timestamp.", 400, session.activeTenantSlug);
      }
      endsIso = d.toISOString();
    } else if (typeof body.durationMinutes === "number" && Number.isFinite(body.durationMinutes) && body.durationMinutes > 0) {
      const clampedMins = Math.min(Math.max(Math.round(body.durationMinutes), 5), 60 * 24 * 90);
      const baseMs = startsIso ? new Date(startsIso).getTime() : Date.now();
      endsIso = new Date(baseMs + clampedMins * 60_000).toISOString();
    }

    if (startsIso && endsIso && new Date(endsIso).getTime() <= new Date(startsIso).getTime()) {
      return apiError("VALIDATION_ERROR", "End time must be after start time.", 400, session.activeTenantSlug);
    }

    const isDismissible =
      severity === "URGENT" || severity === "CRITICAL" ? false : Boolean(body.isDismissible);

    const created = await createAnnouncementRecord(session, {
      title,
      message,
      severity,
      audience,
      targetUserIds: validTargetIds,
      actionUrl: urlCheck.value,
      isDismissible,
      startsAt: startsIso,
      endsAt: endsIso,
      isGlobalPlatform: Boolean(body.isGlobalPlatform),
    });

    if (created.tenantId === null) {
      await invalidateAllTenantCaches();
    } else {
      await invalidateTenantTags(session.activeTenantId, ["announcements", "notifications", "settings", "logs"]);
    }

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? null;
    const ua = request.headers.get("user-agent") ?? null;
    after(async () => {
      await writeStandaloneAuditSafe({
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        moduleName: "notifications",
        actionType: "PUBLISH_ANNOUNCEMENT",
        entityTable: "system_announcements",
        entityId: created.id,
        newValues: {
          title,
          severity,
          audience,
          targetCount: validTargetIds?.length ?? 0,
          actionUrl: urlCheck.value,
          startsAt: startsIso,
          endsAt: endsIso,
          isDismissible,
        },
        ipAddress: ip,
        deviceInfo: ua,
      });
    });

    return apiSuccess(created, 201, session.activeTenantSlug);
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.code, error.message, error.status, fallbackSlug);
    }
    console.error("[api/announcements POST] Unexpected error:", error);
    return apiError("INTERNAL_SERVER_ERROR", "Failed to publish announcement.", 500, fallbackSlug);
  }
}
