import { randomBytes } from "node:crypto";
import { after, type NextRequest } from "next/server";
import { pgClient } from "@/db/client";
import { apiError, apiSuccess } from "@/lib/api-response";
import { signAccessToken } from "@/lib/auth/jwt";
import { verifySecretAsync } from "@/lib/auth/password";
import {
  applyAuthCookies,
  buildHydratedSessionPayload,
  hashRefreshToken,
  isHttpsRequest,
  REFRESH_LONG_TTL_SECONDS,
  REFRESH_SHORT_TTL_SECONDS,
} from "@/lib/auth/session";
import { fetchLoginContextByIdentifier } from "@/lib/auth/login-query";
import { writeStandaloneAuditSafe } from "@/lib/company/admin/standalone-audit";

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

    if (!identifier.trim() || !password) {
      return apiError(
        "VALIDATION_ERROR",
        "Identifier and password are required.",
        400,
        tenantSlug
      );
    }

    const ctx = await fetchLoginContextByIdentifier(identifier, tenantSlug);
    const reqIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? null;
    const reqAgent = request.headers.get("user-agent")?.slice(0, 120) ?? "Web Terminal";
    if (
      !ctx ||
      !ctx.user.isActive ||
      !(await verifySecretAsync(password, ctx.user.passwordHash))
    ) {
      if (ctx?.active) {
        const failTenantId = ctx.active.tenantId;
        const failUserId = ctx.user.id;
        after(async () => {
          await writeStandaloneAuditSafe({
            tenantId: failTenantId,
            actorUserId: failUserId,
            moduleName: "auth",
            actionType: "AUTH_LOGIN_FAILED",
            entityTable: "global_users",
            entityId: failUserId,
            newValues: { identifier: identifier.trim().slice(0, 80), reason: !ctx.user.isActive ? "ACCOUNT_INACTIVE" : "INVALID_PASSWORD" },
            ipAddress: reqIp,
            deviceInfo: reqAgent,
          });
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
    const deviceName =
      request.headers.get("user-agent")?.slice(0, 120) ?? "Web Terminal";
    const ipAddress =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

    const [accessToken] = await Promise.all([
      signAccessToken({
        sub: session.userId,
        activeTenantId: session.activeTenantId,
        tenantSlug: session.activeTenantSlug,
        membershipId: session.membershipId,
        branchId: session.activeBranchId,
        roleType: session.roleType,
        linkedCustomerId: session.linkedCustomerId,
        homeRoute: session.homeRoute,
        permissions: session.permissions,
      }),
      pgClient`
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
          ${deviceName},
          ${ipAddress},
          false,
          NOW() + make_interval(secs => ${refreshTtl})
        )
      `,
    ]);

    after(async () => {
      await Promise.all([
        pgClient`
          UPDATE global_users
          SET last_login_at = NOW()
          WHERE id = ${session.userId}
        `.catch(() => {}),
        writeStandaloneAuditSafe({
          tenantId: session.activeTenantId,
          actorUserId: session.userId,
          moduleName: "auth",
          actionType: "AUTH_LOGIN_SUCCESS",
          entityTable: "global_users",
          entityId: session.userId,
          newValues: { roleType: session.roleType, rememberTerminal, branchName: session.activeBranchName },
          ipAddress,
          deviceInfo: deviceName,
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
