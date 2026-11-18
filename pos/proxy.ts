import { NextResponse, type NextRequest } from "next/server";
import {
  getRoutePermissionByPath,
  hasRoutePermission,
} from "./config/route-permissions";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  verifyAccessToken,
} from "./lib/auth/jwt";

function resolveTenantSlug(request: NextRequest): string {
  const explicit = request.headers.get("x-tenant-slug");
  if (explicit) {
    return explicit;
  }

  const defaultSlug =
    process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ?? "al-meezan";
  const hostHeader = request.headers.get("host") ?? "localhost:3000";
  const hostname = hostHeader.split(":")[0].toLowerCase();

  if (
    !hostname ||
    hostname === "localhost" ||
    hostname === "www" ||
    hostname === "[::1]" ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)
  ) {
    return defaultSlug;
  }

  const parts = hostname.split(".");
  if (parts.length < 2) {
    return defaultSlug;
  }
  const subdomain = parts[0];
  return subdomain === "www" ? defaultSlug : subdomain;
}

function buildJsonAuthError(
  code: "UNAUTHORIZED" | "FORBIDDEN",
  message: string,
  status: 401 | 403,
  tenantSlug: string
): NextResponse {
  return NextResponse.json(
    {
      success: false,
      data: null,
      error: { code, message },
      meta: { timestamp: new Date().toISOString(), tenantSlug },
    },
    { status, headers: { "x-tenant-slug": tenantSlug } }
  );
}

/**
 * Next.js 16+ Edge Proxy (Replaces deprecated middleware.ts per AGENTS.md Rule 3).
 * Resolves white-label tenant context, verifies HS256 session JWTs, refreshes expired
 * access tokens transparently on page routes, and enforces RBAC route permissions.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const baseTenantSlug = resolveTenantSlug(request);

  const accessCookie = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshCookie = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  const claims = accessCookie ? await verifyAccessToken(accessCookie) : null;

  const tenantSlug = claims?.tenantSlug ?? baseTenantSlug;
  const matchedRule = getRoutePermissionByPath(pathname);
  const isProtectedApi =
    pathname.startsWith("/api/") &&
    !pathname.startsWith("/api/auth/") &&
    pathname !== "/api/health" &&
    pathname !== "/api/media/public";

  if (isProtectedApi && !claims) {
    return buildJsonAuthError(
      "UNAUTHORIZED",
      "Authentication required.",
      401,
      tenantSlug
    );
  }

  if (matchedRule) {
    if (!claims) {
      if (isProtectedApi) {
        return buildJsonAuthError(
          "UNAUTHORIZED",
          "Authentication required.",
          401,
          tenantSlug
        );
      }
      if (refreshCookie) {
        const refreshUrl = new URL("/api/auth/refresh", request.url);
        refreshUrl.searchParams.set("next", `${pathname}${search}`);
        return NextResponse.redirect(refreshUrl);
      }
      return NextResponse.redirect(new URL("/", request.url));
    }

    if (!hasRoutePermission(matchedRule, claims.permissions)) {
      if (isProtectedApi) {
        return buildJsonAuthError(
          "FORBIDDEN",
          `Missing required permission: ${matchedRule.requiredPermissions.join(" or ")}`,
          403,
          tenantSlug
        );
      }
      const safeFallback =
        claims.homeRoute && claims.homeRoute !== pathname
          ? claims.homeRoute
          : "/unauthorized";
      return NextResponse.redirect(new URL(safeFallback, request.url));
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-tenant-slug", tenantSlug);
  if (claims) {
    requestHeaders.set("x-user-id", claims.sub);
    requestHeaders.set("x-role-type", claims.roleType);
  }
  if (matchedRule) {
    requestHeaders.set(
      "x-required-permission",
      matchedRule.requiredPermissions.join(",")
    );
    requestHeaders.set("x-screen-id", matchedRule.screenId);
  }

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  response.headers.set("x-tenant-slug", tenantSlug);
  response.headers.set("x-frame-options", "DENY");
  response.headers.set("x-content-type-options", "nosniff");

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
