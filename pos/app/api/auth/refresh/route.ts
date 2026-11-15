import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { authRefreshTokens } from "@/db/schema/02-rbac-and-security";
import { REFRESH_TOKEN_COOKIE, signAccessToken } from "@/lib/auth/jwt";
import {
  applyAuthCookies,
  clearAuthCookies,
  hashRefreshToken,
  hydrateSessionForUserAndTenant,
  isHttpsRequest,
} from "@/lib/auth/session";

function getSafeNextPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/";
  }
  if (rawNext.startsWith("/api/auth/refresh")) {
    return "/";
  }
  return rawNext;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const safeNext = getSafeNextPath(request.nextUrl.searchParams.get("next"));
  const cookieStore = await cookies();
  const rawRefresh = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

  if (!rawRefresh) {
    const res = NextResponse.redirect(new URL("/", request.url));
    clearAuthCookies(res);
    return res;
  }

  try {
    const [tokenRow] = await db
      .select({
        globalUserId: authRefreshTokens.globalUserId,
        activeTenantId: authRefreshTokens.activeTenantId,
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

    if (!tokenRow) {
      const res = NextResponse.redirect(new URL("/", request.url));
      clearAuthCookies(res);
      return res;
    }

    const session = await hydrateSessionForUserAndTenant(
      tokenRow.globalUserId,
      tokenRow.activeTenantId
    );
    if (!session) {
      const res = NextResponse.redirect(new URL("/", request.url));
      clearAuthCookies(res);
      return res;
    }

    const accessToken = await signAccessToken({
      sub: session.userId,
      activeTenantId: session.activeTenantId,
      tenantSlug: session.activeTenantSlug,
      membershipId: session.membershipId,
      branchId: session.activeBranchId,
      roleType: session.roleType,
      linkedCustomerId: session.linkedCustomerId,
      homeRoute: session.homeRoute,
      permissions: session.permissions,
    });

    const isHttps = isHttpsRequest(request);
    const destination = safeNext === "/" ? session.homeRoute : safeNext;
    const response = NextResponse.redirect(new URL(destination, request.url));
    applyAuthCookies(response, { accessToken, secure: isHttps });
    return response;
  } catch (error) {
    console.error("[auth/refresh] Unexpected error:", error);
    const res = NextResponse.redirect(new URL("/", request.url));
    clearAuthCookies(res);
    return res;
  }
}
