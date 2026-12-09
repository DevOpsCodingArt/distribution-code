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

async function lookupAndRotateRefreshToken(rawRefresh: string) {
  const currentHash = hashRefreshToken(rawRefresh);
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
        eq(authRefreshTokens.tokenHash, currentHash),
        eq(authRefreshTokens.isRevoked, false),
        gt(authRefreshTokens.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!tokenRow || isSessionIdRevoked(tokenRow.id)) {
    return null;
  }

  const nextRawRefresh = randomBytes(32).toString("hex");
  const [rotated] = await db
    .update(authRefreshTokens)
    .set({ tokenHash: hashRefreshToken(nextRawRefresh) })
    .where(
      and(
        eq(authRefreshTokens.id, tokenRow.id),
        eq(authRefreshTokens.tokenHash, currentHash),
        eq(authRefreshTokens.isRevoked, false)
      )
    )
    .returning({ id: authRefreshTokens.id });

  if (!rotated) {
    return null;
  }
  return { tokenRow, nextRawRefresh };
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
    const rotated = await lookupAndRotateRefreshToken(rawRefresh);
    if (!rotated) {
      const res = NextResponse.redirect(new URL("/", request.url));
      clearAuthCookies(res, isHttps);
      return res;
    }
    const { tokenRow, nextRawRefresh } = rotated;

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

    const remainingSecs = Math.floor((tokenRow.expiresAt.getTime() - Date.now()) / 1000);
    const destination = safeNext === "/" ? session.homeRoute : safeNext;
    const response = NextResponse.redirect(new URL(destination, request.url));
    applyAuthCookies(response, {
      accessToken,
      rawRefreshToken: nextRawRefresh,
      rememberTerminal: remainingSecs > REFRESH_SHORT_TTL_SECONDS,
      secure: isHttps,
    });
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
    const rotated = await lookupAndRotateRefreshToken(rawRefresh);
    if (!rotated) {
      const res = apiError("UNAUTHORIZED", "Refresh session expired or revoked.", 401);
      clearAuthCookies(res, isHttps);
      return res;
    }
    const { tokenRow, nextRawRefresh } = rotated;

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
