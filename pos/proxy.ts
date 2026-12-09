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

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function resolveTenantSlug(request: NextRequest): string {
  if (process.env.NODE_ENV !== "production") {
    const explicit = request.headers.get("x-tenant-slug");
    if (explicit && /^[a-z0-9-]{2,64}$/i.test(explicit)) {
      return explicit.toLowerCase();
    }
  }

  const defaultSlug =
    process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ?? "al-meezan";
  const hostHeader =
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    "localhost:3000";
  const hostname = hostHeader.split(",")[0].trim().split(":")[0].toLowerCase();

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

function isValidSameOriginMutation(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
    return fetchSite !== "cross-site";
  }
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const targetHost = (
      request.headers.get("x-forwarded-host") ??
      request.headers.get("host") ??
      ""
    )
      .split(",")[0]
      .trim()
      .toLowerCase();
    return Boolean(targetHost) && originHost === targetHost;
  } catch {
    return false;
  }
}

function buildContentSecurityPolicy(): string {
  const scriptDirectives =
    process.env.NODE_ENV === "production"
      ? "'self' 'unsafe-inline'"
      : "'self' 'unsafe-inline' 'unsafe-eval'";
  return [
    "default-src 'self'",
    `script-src ${scriptDirectives}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https:",
    "connect-src 'self' https:",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

function applySecurityHeaders(response: NextResponse, request: NextRequest, tenantSlug: string): NextResponse {
  response.headers.set("x-tenant-slug", tenantSlug);
  response.headers.set("content-security-policy", buildContentSecurityPolicy());
  response.headers.set("x-frame-options", "DENY");
  response.headers.set("x-content-type-options", "nosniff");
  response.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  response.headers.set("permissions-policy", "camera=(self), geolocation=(self), microphone=()");
  response.headers.set("x-dns-prefetch-control", "off");
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto === "https" || request.url.startsWith("https://")) {
    response.headers.set("strict-transport-security", "max-age=63072000; includeSubDomains");
  }
  return response;
}

function buildJsonAuthError(
  code: "UNAUTHORIZED" | "FORBIDDEN" | "CSRF_ORIGIN_MISMATCH",
  message: string,
  status: 401 | 403,
  tenantSlug: string,
  request: NextRequest
): NextResponse {
  const res = NextResponse.json(
    {
      success: false,
      data: null,
      error: { code, message },
      meta: { timestamp: new Date().toISOString(), tenantSlug },
    },
    { status }
  );
  return applySecurityHeaders(res, request, tenantSlug);
}

/**
 * Next.js 16+ Edge Proxy (Replaces deprecated middleware.ts per AGENTS.md Rule 3).
 * Enforces CSRF Origin checks, white-label tenant resolution, HS256 JWT verification,
 * transparent refresh redirect, RBAC route permissions, and HTTP security headers.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const baseTenantSlug = resolveTenantSlug(request);

  if (pathname.startsWith("/api/") && MUTATING_METHODS.has(request.method)) {
    if (!isValidSameOriginMutation(request)) {
      return buildJsonAuthError(
        "CSRF_ORIGIN_MISMATCH",
        "Cross-origin state-changing API request blocked.",
        403,
        baseTenantSlug,
        request
      );
    }
  }

  const accessCookie = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshCookie = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  const claims = accessCookie ? await verifyAccessToken(accessCookie) : null;

  const tenantSlug = claims?.tenantSlug ?? baseTenantSlug;
  const matchedRule = getRoutePermissionByPath(pathname);
  const isProtectedApi =
    pathname.startsWith("/api/") &&
    !pathname.startsWith("/api/auth/") &&
    pathname !== "/api/public/contact" &&
    pathname !== "/api/health" &&
    pathname !== "/api/media/public";

  if (isProtectedApi && !claims) {
    return buildJsonAuthError(
      "UNAUTHORIZED",
      "Authentication required.",
      401,
      tenantSlug,
      request
    );
  }

  if (matchedRule) {
    if (!claims) {
      if (isProtectedApi) {
        return buildJsonAuthError(
          "UNAUTHORIZED",
          "Authentication required.",
          401,
          tenantSlug,
          request
        );
      }
      if (refreshCookie) {
        const refreshUrl = new URL("/api/auth/refresh", request.url);
        refreshUrl.searchParams.set("next", `${pathname}${search}`);
        return applySecurityHeaders(NextResponse.redirect(refreshUrl), request, tenantSlug);
      }
      return applySecurityHeaders(NextResponse.redirect(new URL("/", request.url)), request, tenantSlug);
    }

    if (!hasRoutePermission(matchedRule, claims.permissions)) {
      if (isProtectedApi) {
        return buildJsonAuthError(
          "FORBIDDEN",
          `Missing required permission: ${matchedRule.requiredPermissions.join(" or ")}`,
          403,
          tenantSlug,
          request
        );
      }
      // Instant RBAC sync: if JWT claims are stale after an admin just granted access,
      // transparently mint a fresh JWT once from live PostgreSQL before rejecting.
      if (refreshCookie && !request.nextUrl.searchParams.has("_rbac_refreshed")) {
        const nextUrl = new URL(request.url);
        nextUrl.searchParams.set("_rbac_refreshed", "1");
        const refreshUrl = new URL("/api/auth/refresh", request.url);
        refreshUrl.searchParams.set("next", `${nextUrl.pathname}${nextUrl.search}`);
        return applySecurityHeaders(NextResponse.redirect(refreshUrl), request, tenantSlug);
      }
      const safeFallback =
        claims.homeRoute && claims.homeRoute !== pathname
          ? claims.homeRoute
          : "/unauthorized";
      return applySecurityHeaders(NextResponse.redirect(new URL(safeFallback, request.url)), request, tenantSlug);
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

  return applySecurityHeaders(response, request, tenantSlug);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
