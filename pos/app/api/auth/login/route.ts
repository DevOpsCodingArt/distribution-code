import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, pgClient } from "@/db";
import { globalUsers } from "@/db/schema/01-tenant-and-network";
import { authRefreshTokens } from "@/db/schema/02-rbac-and-security";
import { apiError, apiSuccess } from "@/lib/api-response";
import { signAccessToken } from "@/lib/auth/jwt";
import { verifySecret } from "@/lib/auth/password";
import {
  applyAuthCookies,
  buildHydratedSessionPayload,
  hashRefreshToken,
  isHttpsRequest,
  loadTenantAuthContextAndPermissions,
  loadUserMembershipsAcrossTenants,
  pickActiveMembership,
  REFRESH_LONG_TTL_SECONDS,
  REFRESH_SHORT_TTL_SECONDS,
  type PreloadedGlobalUser,
} from "@/lib/auth/session";

interface LoginRequestBody {
  identifier?: unknown;
  password?: unknown;
  rememberTerminal?: unknown;
}

interface MatchedUserCandidate extends PreloadedGlobalUser {
  passwordHash: string | null;
  preferredTenantId?: string;
}

const USER_SELECT = {
  id: globalUsers.id,
  fullName: globalUsers.fullName,
  email: globalUsers.email,
  phone: globalUsers.phone,
  preferredLocale: globalUsers.preferredLocale,
  isPlatformSuperAdmin: globalUsers.isPlatformSuperAdmin,
  passwordHash: globalUsers.passwordHash,
  isActive: globalUsers.isActive,
};

async function findCandidateByIdentifier(
  identifier: string,
  tenantSlugHeader: string
): Promise<MatchedUserCandidate | null> {
  const trimmed = identifier.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.includes("@")) {
    const [byEmail] = await db
      .select(USER_SELECT)
      .from(globalUsers)
      .where(eq(sql`lower(${globalUsers.email})`, trimmed.toLowerCase()))
      .limit(1);
    return byEmail ?? null;
  }

  const normalizedPhone = trimmed.replace(/[\s()-]/g, "");
  const [byPhone] = await db
    .select(USER_SELECT)
    .from(globalUsers)
    .where(eq(globalUsers.phone, normalizedPhone))
    .limit(1);

  if (byPhone) {
    return byPhone;
  }

  const staffRows = await pgClient<MatchedUserCandidate[]>`
    WITH t AS (
      SELECT id FROM tenants WHERE slug = ${tenantSlugHeader} AND status = 'ACTIVE' LIMIT 1
    ),
    _rls AS MATERIALIZED (
      SELECT t.id AS tenant_id, set_config('app.current_tenant_id', t.id::text, true) AS ok FROM t
    )
    SELECT
      _rls.tenant_id AS "preferredTenantId",
      gu.id,
      gu.full_name AS "fullName",
      gu.email,
      gu.phone,
      gu.preferred_locale AS "preferredLocale",
      gu.is_platform_super_admin AS "isPlatformSuperAdmin",
      gu.password_hash AS "passwordHash",
      gu.is_active AS "isActive"
    FROM _rls
    INNER JOIN tenant_memberships tm ON tm.tenant_id = _rls.tenant_id
    INNER JOIN global_users gu ON tm.global_user_id = gu.id
    WHERE tm.is_active = true
      AND lower(tm.employee_code) = ${trimmed.toLowerCase()}
      AND _rls.ok IS NOT NULL
    LIMIT 1
  `;

  return staffRows[0] ?? null;
}

export async function POST(request: NextRequest) {
  const tenantSlug =
    request.headers.get("x-tenant-slug") ??
    process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ??
    "al-meezan";

  try {
    const body = (await request.json()) as LoginRequestBody;
    const identifier = typeof body.identifier === "string" ? body.identifier : "";
    const password = typeof body.password === "string" ? body.password : "";
    const rememberTerminal = Boolean(body.rememberTerminal);

    if (!identifier.trim() || !password) {
      return apiError(
        "VALIDATION_ERROR",
        "Identifier and password are required.",
        400,
        tenantSlug
      );
    }

    const candidate = await findCandidateByIdentifier(identifier, tenantSlug);
    if (
      !candidate ||
      !candidate.isActive ||
      !verifySecret(password, candidate.passwordHash)
    ) {
      return apiError(
        "INVALID_CREDENTIALS",
        "Invalid credentials or inactive account.",
        401,
        tenantSlug
      );
    }

    const memberships = await loadUserMembershipsAcrossTenants(candidate.id);
    if (memberships.length === 0) {
      return apiError(
        "NO_ACTIVE_MEMBERSHIP",
        "Account has no active store membership.",
        403,
        tenantSlug
      );
    }

    const active = pickActiveMembership(
      memberships,
      candidate.preferredTenantId ?? tenantSlug
    );
    const rawRefreshToken = randomBytes(32).toString("hex");
    const refreshTtl = rememberTerminal
      ? REFRESH_LONG_TTL_SECONDS
      : REFRESH_SHORT_TTL_SECONDS;
    const now = new Date();

    const [tenantContext] = await Promise.all([
      loadTenantAuthContextAndPermissions({
        tenantId: active.tenantId,
        membershipId: active.membershipId,
        roleType: active.roleType,
        permissionGroupId: active.permissionGroupId,
        branchId: active.branchId,
        fallbackBrandName: active.tradeName,
      }),
      db
        .update(globalUsers)
        .set({ lastLoginAt: now })
        .where(eq(globalUsers.id, candidate.id)),
      db.insert(authRefreshTokens).values({
        globalUserId: candidate.id,
        activeTenantId: active.tenantId,
        tokenHash: hashRefreshToken(rawRefreshToken),
        deviceName:
          request.headers.get("user-agent")?.slice(0, 120) ?? "Web Terminal",
        ipAddress:
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        isRevoked: false,
        expiresAt: new Date(now.getTime() + refreshTtl * 1000),
      }),
    ]);

    const session = buildHydratedSessionPayload({
      user: candidate,
      memberships,
      active,
      brandConfig: tenantContext.brandConfig,
      branchName: tenantContext.branchName,
      permissions: tenantContext.permissions,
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

    const response = apiSuccess(
      { session, homeRoute: session.homeRoute },
      200,
      session.activeTenantSlug
    );
    applyAuthCookies(response, {
      accessToken,
      rawRefreshToken,
      rememberTerminal,
      secure: isHttpsRequest(request),
    });
    return response;
  } catch (error) {
    console.error("[auth/login] Unexpected error:", error);
    return apiError(
      "INTERNAL_SERVER_ERROR",
      "Unable to sign in right now. Please try again.",
      500,
      tenantSlug
    );
  }
}
