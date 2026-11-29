import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, withTenantContext } from "@/db";
import { pgClient } from "@/db/client";
import {
  globalUsers,
  tenantBranches,
  tenantBrandConfigs,
  tenantMemberships,
  tenants,
  type TenantPlanQuotas,
} from "@/db/schema/01-tenant-and-network";
import { authRefreshTokens, immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { hashSecret } from "@/lib/auth/password";
import { ensurePermissionCatalog, seedDefaultPermissionGroupsForTenant } from "@/lib/auth/rbac";
import {
  evictSessionCache,
  markSessionIdRevoked,
  type HydratedSessionPayload,
} from "@/lib/auth/session";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { ensureSystemControlAccountsInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { listAdminTenants } from "./admin-tenants-query";
import {
  AdminDomainError,
  PLAN_QUOTA_PRESETS,
  type AdminAuditMeta,
  type CreatedTenantCredentialsDto,
  type SubscriptionPlanTier,
  type TenantLifecycleStatus,
} from "./admin-types";

export { listAdminTenants };

const VALID_PLANS = new Set<SubscriptionPlanTier>(["FREE_STARTER", "PROFESSIONAL", "ENTERPRISE"]);
const VALID_STATUSES = new Set<TenantLifecycleStatus>(["ACTIVE", "TRIAL", "SUSPENDED", "ARCHIVED"]);
const VALID_BIZ_TYPES = new Set([
  "COMPANY_PRINCIPAL",
  "DISTRIBUTOR",
  "WHOLESALER",
  "RETAIL_MART",
  "HYBRID",
] as const);
const VALID_PRESETS = new Set([
  "FMCG_PHARMA",
  "ELECTRONICS_IMEI",
  "APPAREL_MATRIX",
  "GENERAL_WHOLESALE",
] as const);

export async function createDistributorTenant(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<CreatedTenantCredentialsDto> {
  const tradeName = typeof body.tradeName === "string" ? body.tradeName.trim() : "";
  const legalName = typeof body.legalName === "string" ? body.legalName.trim() : tradeName;
  const rawSlug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
  const slug = rawSlug || tradeName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const ownerFullName = typeof body.ownerFullName === "string" ? body.ownerFullName.trim() : "";
  const ownerEmail = typeof body.ownerEmail === "string" ? body.ownerEmail.trim().toLowerCase() : "";
  const ownerPhone = typeof body.ownerPhone === "string" ? body.ownerPhone.trim() : "";
  const city = typeof body.city === "string" && body.city.trim() ? body.city.trim() : "Lahore";
  const planRaw = typeof body.subscriptionPlan === "string" ? body.subscriptionPlan.trim().toUpperCase() : "FREE_STARTER";
  const subscriptionPlan: SubscriptionPlanTier = VALID_PLANS.has(planRaw as SubscriptionPlanTier)
    ? (planRaw as SubscriptionPlanTier)
    : "FREE_STARTER";
  const bizRaw = typeof body.businessType === "string" ? body.businessType.trim().toUpperCase() : "HYBRID";
  const businessType = VALID_BIZ_TYPES.has(bizRaw as "HYBRID")
    ? (bizRaw as "COMPANY_PRINCIPAL" | "DISTRIBUTOR" | "WHOLESALER" | "RETAIL_MART" | "HYBRID")
    : "HYBRID";
  const presetRaw = typeof body.industryPreset === "string" ? body.industryPreset.trim().toUpperCase() : "FMCG_PHARMA";
  const industryPreset = VALID_PRESETS.has(presetRaw as "FMCG_PHARMA")
    ? (presetRaw as "FMCG_PHARMA" | "ELECTRONICS_IMEI" | "APPAREL_MATRIX" | "GENERAL_WHOLESALE")
    : "FMCG_PHARMA";

  if (tradeName.length < 2) throw new AdminDomainError("VALIDATION_ERROR", "Trade Name is required.", 400);
  if (!/^[a-z0-9-]{2,64}$/.test(slug)) {
    throw new AdminDomainError("VALIDATION_ERROR", "Tenant slug must be 2–64 lowercase letters, digits, or hyphens.", 400);
  }
  if (ownerFullName.length < 2 || !ownerEmail.includes("@") || ownerPhone.length < 7) {
    throw new AdminDomainError("VALIDATION_ERROR", "Valid Owner Name, Email, and Phone are required.", 400);
  }

  const [existingSlug] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, slug)).limit(1);
  if (existingSlug) throw new AdminDomainError("CONFLICT", `Tenant slug '${slug}' already exists.`, 409);

  const slugToPermId = await ensurePermissionCatalog(db);
  const randCode = randomBytes(3).toString("hex").toUpperCase();
  const partnerInviteCode = `${slug.slice(0, 6).toUpperCase().replace(/[^A-Z0-9]/g, "")}-${randCode}`;
  const qrStoreInviteCode = `QR-${slug.slice(0, 8).toUpperCase().replace(/[^A-Z0-9]/g, "")}-${randCode}`;
  const defaultQuotas = PLAN_QUOTA_PRESETS[subscriptionPlan].quotas;

  let ownerUserId: string;
  let initialPassword: string | null = null;
  let isExistingGlobalUser = false;

  const [existingUser] = await db
    .select({ id: globalUsers.id })
    .from(globalUsers)
    .where(eq(globalUsers.email, ownerEmail))
    .limit(1);

  if (existingUser) {
    ownerUserId = existingUser.id;
    isExistingGlobalUser = true;
  } else {
    const customPass = typeof body.ownerPassword === "string" ? body.ownerPassword.trim() : "";
    initialPassword = customPass.length >= 8 ? customPass : `Nexa#${randomBytes(4).toString("hex")}`;
    const [createdUser] = await db
      .insert(globalUsers)
      .values({
        email: ownerEmail,
        phone: ownerPhone,
        passwordHash: hashSecret(initialPassword),
        fullName: ownerFullName,
        isPlatformSuperAdmin: false,
        isActive: true,
      })
      .returning({ id: globalUsers.id });
    ownerUserId = createdUser.id;
  }

  const [createdTenant] = await db
    .insert(tenants)
    .values({
      slug,
      legalName: legalName || tradeName,
      tradeName,
      businessType,
      industryPreset,
      subscriptionPlan,
      planQuotas: defaultQuotas,
      partnerConnectionInviteCode: partnerInviteCode,
      status: "ACTIVE",
    })
    .returning({ id: tenants.id, slug: tenants.slug, tradeName: tenants.tradeName });

  await withTenantContext(createdTenant.id, async (tx) => {
    await tx.insert(tenantBrandConfigs).values({
      tenantId: createdTenant.id,
      displayBrandName: tradeName,
      themePrimaryHex:
        typeof body.themePrimaryHex === "string" && /^#[0-9a-f]{6}$/i.test(body.themePrimaryHex)
          ? body.themePrimaryHex
          : "#2563EB",
      themeSecondaryHex: "#0F172A",
      qrStoreInviteCode,
      enablePosCounter: body.enablePosCounter !== false,
      enableOrderTakerSfa: body.enableOrderTakerSfa !== false,
      enableB2bRetailerPortal: body.enableB2bRetailerPortal !== false,
      enableB2cEndUserPortal: body.enableB2cEndUserPortal !== false,
      enableCompanyDepotHub: body.enableCompanyDepotHub !== false,
      receiptHeaderText: `${tradeName} — Official Invoice & Receipt`,
      receiptFooterText: "Thank you for your business.",
    });

    const [headBranch] = await tx
      .insert(tenantBranches)
      .values({
        tenantId: createdTenant.id,
        branchCode: "HO-01",
        branchName: `${tradeName} Head Office`,
        city,
        isHeadOffice: true,
        isActive: true,
      })
      .returning({ id: tenantBranches.id });

    await tx.insert(warehouses).values({
      tenantId: createdTenant.id,
      branchId: headBranch.id,
      warehouseCode: "WH-MAIN-01",
      warehouseName: "Main Wholesale Godown",
      warehouseType: "MAIN_GODOWN",
      isActive: true,
    });

    await ensureSystemControlAccountsInTx(tx, createdTenant.id, Object.values(SYSTEM_GL_CODES));
    const groupMap = await seedDefaultPermissionGroupsForTenant(tx, createdTenant.id, slugToPermId);

    await tx.insert(tenantMemberships).values({
      tenantId: createdTenant.id,
      globalUserId: ownerUserId,
      branchId: headBranch.id,
      roleType: "OWNER_CEO",
      permissionGroupId: groupMap.get("Owner Full Access") ?? null,
      employeeCode: "EMP-CEO-01",
      isActive: true,
    });

    await tx.insert(immutableAuditLogs).values({
      tenantId: createdTenant.id,
      actorUserId: session.userId,
      moduleName: "platform_admin",
      actionType: "TENANT_ONBOARDED",
      entityTable: "tenants",
      entityId: createdTenant.id,
      newValues: { slug, tradeName, subscriptionPlan, ownerEmail, defaultQuotas },
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });
  });

  evictSessionCache(ownerUserId);

  return {
    tenantId: createdTenant.id,
    slug: createdTenant.slug,
    tradeName: createdTenant.tradeName,
    qrStoreInviteCode,
    ownerEmail,
    ownerPhone,
    initialPassword,
    isExistingGlobalUser,
  };
}

export async function updateAdminTenant(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ tenantId: string; status: TenantLifecycleStatus; revokedSessionsCount: number }> {
  const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
  if (!tenantId) throw new AdminDomainError("VALIDATION_ERROR", "tenantId is required.", 400);

  const [existing] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  if (!existing) throw new AdminDomainError("NOT_FOUND", "Tenant not found.", 404);

  const nextStatus: TenantLifecycleStatus =
    typeof body.status === "string" && VALID_STATUSES.has(body.status as TenantLifecycleStatus)
      ? (body.status as TenantLifecycleStatus)
      : existing.status;

  if (tenantId === session.activeTenantId && (nextStatus === "SUSPENDED" || nextStatus === "ARCHIVED")) {
    throw new AdminDomainError(
      "SELF_LOCKOUT_BLOCKED",
      "Switch to another workspace before suspending your currently active tenant.",
      400
    );
  }

  const nextPlan: SubscriptionPlanTier =
    typeof body.subscriptionPlan === "string" && VALID_PLANS.has(body.subscriptionPlan as SubscriptionPlanTier)
      ? (body.subscriptionPlan as SubscriptionPlanTier)
      : existing.subscriptionPlan;

  const incomingQuotas = (body.planQuotas ?? null) as Partial<TenantPlanQuotas> | null;
  const baseQuotas =
    nextPlan !== existing.subscriptionPlan && !incomingQuotas
      ? PLAN_QUOTA_PRESETS[nextPlan].quotas
      : (existing.planQuotas ?? PLAN_QUOTA_PRESETS.FREE_STARTER.quotas);

  const nextQuotas: TenantPlanQuotas = {
    maxUsers: Math.max(1, Math.min(10000, Number(incomingQuotas?.maxUsers ?? baseQuotas.maxUsers) || baseQuotas.maxUsers)),
    maxBranches: Math.max(1, Math.min(1000, Number(incomingQuotas?.maxBranches ?? baseQuotas.maxBranches) || baseQuotas.maxBranches)),
    maxWarehouses: Math.max(1, Math.min(2000, Number(incomingQuotas?.maxWarehouses ?? baseQuotas.maxWarehouses) || baseQuotas.maxWarehouses)),
  };

  await db
    .update(tenants)
    .set({
      status: nextStatus,
      subscriptionPlan: nextPlan,
      planQuotas: nextQuotas,
      updatedAt: new Date(),
    })
    .where(eq(tenants.id, tenantId));

  const brandPatch: Record<string, boolean | Date> = { updatedAt: new Date() };
  if (typeof body.enablePosCounter === "boolean") brandPatch.enablePosCounter = body.enablePosCounter;
  if (typeof body.enableOrderTakerSfa === "boolean") brandPatch.enableOrderTakerSfa = body.enableOrderTakerSfa;
  if (typeof body.enableB2bRetailerPortal === "boolean") brandPatch.enableB2bRetailerPortal = body.enableB2bRetailerPortal;
  if (typeof body.enableB2cEndUserPortal === "boolean") brandPatch.enableB2cEndUserPortal = body.enableB2cEndUserPortal;
  if (typeof body.enableCompanyDepotHub === "boolean") brandPatch.enableCompanyDepotHub = body.enableCompanyDepotHub;

  let revokedSessionsCount = 0;
  await withTenantContext(tenantId, async (tx) => {
    if (Object.keys(brandPatch).length > 1) {
      await tx.update(tenantBrandConfigs).set(brandPatch).where(eq(tenantBrandConfigs.tenantId, tenantId));
    }

    await tx.insert(immutableAuditLogs).values({
      tenantId,
      actorUserId: session.userId,
      moduleName: "platform_admin",
      actionType: nextStatus !== existing.status ? `TENANT_STATUS_${nextStatus}` : "TENANT_LIMITS_UPDATED",
      entityTable: "tenants",
      entityId: tenantId,
      oldValues: { status: existing.status, subscriptionPlan: existing.subscriptionPlan, planQuotas: existing.planQuotas },
      newValues: { status: nextStatus, subscriptionPlan: nextPlan, planQuotas: nextQuotas },
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });
  });

  const members = await pgClient<Array<{ globalUserId: string }>>`
    SELECT DISTINCT global_user_id AS "globalUserId"
    FROM tenant_memberships
    WHERE tenant_id = ${tenantId}::uuid
  `;
  for (const m of members) {
    evictSessionCache(m.globalUserId);
  }

  if (nextStatus === "SUSPENDED" || nextStatus === "ARCHIVED") {
    const revoked = await db
      .update(authRefreshTokens)
      .set({ isRevoked: true })
      .where(
        and(
          eq(authRefreshTokens.activeTenantId, tenantId),
          eq(authRefreshTokens.isRevoked, false)
        )
      )
      .returning({ id: authRefreshTokens.id });

    revokedSessionsCount = revoked.length;
    for (const r of revoked) {
      markSessionIdRevoked(r.id);
    }
  }

  await invalidateTenantTags(tenantId, ["settings", "dashboard", "sales", "logs"]);
  return { tenantId, status: nextStatus, revokedSessionsCount };
}
