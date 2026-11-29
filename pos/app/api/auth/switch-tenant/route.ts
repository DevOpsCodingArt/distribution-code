import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { after, type NextRequest } from "next/server";
import { db } from "@/db";
import { authRefreshTokens } from "@/db/schema/02-rbac-and-security";
import { apiError, apiSuccess } from "@/lib/api-response";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  signAccessToken,
  verifyAccessToken,
} from "@/lib/auth/jwt";
import {
  applyAuthCookies,
  evictSessionCache,
  getServerSession,
  hashRefreshToken,
  hydrateSessionForUserAndTenant,
  isHttpsRequest,
} from "@/lib/auth/session";
import { writeStandaloneAuditSafe } from "@/lib/company/admin/standalone-audit";

interface SwitchTenantBody {
  tenantId?: unknown;
}

export async function POST(request: NextRequest) {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";

  try {
    const currentSession = await getServerSession();
    if (!currentSession) {
      return apiError(
        "UNAUTHORIZED",
        "Authentication required.",
        401,
        fallbackSlug
      );
    }

    const body = (await request.json()) as SwitchTenantBody;
    const tenantId = typeof body.tenantId === "string" ? body.tenantId : "";
    if (!tenantId) {
      return apiError(
        "VALIDATION_ERROR",
        "Target tenantId is required.",
        400,
        currentSession.activeTenantSlug
      );
    }

    const allowed = currentSession.availableTenants.some(
      (t) => t.tenantId === tenantId
    );
    if (!allowed) {
      return apiError(
        "FORBIDDEN",
        "You do not have an active membership in the requested store.",
        403,
        currentSession.activeTenantSlug
      );
    }

    const cookieStore = await cookies();
    const rawRefresh = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
    const rawAccess = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
    let activeSid: string | null = null;

    if (rawRefresh) {
      const [updatedToken] = await db
        .update(authRefreshTokens)
        .set({ activeTenantId: tenantId })
        .where(
          and(
            eq(authRefreshTokens.tokenHash, hashRefreshToken(rawRefresh)),
            eq(authRefreshTokens.globalUserId, currentSession.userId),
            eq(authRefreshTokens.isRevoked, false),
            gt(authRefreshTokens.expiresAt, new Date())
          )
        )
        .returning({ id: authRefreshTokens.id });

      if (!updatedToken) {
        return apiError(
          "UNAUTHORIZED",
          "Active session has expired or been revoked.",
          401,
          currentSession.activeTenantSlug
        );
      }
      activeSid = updatedToken.id;
    } else if (rawAccess) {
      const accessClaims = await verifyAccessToken(rawAccess);
      activeSid = accessClaims?.sid ?? null;
    }

    evictSessionCache(currentSession.userId);
    const nextSession = await hydrateSessionForUserAndTenant(
      currentSession.userId,
      tenantId,
      undefined,
      activeSid
    );
    if (!nextSession) {
      return apiError(
        "FORBIDDEN",
        "Requested store membership or session is inactive.",
        403,
        currentSession.activeTenantSlug
      );
    }

    const accessToken = await signAccessToken({
      sub: nextSession.userId,
      sid: activeSid,
      activeTenantId: nextSession.activeTenantId,
      tenantSlug: nextSession.activeTenantSlug,
      membershipId: nextSession.membershipId,
      branchId: nextSession.activeBranchId,
      roleType: nextSession.roleType,
      linkedCustomerId: nextSession.linkedCustomerId,
      homeRoute: nextSession.homeRoute,
      permissions: nextSession.permissions,
    });

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? null;
    const ua = request.headers.get("user-agent") ?? null;
    after(async () => {
      await writeStandaloneAuditSafe({
        tenantId: nextSession.activeTenantId,
        actorUserId: nextSession.userId,
        moduleName: "auth",
        actionType: "AUTH_SWITCH_TENANT",
        entityTable: "tenant_memberships",
        entityId: nextSession.membershipId,
        oldValues: { tenantId: currentSession.activeTenantId, tenantSlug: currentSession.activeTenantSlug },
        newValues: { tenantId: nextSession.activeTenantId, tenantSlug: nextSession.activeTenantSlug, roleType: nextSession.roleType },
        ipAddress: ip,
        deviceInfo: ua,
      });
    });

    const response = apiSuccess(
      { session: nextSession, homeRoute: nextSession.homeRoute },
      200,
      nextSession.activeTenantSlug
    );
    applyAuthCookies(response, {
      accessToken,
      secure: isHttpsRequest(request),
    });
    return response;
  } catch (error) {
    console.error("[auth/switch-tenant] Unexpected error:", error);
    return apiError(
      "INTERNAL_SERVER_ERROR",
      "Unable to switch workspace.",
      500,
      fallbackSlug
    );
  }
}
