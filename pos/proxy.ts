import { NextResponse, type NextRequest } from "next/server";
import { getRoutePermissionByPath } from "./config/route-permissions";

/**
 * Next.js 16+ Edge Proxy (Replaces deprecated middleware.ts per AGENTS.md Rule 3)
 * Resolves white-label tenant context and attaches granular RBAC permission headers.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("host") ?? "localhost:3000";

  // Resolve tenant slug from subdomain or fallback to default distributor tenant
  const subdomain = host.includes(".") ? host.split(".")[0] : "al-meezan";
  const tenantSlug =
    request.headers.get("x-tenant-slug") ??
    (subdomain === "localhost" || subdomain === "www" ? "al-meezan" : subdomain);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-tenant-slug", tenantSlug);

  const matchedRule = getRoutePermissionByPath(pathname);
  if (matchedRule) {
    requestHeaders.set("x-required-permission", matchedRule.requiredPermission);
    requestHeaders.set("x-screen-id", matchedRule.screenId);
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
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
