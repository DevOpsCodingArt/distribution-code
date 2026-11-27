import { and, asc, desc, eq, gt } from "drizzle-orm";
import { withTenantRead } from "@/db";
import {
  brandDivisions,
  globalUsers,
  tenantBrandConfigs,
  tenantBranches,
  tenants,
} from "@/db/schema/01-tenant-and-network";
import { authRefreshTokens } from "@/db/schema/02-rbac-and-security";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { assertCompanyStaffSession } from "./admin-route-helpers";
import { AdminDomainError, type SettingsWorkspacePayload } from "./admin-types";

export async function getSettingsWorkspaceData(
  session: HydratedSessionPayload
): Promise<SettingsWorkspacePayload> {
  assertCompanyStaffSession(session);
  const canWhiteLabel =
    session.permissions.includes("settings.white_label") || session.permissions.includes("rbac.manage_users");
  const canManageAnnouncements = session.permissions.includes("notifications.manage_announcements");

  return withTenantRead(session.activeTenantId, async (rx) => {
    const now = new Date();
    const [[userRow], myTokens, tenantRows, brandRows, branchRows, divisionRows] = await Promise.all([
      rx
        .select({
          id: globalUsers.id,
          fullName: globalUsers.fullName,
          phone: globalUsers.phone,
          email: globalUsers.email,
          preferredLocale: globalUsers.preferredLocale,
          avatarUrl: globalUsers.avatarUrl,
        })
        .from(globalUsers)
        .where(eq(globalUsers.id, session.userId))
        .limit(1),
      rx
        .select()
        .from(authRefreshTokens)
        .where(
          and(
            eq(authRefreshTokens.globalUserId, session.userId),
            eq(authRefreshTokens.activeTenantId, session.activeTenantId),
            eq(authRefreshTokens.isRevoked, false),
            gt(authRefreshTokens.expiresAt, now)
          )
        )
        .orderBy(desc(authRefreshTokens.createdAt))
        .limit(20),
      canWhiteLabel
        ? rx.select().from(tenants).where(eq(tenants.id, session.activeTenantId)).limit(1)
        : Promise.resolve([]),
      canWhiteLabel
        ? rx.select().from(tenantBrandConfigs).where(eq(tenantBrandConfigs.tenantId, session.activeTenantId)).limit(1)
        : Promise.resolve([]),
      canWhiteLabel
        ? rx
            .select()
            .from(tenantBranches)
            .where(eq(tenantBranches.tenantId, session.activeTenantId))
            .orderBy(desc(tenantBranches.isHeadOffice), asc(tenantBranches.branchName))
        : Promise.resolve([]),
      canWhiteLabel
        ? rx
            .select()
            .from(brandDivisions)
            .where(eq(brandDivisions.tenantId, session.activeTenantId))
            .orderBy(asc(brandDivisions.divisionName))
        : Promise.resolve([]),
    ]);

    if (!userRow) throw new AdminDomainError("NOT_FOUND", "User profile not found.", 404);

    let company: SettingsWorkspacePayload["company"] = null;
    let brand: SettingsWorkspacePayload["brand"] = null;
    let branches: SettingsWorkspacePayload["branches"] = [];
    let divisions: SettingsWorkspacePayload["divisions"] = [];

    if (canWhiteLabel) {
      const tenantRow = tenantRows[0];
      const brandRow = brandRows[0];
      if (tenantRow) {
        company = {
          id: tenantRow.id,
          slug: tenantRow.slug,
          legalName: tenantRow.legalName,
          tradeName: tenantRow.tradeName,
          businessType: tenantRow.businessType,
          industryPreset: tenantRow.industryPreset,
          subscriptionPlan: tenantRow.subscriptionPlan,
          taxRegistrationNumber: tenantRow.taxRegistrationNumber,
          salesTaxNumber: tenantRow.salesTaxNumber,
          partnerConnectionInviteCode: tenantRow.partnerConnectionInviteCode,
          workflowRulesConfig: tenantRow.workflowRulesConfig,
        };
      }
      if (brandRow) {
        brand = {
          displayBrandName: brandRow.displayBrandName,
          primaryLogoUrl: brandRow.primaryLogoUrl,
          secondaryLogoUrl: brandRow.secondaryLogoUrl,
          themePrimaryHex: brandRow.themePrimaryHex,
          themeSecondaryHex: brandRow.themeSecondaryHex,
          customDomain: brandRow.customDomain,
          qrStoreInviteCode: brandRow.qrStoreInviteCode,
          defaultLocale: brandRow.defaultLocale,
          enablePosCounter: brandRow.enablePosCounter,
          enableOrderTakerSfa: brandRow.enableOrderTakerSfa,
          enableB2bRetailerPortal: brandRow.enableB2bRetailerPortal,
          enableB2cEndUserPortal: brandRow.enableB2cEndUserPortal,
          enableCompanyDepotHub: brandRow.enableCompanyDepotHub,
          receiptHeaderText: brandRow.receiptHeaderText,
          receiptFooterText: brandRow.receiptFooterText,
          invoiceTermsText: brandRow.invoiceTermsText,
        };
      }
      branches = branchRows.map((b) => ({
        id: b.id,
        branchCode: b.branchCode,
        branchName: b.branchName,
        city: b.city,
        address: b.address,
        phone: b.phone,
        isHeadOffice: b.isHeadOffice,
        isActive: b.isActive,
      }));
      divisions = divisionRows.map((d) => ({
        id: d.id,
        divisionCode: d.divisionCode,
        divisionName: d.divisionName,
        description: d.description,
        isActive: d.isActive,
      }));
    }

    return {
      permissions: { canWhiteLabel, canManageAnnouncements },
      profile: {
        userId: userRow.id,
        fullName: userRow.fullName,
        phone: userRow.phone,
        email: userRow.email,
        preferredLocale: userRow.preferredLocale,
        avatarUrl: userRow.avatarUrl,
        roleType: session.roleType,
        employeeCode: session.employeeCode,
      },
      mySessions: myTokens.map((t) => ({
        id: t.id,
        userId: t.globalUserId,
        userName: userRow.fullName,
        userPhone: userRow.phone,
        roleType: session.roleType,
        deviceName: t.deviceName,
        ipAddress: t.ipAddress,
        isRevoked: t.isRevoked,
        expiresAt: t.expiresAt.toISOString(),
        createdAt: t.createdAt.toISOString(),
        isCurrentUser: true,
      })),
      company,
      brand,
      branches,
      divisions,
    };
  });
}
