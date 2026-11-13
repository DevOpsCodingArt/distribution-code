import { db } from "../../../db";
import {
  tenants,
  tenantBrandConfigs,
  tenantBranches,
} from "../../../db/schema";

/**
 * Reusable Seed Script (`pos/scripts/reusable/seed/seed-initial-tenant.ts`)
 * Seeds the initial Hybrid Distributor & POS Tenant ("Al-Meezan Traders")
 * with Sovereign Sapphire Ink (#1E3A8A) branding and Head Office branch.
 */
export async function seedInitialTenant(): Promise<void> {
  const [tenant] = await db
    .insert(tenants)
    .values({
      slug: "al-meezan",
      legalName: "Al-Meezan Wholesale & Distribution (Pvt) Ltd",
      tradeName: "Al-Meezan Traders",
      businessType: "HYBRID",
      industryPreset: "FMCG_PHARMA",
      subscriptionPlan: "FREE_STARTER",
      partnerConnectionInviteCode: "ALM-2026-PK",
    })
    .onConflictDoNothing()
    .returning();

  if (!tenant) {
    console.log("Tenant 'al-meezan' already exists. Skipping initial seed.");
    return;
  }

  await db.insert(tenantBrandConfigs).values({
    tenantId: tenant.id,
    displayBrandName: "Al-Meezan Traders",
    themePrimaryHex: "#1E3A8A",
    themeSecondaryHex: "#1E293B",
    qrStoreInviteCode: "QR-ALMEEZAN-01",
    defaultLocale: "en",
    receiptHeaderText: "Al-Meezan Traders — Wholesale & Cash Counter",
    receiptFooterText: "Thank you for your business. Verified FEFO Stock.",
  });

  await db.insert(tenantBranches).values({
    tenantId: tenant.id,
    branchCode: "LHR-HO-01",
    branchName: "Main Wholesale Depot & Cash Counter (East Market)",
    city: "Lahore",
    isHeadOffice: true,
  });

  console.log(`Seeded initial tenant: ${tenant.tradeName} (${tenant.id})`);
}
