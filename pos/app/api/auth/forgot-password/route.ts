import { after, type NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api-response";
import { fetchLoginContextByIdentifier } from "@/lib/auth/login-query";
import { isRateLimited, recordAuthFailure } from "@/lib/auth/rate-limit";
import { writeStandaloneAuditSafe } from "@/lib/company/admin/standalone-audit";
import { dispatchNotificationSafe } from "@/lib/notifications/dispatch";

const WINDOW_MS = 15 * 60_000;
const MAX_IP_REQUESTS = 10;
const MAX_ID_REQUESTS = 5;

export async function POST(request: NextRequest) {
  const tenantSlug =
    request.headers.get("x-tenant-slug") ??
    process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ??
    "al-meezan";

  try {
    const body = (await request.json().catch(() => null)) as { identifier?: unknown } | null;
    const rawIdentifier = typeof body?.identifier === "string" ? body.identifier.trim() : "";

    if (rawIdentifier.length < 2 || rawIdentifier.length > 160) {
      return apiError("VALIDATION_ERROR", "Enter your Email, Phone, or Staff ID.", 400, tenantSlug);
    }

    const reqIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";
    const ipKey = `forgot:ip:${reqIp}`;
    const idKey = `forgot:id:${rawIdentifier.toLowerCase()}`;

    const ipLim = isRateLimited(ipKey, MAX_IP_REQUESTS);
    if (ipLim.limited) {
      return apiError(
        "RATE_LIMITED",
        `Too many password reset requests. Try again in ${ipLim.retryAfterSeconds}s.`,
        429,
        tenantSlug
      );
    }
    const idLim = isRateLimited(idKey, MAX_ID_REQUESTS);
    if (idLim.limited) {
      return apiError(
        "RATE_LIMITED",
        `Too many reset requests for this account. Try again in ${idLim.retryAfterSeconds}s.`,
        429,
        tenantSlug
      );
    }

    recordAuthFailure(ipKey, WINDOW_MS);
    recordAuthFailure(idKey, WINDOW_MS);

    const ctx = await fetchLoginContextByIdentifier(rawIdentifier, tenantSlug);
    const activeTenantId = ctx?.active?.tenantId ?? null;
    const userId = ctx?.user.id ?? null;

    if (activeTenantId && userId && ctx?.active) {
      const roleType = ctx.active.roleType;
      const fullName = ctx.user.fullName;
      const reqAgent = request.headers.get("user-agent")?.slice(0, 120) ?? "Web Login";

      after(async () => {
        await Promise.all([
          writeStandaloneAuditSafe({
            tenantId: activeTenantId,
            actorUserId: userId,
            moduleName: "auth",
            actionType: "PASSWORD_RESET_REQUESTED",
            entityTable: "global_users",
            entityId: userId,
            newValues: { identifier: rawIdentifier, roleType },
            ipAddress: reqIp,
            deviceInfo: reqAgent,
          }),
          dispatchNotificationSafe({
            tenantId: activeTenantId,
            eventType: "SYSTEM_BROADCAST",
            severity: "WARNING",
            title: `Password Reset Request: ${fullName}`,
            message: `${fullName} (${roleType.replaceAll("_", " ")}) requested a password reset from sign-in. Update their password via Team & Staff.`,
            targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER"],
            excludeUserIds: [userId],
            entityType: "GLOBAL_USER",
            entityId: userId,
            actionUrl: "/company/staff",
          }),
        ]);
      });
    }

    return apiSuccess(
      {
        submitted: true,
        message:
          "If a matching active account exists, your workspace administrator has been notified to reset your password.",
      },
      200,
      tenantSlug
    );
  } catch (err) {
    console.error("[forgot-password] Request error:", err);
    return apiError("INTERNAL_ERROR", "Unable to process password reset request right now.", 500, tenantSlug);
  }
}
