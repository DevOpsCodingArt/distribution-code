import { randomBytes } from "node:crypto";
import { after, type NextRequest } from "next/server";
import { pgClient } from "@/db/client";
import { apiError, apiSuccess } from "@/lib/api-response";
import { signAccessToken } from "@/lib/auth/jwt";
import { fetchLoginContextByIdentifier } from "@/lib/auth/login-query";
import { verifySecretAsync } from "@/lib/auth/password";
import {
  clearAuthFailures,
  isRateLimited,
  recordAuthFailure,
} from "@/lib/auth/rate-limit";
import {
  applyAuthCookies,
  buildHydratedSessionPayload,
  hashRefreshToken,
  isHttpsRequest,
  REFRESH_LONG_TTL_SECONDS,
  REFRESH_SHORT_TTL_SECONDS,
} from "@/lib/auth/session";
import { writeStandaloneAuditSafe } from "@/lib/company/admin/standalone-audit";
import { emitSecurityAlertNotification } from "@/lib/notifications/emit-admin-security";

const LOGIN_WINDOW_MS = 15 * 60_000;
const MAX_IP_FAILURES = 15;
const MAX_ID_FAILURES = 8;

interface LoginRequestBody {
  identifier?: unknown;
  password?: unknown;
  rememberTerminal?: unknown;
}

export async function POST(request: NextRequest) {
  const tenantSlug =
    request.headers.get("x-tenant-slug") ??
    process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ??
    "al-meezan";

  try {
    const body = (await request.json()) as LoginRequestBody;
    const identifier = typeof body.identifier === "string" ? body.identifier : "";
    const password = typeof body.password === "string" ? body.password : "";
    const rememberTerminal = Boolean(body.rememberTerminal);
    const trimmedId = identifier.trim();

    if (!trimmedId || !password) {
      return apiError(
        "VALIDATION_ERROR",
        "Identifier and password are required.",
        400,
        tenantSlug
      );
    }

    const reqIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";
    const reqAgent =
      request.headers.get("user-agent")?.slice(0, 120) ?? "Web Terminal";
    const ipKey = `login:ip:${reqIp}`;
    const idKey = `login:id:${trimmedId.toLowerCase()}`;

    const ipLimit = isRateLimited(ipKey, MAX_IP_FAILURES);
    const idLimit = isRateLimited(idKey, MAX_ID_FAILURES);
    if (ipLimit.limited || idLimit.limited) {
      const waitSec = Math.max(ipLimit.retryAfterSeconds, idLimit.retryAfterSeconds);
      return apiError(
        "TOO_MANY_ATTEMPTS",
        `Too many failed sign-in attempts. Try again in ${waitSec}s.`,
        429,
        tenantSlug
      );
    }

    const ctx = await fetchLoginContextByIdentifier(trimmedId, tenantSlug);
    if (
      !ctx ||
      !ctx.user.isActive ||
      !(await verifySecretAsync(password, ctx.user.passwordHash))
    ) {
      recordAuthFailure(ipKey, LOGIN_WINDOW_MS);
      const idFails = recordAuthFailure(idKey, LOGIN_WINDOW_MS);
      if (ctx?.active) {
        const failTenantId = ctx.active.tenantId;
        const failUserId = ctx.user.id;
        const failReason = !ctx.user.isActive ? "ACCOUNT_INACTIVE" : "INVALID_PASSWORD";
        after(async () => {
          await writeStandaloneAuditSafe({
            tenantId: failTenantId,
            actorUserId: failUserId,
            moduleName: "auth",
            actionType: "AUTH_LOGIN_FAILED",
            entityTable: "global_users",
            entityId: failUserId,
            newValues: {
              identifier: trimmedId.slice(0, 80),
              reason: failReason,
            },
            ipAddress: reqIp === "unknown" ? null : reqIp,
            deviceInfo: reqAgent,
          });
          if (idFails >= 3) {
            await emitSecurityAlertNotification({
              kind: "AUTH_BRUTE_FORCE",
              tenantId: failTenantId,
              targetUserId: failUserId,
              identifier: trimmedId.slice(0, 80),
              reason: failReason,
              ipAddress: reqIp === "unknown" ? null : reqIp,
            });
          }
        });
      }
      return apiError(
        "INVALID_CREDENTIALS",
        "Invalid credentials or inactive account.",
        401,
        tenantSlug
      );
    }

    if (!ctx.active) {
      return apiError(
        "NO_ACTIVE_MEMBERSHIP",
        "Account has no active store membership.",
        403,
        tenantSlug
      );
    }

    clearAuthFailures(ipKey);
    clearAuthFailures(idKey);

    const session = buildHydratedSessionPayload({
      user: ctx.user,
      memberships: ctx.memberships,
      active: ctx.active,
      brandConfig: ctx.brandConfig,
      branchName: ctx.branchName,
      permissions: ctx.permissions,
    });

    const rawRefreshToken = randomBytes(32).toString("hex");
    const refreshTtl = rememberTerminal
      ? REFRESH_LONG_TTL_SECONDS
      : REFRESH_SHORT_TTL_SECONDS;
    const ipAddress = reqIp === "unknown" ? null : reqIp;

    const [insertedToken] = await pgClient<Array<{ id: string }>>`
      INSERT INTO auth_refresh_tokens (
        global_user_id,
        active_tenant_id,
        token_hash,
        device_name,
        ip_address,
        is_revoked,
        expires_at
      ) VALUES (
        ${session.userId},
        ${session.activeTenantId},
        ${hashRefreshToken(rawRefreshToken)},
        ${reqAgent},
        ${ipAddress},
        false,
        NOW() + make_interval(secs => ${refreshTtl})
      )
      RETURNING id
    `;

    const accessToken = await signAccessToken({
      sub: session.userId,
      sid: insertedToken?.id ?? null,
      activeTenantId: session.activeTenantId,
      tenantSlug: session.activeTenantSlug,
      membershipId: session.membershipId,
      branchId: session.activeBranchId,
      roleType: session.roleType,
      linkedCustomerId: session.linkedCustomerId,
      homeRoute: session.homeRoute,
      permissions: session.permissions,
    });

    after(async () => {
      await Promise.all([
        pgClient`
          UPDATE global_users
          SET last_login_at = NOW()
          WHERE id = ${session.userId}
        `.catch(() => {}),
        pgClient`
          DELETE FROM auth_refresh_tokens
          WHERE global_user_id = ${session.userId}
            AND (expires_at <= NOW() OR (is_revoked = true AND created_at < NOW() - INTERVAL '7 days'))
        `.catch(() => {}),
        writeStandaloneAuditSafe({
          tenantId: session.activeTenantId,
          actorUserId: session.userId,
          moduleName: "auth",
          actionType: "AUTH_LOGIN_SUCCESS",
          entityTable: "global_users",
          entityId: session.userId,
          newValues: {
            roleType: session.roleType,
            rememberTerminal,
            branchName: session.activeBranchName,
          },
          ipAddress,
          deviceInfo: reqAgent,
        }),
      ]);
    });

    const response = apiSuccess(
      { session, homeRoute: session.homeRoute },
      200,
      session.activeTenantSlug
    );
    applyAuthCookies(response, {
      accessToken,
      rawRefreshToken,
      rememberTerminal,
      secure: isHttpsRequest(request),
    });
    return response;
  } catch (error) {
    console.error("[auth/login] Unexpected error:", error);
    return apiError(
      "INTERNAL_SERVER_ERROR",
      "Unable to sign in right now. Please try again.",
      500,
      tenantSlug
    );
  }
}
