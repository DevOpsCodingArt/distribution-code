import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import { authRefreshTokens } from "@/db/schema/02-rbac-and-security";
import { recordAuthMetric } from "@/lib/perf/request-profiler";
import { applyAuthCookies, clearAuthCookies, isHttpsRequest, REFRESH_LONG_TTL_SECONDS, REFRESH_SHORT_TTL_SECONDS } from "./auth-cookies";
import { resolveHomeRouteForSession } from "./home-route";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, signAccessToken, verifyAccessToken } from "./jwt";
import type { PersonaRoleType } from "./permissions-catalog";
import {
  buildBrandThemeSummary, computeEffectivePermissions, evictSessionCache, fetchFullSessionInSingleQuery,
  getCachedSession, isSessionIdRevoked, loadTenantAuthContextAndPermissions, loadUserMembershipsAcrossTenants,
  markSessionIdRevoked, primeSessionCache, type BrandThemeSummary, type MembershipSummary,
} from "./session-queries";

export {
  applyAuthCookies, clearAuthCookies, evictSessionCache, isHttpsRequest, loadTenantAuthContextAndPermissions,
  loadUserMembershipsAcrossTenants, markSessionIdRevoked, primeSessionCache, REFRESH_LONG_TTL_SECONDS, REFRESH_SHORT_TTL_SECONDS,
};

export interface PreloadedGlobalUser {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  avatarUrl?: string | null;
  isPlatformSuperAdmin: boolean;
  isActive: boolean;
}

export interface HydratedSessionPayload {
  userId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  avatarUrl?: string | null;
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
    avatarUrl: user.avatarUrl ?? null,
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
  preloadedUser?: PreloadedGlobalUser,
  sessionTokenId?: string | null
): Promise<HydratedSessionPayload | null> {
  if (preloadedUser && !preloadedUser.isActive) return null;

  const row = await fetchFullSessionInSingleQuery({
    globalUserId,
    preferredTenantIdOrSlug,
    sessionTokenId,
  });

  if (!row?.userRow || !row.userRow.isActive || !row.sidValid || !row.activeMembership) {
    return null;
  }

  const active = row.activeMembership;
  return buildHydratedSessionPayload({
    user: row.userRow,
    memberships: row.memberships ?? [active],
    active,
    brandConfig: buildBrandThemeSummary(row.brand, active.tradeName),
    branchName: row.branchName ?? null,
    permissions: computeEffectivePermissions({
      roleType: active.roleType,
      permissionGroupId: active.permissionGroupId,
      groupSlugs: row.groupSlugs,
      overrides: row.overrides,
    }),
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

  const [inserted] = await db
    .insert(authRefreshTokens)
    .values({
      globalUserId: session.userId,
      activeTenantId: session.activeTenantId,
      tokenHash: hashRefreshToken(rawRefreshToken),
      deviceName: deviceName ?? "Web Browser Terminal",
      ipAddress: ipAddress ?? null,
      isRevoked: false,
      expiresAt,
    })
    .returning({ id: authRefreshTokens.id });

  const accessToken = await signAccessToken({
    sub: session.userId,
    sid: inserted?.id ?? null,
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

async function resolveServerSessionInternal(): Promise<HydratedSessionPayload | null> {
  const t0 = performance.now();
  const cookieStore = await cookies();
  const accessCookie = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;

  if (accessCookie) {
    const claims = await verifyAccessToken(accessCookie);
    if (claims) {
      if (isSessionIdRevoked(claims.sid)) {
        recordAuthMetric(performance.now() - t0, true);
        return null;
      }
      const cached = getCachedSession<HydratedSessionPayload>(
        claims.sub,
        claims.activeTenantId
      );
      if (cached) {
        recordAuthMetric(performance.now() - t0, true);
        return cached;
      }
      const hydrated = await hydrateSessionForUserAndTenant(
        claims.sub,
        claims.activeTenantId,
        undefined,
        claims.sid
      );
      recordAuthMetric(performance.now() - t0, false);
      return hydrated;
    }
  }

  const refreshCookie = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!refreshCookie) {
    return null;
  }

  const [tokenRow] = await db
    .select({
      id: authRefreshTokens.id,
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

  if (!tokenRow || isSessionIdRevoked(tokenRow.id)) {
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
    tokenRow.activeTenantId,
    undefined,
    tokenRow.id
  );
}

/**
 * Per-request memoized (`React.cache`) + 5m LRU cached server session resolver.
 */
export const getServerSession: () => Promise<HydratedSessionPayload | null> = cache(
  resolveServerSessionInternal
);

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
