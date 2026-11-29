import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { brandDivisions, globalUsers, tenantBranches, tenants } from "@/db/schema/01-tenant-and-network";
import { authRefreshTokens } from "@/db/schema/02-rbac-and-security";
import { hashSecretAsync, verifySecretAsync } from "@/lib/auth/password";
import { evictSessionCache, markSessionIdRevoked, type HydratedSessionPayload } from "@/lib/auth/session";
import { evictTenantSessionCache } from "@/lib/auth/session-cache";
import { assertCompanyStaffSession, assertWhiteLabelAccess, sanitizeAdminMediaKey, writeAdminAudit } from "./admin-route-helpers";
import { assertTenantPlanQuotaInTx } from "../plan-quota-guard";
import { branchSaveSchema, companyProfileSchema, divisionSaveSchema, passwordChangeSchema, profileUpdateSchema, validateAdminSchema } from "./admin-schemas";
import { type AdminAuditMeta, AdminDomainError } from "./admin-types";
export { updateBrandingAndRules } from "./branding-mutations";

export async function updateMyProfile(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ userId: string }> {
  assertCompanyStaffSession(session);
  const parsed = validateAdminSchema(profileUpdateSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;
  const avatarKey = sanitizeAdminMediaKey(session, v.avatarUrl, "avatars");

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx.select().from(globalUsers).where(eq(globalUsers.id, session.userId)).limit(1);
    if (!existing) throw new AdminDomainError("NOT_FOUND", "User not found.", 404);

    await tx
      .update(globalUsers)
      .set({ fullName: v.fullName, email: v.email, preferredLocale: v.preferredLocale, avatarUrl: avatarKey })
      .where(eq(globalUsers.id, session.userId));

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "settings",
      actionType: "UPDATE_MY_PROFILE",
      entityTable: "global_users",
      entityId: session.userId,
      oldValues: { fullName: existing.fullName, email: existing.email, preferredLocale: existing.preferredLocale },
      newValues: { fullName: v.fullName, email: v.email, preferredLocale: v.preferredLocale, hasAvatar: Boolean(avatarKey) },
      meta,
    });

    evictSessionCache(session.userId);
    return { userId: session.userId };
  });
}

export async function changeMyPassword(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ changed: true }> {
  assertCompanyStaffSession(session);
  const parsed = validateAdminSchema(passwordChangeSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const newPasswordHash = await hashSecretAsync(v.newPassword);

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [user] = await tx
      .select({ id: globalUsers.id, passwordHash: globalUsers.passwordHash })
      .from(globalUsers)
      .where(eq(globalUsers.id, session.userId))
      .limit(1);
    if (!user || !(await verifySecretAsync(v.currentPassword, user.passwordHash))) {
      throw new AdminDomainError("INVALID_PASSWORD", "Current password is incorrect.", 400);
    }

    await tx.update(globalUsers).set({ passwordHash: newPasswordHash }).where(eq(globalUsers.id, user.id));
    const revoked = await tx
      .update(authRefreshTokens)
      .set({ isRevoked: true })
      .where(and(eq(authRefreshTokens.globalUserId, user.id), eq(authRefreshTokens.activeTenantId, session.activeTenantId)))
      .returning({ id: authRefreshTokens.id });
    for (const r of revoked) markSessionIdRevoked(r.id);

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "settings",
      actionType: "CHANGE_PASSWORD",
      entityTable: "global_users",
      entityId: user.id,
      newValues: { passwordChanged: true },
      meta,
    });

    evictSessionCache(user.id);
    return { changed: true };
  });
}

export async function updateCompanyProfile(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ tenantId: string }> {
  assertWhiteLabelAccess(session);
  const parsed = validateAdminSchema(companyProfileSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [existing] = await tx.select().from(tenants).where(eq(tenants.id, session.activeTenantId)).limit(1);
    if (!existing) throw new AdminDomainError("NOT_FOUND", "Organization not found.", 404);

    await tx
      .update(tenants)
      .set({
        tradeName: v.tradeName,
        legalName: v.legalName,
        taxRegistrationNumber: v.taxRegistrationNumber,
        salesTaxNumber: v.salesTaxNumber,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, session.activeTenantId));

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "settings",
      actionType: "UPDATE_COMPANY_PROFILE",
      entityTable: "tenants",
      entityId: session.activeTenantId,
      oldValues: { tradeName: existing.tradeName, legalName: existing.legalName, taxRegistrationNumber: existing.taxRegistrationNumber },
      newValues: { tradeName: v.tradeName, legalName: v.legalName, taxRegistrationNumber: v.taxRegistrationNumber, salesTaxNumber: v.salesTaxNumber },
      meta,
    });

    evictTenantSessionCache(session.activeTenantId);
    return { tenantId: session.activeTenantId };
  });
}

export async function saveBranch(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ branchId: string }> {
  assertWhiteLabelAccess(session);
  const parsed = validateAdminSchema(branchSaveSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  return withTenantContext(session.activeTenantId, async (tx) => {
    if (v.isHeadOffice) {
      await tx.update(tenantBranches).set({ isHeadOffice: false }).where(eq(tenantBranches.tenantId, session.activeTenantId));
    }

    if (v.branchId) {
      const [existing] = await tx
        .select()
        .from(tenantBranches)
        .where(and(eq(tenantBranches.id, v.branchId), eq(tenantBranches.tenantId, session.activeTenantId)))
        .limit(1);
      if (!existing) throw new AdminDomainError("NOT_FOUND", "Branch not found.", 404);

      await tx
        .update(tenantBranches)
        .set({
          branchCode: v.branchCode,
          branchName: v.branchName,
          city: v.city,
          address: v.address,
          phone: v.phone,
          isHeadOffice: v.isHeadOffice,
          isActive: v.isActive,
        })
        .where(eq(tenantBranches.id, existing.id));

      await writeAdminAudit(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        moduleName: "settings",
        actionType: "UPDATE_BRANCH",
        entityTable: "tenant_branches",
        entityId: existing.id,
        oldValues: { branchName: existing.branchName, city: existing.city, isActive: existing.isActive },
        newValues: { branchCode: v.branchCode, branchName: v.branchName, city: v.city, isActive: v.isActive },
        meta,
      });
      return { branchId: existing.id };
    }

    await assertTenantPlanQuotaInTx(tx, session.activeTenantId, "BRANCHES");

    const [created] = await tx
      .insert(tenantBranches)
      .values({
        tenantId: session.activeTenantId,
        branchCode: v.branchCode,
        branchName: v.branchName,
        city: v.city,
        address: v.address,
        phone: v.phone,
        isHeadOffice: v.isHeadOffice,
        isActive: v.isActive,
      })
      .returning({ id: tenantBranches.id });

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "settings",
      actionType: "CREATE_BRANCH",
      entityTable: "tenant_branches",
      entityId: created.id,
      newValues: { branchCode: v.branchCode, branchName: v.branchName, city: v.city },
      meta,
    });
    return { branchId: created.id };
  });
}

export async function saveBrandDivision(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ divisionId: string }> {
  assertWhiteLabelAccess(session);
  const parsed = validateAdminSchema(divisionSaveSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;
  const codeUpper = v.divisionCode.trim().toUpperCase();

  return withTenantContext(session.activeTenantId, async (tx) => {
    try {
      if (v.divisionId) {
        const [existing] = await tx
          .select()
          .from(brandDivisions)
          .where(and(eq(brandDivisions.id, v.divisionId), eq(brandDivisions.tenantId, session.activeTenantId)))
          .limit(1);
        if (!existing) throw new AdminDomainError("NOT_FOUND", "Brand division not found.", 404);

        await tx
          .update(brandDivisions)
          .set({ divisionCode: codeUpper, divisionName: v.divisionName, description: v.description, isActive: v.isActive })
          .where(eq(brandDivisions.id, existing.id));

        await writeAdminAudit(tx, {
          tenantId: session.activeTenantId,
          actorUserId: session.userId,
          moduleName: "settings",
          actionType: "UPDATE_BRAND_DIVISION",
          entityTable: "brand_divisions",
          entityId: existing.id,
          oldValues: { divisionCode: existing.divisionCode, divisionName: existing.divisionName, isActive: existing.isActive },
          newValues: { divisionCode: codeUpper, divisionName: v.divisionName, isActive: v.isActive },
          meta,
        });
        return { divisionId: existing.id };
      }

      const [created] = await tx
        .insert(brandDivisions)
        .values({
          tenantId: session.activeTenantId,
          divisionCode: codeUpper,
          divisionName: v.divisionName,
          description: v.description,
          isActive: v.isActive,
        })
        .returning({ id: brandDivisions.id });

      await writeAdminAudit(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        moduleName: "settings",
        actionType: "CREATE_BRAND_DIVISION",
        entityTable: "brand_divisions",
        entityId: created.id,
        newValues: { divisionCode: codeUpper, divisionName: v.divisionName, isActive: v.isActive },
        meta,
      });
      return { divisionId: created.id };
    } catch (err) {
      const code = typeof err === "object" && err !== null && "code" in err ? String((err as { code?: unknown }).code) : "";
      if (code === "23505") {
        throw new AdminDomainError("DUPLICATE_CODE", `Division code "${codeUpper}" already exists.`, 409);
      }
      throw err;
    }
  });
}

export const createBrandDivision = saveBrandDivision;
