import { eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { tenantBrandConfigs, tenants } from "@/db/schema/01-tenant-and-network";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { evictTenantSessionCache } from "@/lib/auth/session-cache";
import { assertWhiteLabelAccess, sanitizeAdminMediaKey, writeAdminAudit } from "./admin-route-helpers";
import { brandingRulesSchema, validateAdminSchema } from "./admin-schemas";
import { type AdminAuditMeta, AdminDomainError } from "./admin-types";

export async function updateBrandingAndRules(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ updated: true }> {
  assertWhiteLabelAccess(session);
  const parsed = validateAdminSchema(brandingRulesSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const primaryLogo = sanitizeAdminMediaKey(session, v.primaryLogoUrl, "logos");
  const secondaryLogo = sanitizeAdminMediaKey(session, v.secondaryLogoUrl, "logos");

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [[existingTenant], [existingBrand]] = await Promise.all([
      tx.select().from(tenants).where(eq(tenants.id, session.activeTenantId)).limit(1),
      tx.select().from(tenantBrandConfigs).where(eq(tenantBrandConfigs.tenantId, session.activeTenantId)).limit(1),
    ]);
    if (!existingTenant) throw new AdminDomainError("NOT_FOUND", "Organization not found.", 404);

    await tx
      .update(tenants)
      .set({ workflowRulesConfig: v.workflowRulesConfig, updatedAt: new Date() })
      .where(eq(tenants.id, session.activeTenantId));

    const brandPatch = {
      displayBrandName: v.displayBrandName,
      primaryLogoUrl: primaryLogo,
      secondaryLogoUrl: secondaryLogo,
      themePrimaryHex: v.themePrimaryHex,
      themeSecondaryHex: v.themeSecondaryHex,
      customDomain: v.customDomain,
      defaultLocale: v.defaultLocale,
      enablePosCounter: v.enablePosCounter,
      enableOrderTakerSfa: v.enableOrderTakerSfa,
      enableB2bRetailerPortal: v.enableB2bRetailerPortal,
      enableB2cEndUserPortal: v.enableB2cEndUserPortal,
      enableCompanyDepotHub: v.enableCompanyDepotHub,
      receiptHeaderText: v.receiptHeaderText,
      receiptFooterText: v.receiptFooterText,
      invoiceTermsText: v.invoiceTermsText,
      updatedAt: new Date(),
    };

    if (existingBrand) {
      await tx.update(tenantBrandConfigs).set(brandPatch).where(eq(tenantBrandConfigs.id, existingBrand.id));
    } else {
      await tx.insert(tenantBrandConfigs).values({
        tenantId: session.activeTenantId,
        qrStoreInviteCode: `QR-${existingTenant.partnerConnectionInviteCode}`,
        ...brandPatch,
      });
    }

    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "settings",
      actionType: "UPDATE_BRANDING_AND_RULES",
      entityTable: "tenant_brand_configs",
      entityId: existingBrand?.id ?? session.activeTenantId,
      oldValues: {
        displayBrandName: existingBrand?.displayBrandName ?? null,
        themePrimaryHex: existingBrand?.themePrimaryHex ?? null,
        workflowRulesConfig: existingTenant.workflowRulesConfig,
      },
      newValues: {
        displayBrandName: v.displayBrandName,
        themePrimaryHex: v.themePrimaryHex,
        themeSecondaryHex: v.themeSecondaryHex,
        workflowRulesConfig: v.workflowRulesConfig,
      },
      meta,
    });

    evictTenantSessionCache(session.activeTenantId);
    return { updated: true };
  });
}
