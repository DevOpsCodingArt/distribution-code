import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { db } from "@/db";
import { authRefreshTokens } from "@/db/schema/02-rbac-and-security";
import { apiError, apiSuccess } from "@/lib/api-response";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  verifyAccessToken,
} from "@/lib/auth/jwt";
import {
  clearAuthCookies,
  evictSessionCache,
  hashRefreshToken,
  isHttpsRequest,
} from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  const tenantSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";
  try {
    const cookieStore = await cookies();
    const rawRefresh = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
    const accessCookie = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;

    if (accessCookie) {
      const claims = await verifyAccessToken(accessCookie);
      if (claims) {
        evictSessionCache(claims.sub);
      }
    }

    if (rawRefresh) {
      await db
        .update(authRefreshTokens)
        .set({ isRevoked: true })
        .where(eq(authRefreshTokens.tokenHash, hashRefreshToken(rawRefresh)));
    }

    const response = apiSuccess({ loggedOut: true }, 200, tenantSlug);
    clearAuthCookies(response, isHttpsRequest(request));
    return response;
  } catch (error) {
    console.error("[auth/logout] Unexpected error:", error);
    return apiError(
      "INTERNAL_SERVER_ERROR",
      "Failed to sign out cleanly.",
      500,
      tenantSlug
    );
  }
}
