import { randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { authRefreshTokens } from "@/db/schema/02-rbac-and-security";
import { apiError, apiSuccess, type ApiEnvelope } from "@/lib/api-response";
import { REFRESH_TOKEN_COOKIE, signAccessToken } from "@/lib/auth/jwt";
import {
  applyAuthCookies,
  clearAuthCookies,
  hashRefreshToken,
  hydrateSessionForUserAndTenant,
  isHttpsRequest,
  REFRESH_SHORT_TTL_SECONDS,
} from "@/lib/auth/session";
import { isSessionIdRevoked } from "@/lib/auth/session-cache";

function getSafeNextPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/";
  }
  if (rawNext.startsWith("/api/auth/refresh")) {
    return "/";
  }
  return rawNext;
}

async function lookupActiveRefreshToken(rawRefresh: string) {
  const [tokenRow] = await db
    .select({
      id: authRefreshTokens.id,
      globalUserId: authRefreshTokens.globalUserId,
      activeTenantId: authRefreshTokens.activeTenantId,
      expiresAt: authRefreshTokens.expiresAt,
    })
    .from(authRefreshTokens)
    .where(
      and(
        eq(authRefreshTokens.tokenHash, hashRefreshToken(rawRefresh)),
        eq(authRefreshTokens.isRevoked, false),
        gt(authRefreshTokens.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!tokenRow || isSessionIdRevoked(tokenRow.id)) {
    return null;
  }
  return tokenRow;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const safeNext = getSafeNextPath(request.nextUrl.searchParams.get("next"));
  const cookieStore = await cookies();
  const rawRefresh = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
  const isHttps = isHttpsRequest(request);

  if (!rawRefresh) {
    const res = NextResponse.redirect(new URL("/", request.url));
    clearAuthCookies(res, isHttps);
    return res;
  }

  try {
    const tokenRow = await lookupActiveRefreshToken(rawRefresh);
    if (!tokenRow) {
      const res = NextResponse.redirect(new URL("/", request.url));
      clearAuthCookies(res, isHttps);
      return res;
    }

    const session = await hydrateSessionForUserAndTenant(
      tokenRow.globalUserId,
      tokenRow.activeTenantId,
      undefined,
      tokenRow.id
    );
    if (!session) {
      const res = NextResponse.redirect(new URL("/", request.url));
      clearAuthCookies(res, isHttps);
      return res;
    }

    const accessToken = await signAccessToken({
      sub: session.userId,
      sid: tokenRow.id,
      activeTenantId: session.activeTenantId,
      tenantSlug: session.activeTenantSlug,
      membershipId: session.membershipId,
      branchId: session.activeBranchId,
      roleType: session.roleType,
      linkedCustomerId: session.linkedCustomerId,
      homeRoute: session.homeRoute,
      permissions: session.permissions,
    });

    const destination = safeNext === "/" ? session.homeRoute : safeNext;
    const response = NextResponse.redirect(new URL(destination, request.url));
    applyAuthCookies(response, { accessToken, secure: isHttps });
    return response;
  } catch (error) {
    console.error("[auth/refresh] Unexpected error:", error);
    const res = NextResponse.redirect(new URL("/", request.url));
    clearAuthCookies(res, isHttps);
    return res;
  }
}

export async function POST(
  request: NextRequest
): Promise<NextResponse<ApiEnvelope<{ refreshed: boolean } | null>>> {
  const cookieStore = await cookies();
  const rawRefresh = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
  const isHttps = isHttpsRequest(request);

  if (!rawRefresh) {
    const res = apiError("UNAUTHORIZED", "Missing refresh token.", 401);
    clearAuthCookies(res, isHttps);
    return res;
  }

  try {
    const tokenRow = await lookupActiveRefreshToken(rawRefresh);
    if (!tokenRow) {
      const res = apiError("UNAUTHORIZED", "Refresh session expired or revoked.", 401);
      clearAuthCookies(res, isHttps);
      return res;
    }

    const nextRawRefresh = randomBytes(32).toString("hex");
    await db
      .update(authRefreshTokens)
      .set({ tokenHash: hashRefreshToken(nextRawRefresh) })
      .where(and(eq(authRefreshTokens.id, tokenRow.id), eq(authRefreshTokens.isRevoked, false)));

    const session = await hydrateSessionForUserAndTenant(
      tokenRow.globalUserId,
      tokenRow.activeTenantId,
      undefined,
      tokenRow.id
    );
    if (!session) {
      const res = apiError("UNAUTHORIZED", "Membership inactive.", 401);
      clearAuthCookies(res, isHttps);
      return res;
    }

    const accessToken = await signAccessToken({
      sub: session.userId,
      sid: tokenRow.id,
      activeTenantId: session.activeTenantId,
      tenantSlug: session.activeTenantSlug,
      membershipId: session.membershipId,
      branchId: session.activeBranchId,
      roleType: session.roleType,
      linkedCustomerId: session.linkedCustomerId,
      homeRoute: session.homeRoute,
      permissions: session.permissions,
    });

    const remainingSecs = Math.floor((tokenRow.expiresAt.getTime() - Date.now()) / 1000);
    const response = apiSuccess({ refreshed: true }, 200, session.activeTenantSlug);
    applyAuthCookies(response, {
      accessToken,
      rawRefreshToken: nextRawRefresh,
      rememberTerminal: remainingSecs > REFRESH_SHORT_TTL_SECONDS,
      secure: isHttps,
    });
    return response;
  } catch (error) {
    console.error("[auth/refresh:POST] Unexpected error:", error);
    const res = apiError("INTERNAL_ERROR", "Unable to refresh session.", 500);
    clearAuthCookies(res, isHttps);
    return res;
  }
}
