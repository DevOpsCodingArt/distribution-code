import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { db } from "@/db";
import { globalUsers } from "@/db/schema/01-tenant-and-network";
import { authRefreshTokens } from "@/db/schema/02-rbac-and-security";
import { resolveHomeRouteForSession } from "./home-route";
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_COOKIE,
  signAccessToken,
  verifyAccessToken,
} from "./jwt";
import type { PersonaRoleType } from "./permissions-catalog";
import {
  evictSessionCache,
  getCachedSession,
  loadTenantAuthContextAndPermissions,
  loadUserMembershipsAcrossTenants,
  primeSessionCache,
  type BrandThemeSummary,
  type MembershipSummary,
} from "./session-queries";

export const REFRESH_SHORT_TTL_SECONDS = 60 * 60 * 24; // 24 hours
export const REFRESH_LONG_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface PreloadedGlobalUser {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  preferredLocale: string;
  isPlatformSuperAdmin: boolean;
  isActive: boolean;
}

export interface HydratedSessionPayload {
  userId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  preferredLocale: string;
  isPlatformSuperAdmin: boolean;
  membershipId: string;
  activeTenantId: string;
  activeTenantSlug: string;
  activeTenantTradeName: string;
  activeBranchId: string | null;
  activeBranchName: string | null;
  roleType: PersonaRoleType;
  employeeCode: string | null;
  linkedCustomerId: string | null;
  linkedSupplierId: string | null;
  orderScope: "ANY_CUSTOMER" | "SELF_ONLY";
  permissions: string[];
  homeRoute: string;
  brandConfig: BrandThemeSummary;
  availableTenants: Array<{
    tenantId: string;
    tenantSlug: string;
    tradeName: string;
    roleType: PersonaRoleType;
    employeeCode: string | null;
  }>;
}

export class AuthError extends Error {
  readonly code: "UNAUTHORIZED" | "FORBIDDEN";
  readonly status: 401 | 403;

  constructor(
    code: "UNAUTHORIZED" | "FORBIDDEN",
    status: 401 | 403,
    message: string
  ) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export {
  evictSessionCache,
  loadTenantAuthContextAndPermissions,
  loadUserMembershipsAcrossTenants,
  primeSessionCache,
};

export function hashRefreshToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function pickActiveMembership(
  memberships: MembershipSummary[],
  preferredTenantIdOrSlug?: string | null
): MembershipSummary {
  return (
    (preferredTenantIdOrSlug
      ? memberships.find(
        (m) =>
          m.tenantId === preferredTenantIdOrSlug ||
          m.tenantSlug === preferredTenantIdOrSlug
      )
      : undefined) ?? memberships[0]
  );
}

export function buildHydratedSessionPayload(params: {
  user: PreloadedGlobalUser;
  memberships: MembershipSummary[];
  active: MembershipSummary;
  brandConfig: BrandThemeSummary;
  branchName: string | null;
  permissions: string[];
}): HydratedSessionPayload {
  const { user, memberships, active, brandConfig, branchName, permissions } =
    params;
  const homeRoute = resolveHomeRouteForSession(active.roleType, permissions);
  const orderScope =
    permissions.includes("orders.scope_self_only") &&
      !permissions.includes("orders.scope_any_customer")
      ? "SELF_ONLY"
      : "ANY_CUSTOMER";

  const payload: HydratedSessionPayload = {
    userId: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    preferredLocale: user.preferredLocale || brandConfig.defaultLocale,
    isPlatformSuperAdmin: user.isPlatformSuperAdmin,
    membershipId: active.membershipId,
    activeTenantId: active.tenantId,
    activeTenantSlug: active.tenantSlug,
    activeTenantTradeName: active.tradeName,
    activeBranchId: active.branchId,
    activeBranchName: branchName,
    roleType: active.roleType,
    employeeCode: active.employeeCode,
    linkedCustomerId: active.linkedCustomerId,
    linkedSupplierId: active.linkedSupplierId,
    orderScope,
    permissions,
    homeRoute,
    brandConfig,
    availableTenants: memberships.map((m) => ({
      tenantId: m.tenantId,
      tenantSlug: m.tenantSlug,
      tradeName: m.tradeName,
      roleType: m.roleType,
      employeeCode: m.employeeCode,
    })),
  };

  primeSessionCache(user.id, active.tenantId, payload);
  return payload;
}

export async function hydrateSessionForUserAndTenant(
  globalUserId: string,
  preferredTenantIdOrSlug?: string | null,
  preloadedUser?: PreloadedGlobalUser
): Promise<HydratedSessionPayload | null> {
  let userRow = preloadedUser;
  if (!userRow) {
    const [fetched] = await db
      .select({
        id: globalUsers.id,
        fullName: globalUsers.fullName,
        email: globalUsers.email,
        phone: globalUsers.phone,
        preferredLocale: globalUsers.preferredLocale,
        isPlatformSuperAdmin: globalUsers.isPlatformSuperAdmin,
        isActive: globalUsers.isActive,
      })
      .from(globalUsers)
      .where(eq(globalUsers.id, globalUserId))
      .limit(1);
    userRow = fetched;
  }

  if (!userRow || !userRow.isActive) {
    return null;
  }

  const memberships = await loadUserMembershipsAcrossTenants(userRow.id);
  if (memberships.length === 0) {
    return null;
  }

  const active = pickActiveMembership(memberships, preferredTenantIdOrSlug);
  const { brandConfig, branchName, permissions } =
    await loadTenantAuthContextAndPermissions({
      tenantId: active.tenantId,
      membershipId: active.membershipId,
      roleType: active.roleType,
      permissionGroupId: active.permissionGroupId,
      branchId: active.branchId,
      fallbackBrandName: active.tradeName,
    });

  return buildHydratedSessionPayload({
    user: userRow,
    memberships,
    active,
    brandConfig,
    branchName,
    permissions,
  });
}

export async function createSessionTokens(params: {
  session: HydratedSessionPayload;
  rememberTerminal: boolean;
  deviceName?: string;
  ipAddress?: string;
}): Promise<{ accessToken: string; rawRefreshToken: string }> {
  const { session, rememberTerminal, deviceName, ipAddress } = params;
  const rawRefreshToken = randomBytes(32).toString("hex");
  const refreshTtl = rememberTerminal
    ? REFRESH_LONG_TTL_SECONDS
    : REFRESH_SHORT_TTL_SECONDS;
  const expiresAt = new Date(Date.now() + refreshTtl * 1000);

  await db.insert(authRefreshTokens).values({
    globalUserId: session.userId,
    activeTenantId: session.activeTenantId,
    tokenHash: hashRefreshToken(rawRefreshToken),
    deviceName: deviceName ?? "Web Browser Terminal",
    ipAddress: ipAddress ?? null,
    isRevoked: false,
    expiresAt,
  });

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

  return { accessToken, rawRefreshToken };
}

export function isHttpsRequest(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) {
    return forwarded.split(",")[0].trim() === "https";
  }
  return request.url.startsWith("https://");
}

export function applyAuthCookies(
  response: NextResponse,
  params: {
    accessToken: string;
    rawRefreshToken?: string;
    rememberTerminal?: boolean;
    secure?: boolean;
  }
): void {
  const isSecure = params.secure ?? false;
  response.cookies.set(ACCESS_TOKEN_COOKIE, params.accessToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isSecure,
    maxAge: ACCESS_TOKEN_TTL_SECONDS,
  });

  if (params.rawRefreshToken) {
    response.cookies.set(REFRESH_TOKEN_COOKIE, params.rawRefreshToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: isSecure,
      maxAge: params.rememberTerminal
        ? REFRESH_LONG_TTL_SECONDS
        : REFRESH_SHORT_TTL_SECONDS,
    });
  }
}

export function clearAuthCookies(
  response: NextResponse,
  secure = false
): void {
  response.cookies.set(ACCESS_TOKEN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: 0,
  });
  response.cookies.set(REFRESH_TOKEN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: 0,
  });
}

/**
 * Resolves the authenticated server session from Next.js 16 async `cookies()`.
 * Checks the short-lived server cache first for instant redirect & tab switching.
 */
export async function getServerSession(): Promise<HydratedSessionPayload | null> {
  const cookieStore = await cookies();
  const accessCookie = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;

  if (accessCookie) {
    const claims = await verifyAccessToken(accessCookie);
    if (claims) {
      const cached = getCachedSession<HydratedSessionPayload>(
        claims.sub,
        claims.activeTenantId
      );
      if (cached) {
        return cached;
      }
      return hydrateSessionForUserAndTenant(claims.sub, claims.activeTenantId);
    }
  }

  const refreshCookie = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!refreshCookie) {
    return null;
  }

  const [tokenRow] = await db
    .select({
      globalUserId: authRefreshTokens.globalUserId,
      activeTenantId: authRefreshTokens.activeTenantId,
    })
    .from(authRefreshTokens)
    .where(
      and(
        eq(authRefreshTokens.tokenHash, hashRefreshToken(refreshCookie)),
        eq(authRefreshTokens.isRevoked, false),
        gt(authRefreshTokens.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!tokenRow) {
    return null;
  }

  if (tokenRow.activeTenantId) {
    const cached = getCachedSession<HydratedSessionPayload>(
      tokenRow.globalUserId,
      tokenRow.activeTenantId
    );
    if (cached) {
      return cached;
    }
  }

  return hydrateSessionForUserAndTenant(
    tokenRow.globalUserId,
    tokenRow.activeTenantId
  );
}

export async function requirePermission(
  permissionSlug: string
): Promise<HydratedSessionPayload> {
  const session = await getServerSession();
  if (!session) {
    throw new AuthError("UNAUTHORIZED", 401, "Authentication required.");
  }
  if (!session.permissions.includes(permissionSlug)) {
    throw new AuthError(
      "FORBIDDEN",
      403,
      `Missing required permission: ${permissionSlug}`
    );
  }
  return session;
}

export function assertOrderCustomerScope(
  session: HydratedSessionPayload,
  targetCustomerId: string
): void {
  const isSelfOnly =
    session.orderScope === "SELF_ONLY" ||
    (session.permissions.includes("orders.scope_self_only") &&
      !session.permissions.includes("orders.scope_any_customer"));

  if (isSelfOnly && session.linkedCustomerId !== targetCustomerId) {
    throw new AuthError(
      "FORBIDDEN",
      403,
      "Self-service buyer accounts can only view or place orders for their linked customer account."
    );
  }
}
