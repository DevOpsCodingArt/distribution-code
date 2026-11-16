import { and, eq } from "drizzle-orm";
import { closeDatabaseConnection, db, withTenantContext } from "../../../db";
import {
  customers,
  globalUsers,
  tenantBranches,
  tenantBrandConfigs,
  tenantMemberships,
  tenants,
} from "../../../db/schema";
import { hashSecret } from "../../../lib/auth/password";
import type { PersonaRoleType } from "../../../lib/auth/permissions-catalog";
import {
  ensurePermissionCatalog,
  seedDefaultPermissionGroupsForTenant,
} from "../../../lib/auth/rbac";
import { seedDemoNotificationsAndTicker } from "./seed-demo-notifications";

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || "DemoPass#2026";

interface SeedUserSpec {
  email: string;
  phone: string;
  fullName: string;
  roleType: PersonaRoleType;
  employeeCode: string | null;
  groupName?: string;
  isPlatformSuperAdmin?: boolean;
  customerKey?: "B2B" | "B2C";
}

const SEED_USERS: readonly SeedUserSpec[] = [
  {
    email: "superadmin@nexapos.test",
    phone: "+923000000001",
    fullName: "Tariq Mahmood (Super Admin)",
    roleType: "SAAS_SUPER_ADMIN",
    employeeCode: "EMP-SA-01",
    isPlatformSuperAdmin: true,
  },
  {
    email: "owner@almeezan.test",
    phone: "+923000000002",
    fullName: "Haji Abdul Rauf (Owner CEO)",
    roleType: "OWNER_CEO",
    employeeCode: "EMP-CEO-01",
    groupName: "Owner Full Access",
  },
  {
    email: "ops@almeezan.test",
    phone: "+923000000003",
    fullName: "Bilal Ahmed (Operations Manager)",
    roleType: "OPERATIONS_MANAGER",
    employeeCode: "EMP-OPS-01",
  },
  {
    email: "pos@almeezan.test",
    phone: "+923000000004",
    fullName: "Usman Raza (POS Cashier)",
    roleType: "BILLING_OPERATOR_POS",
    employeeCode: "EMP-POS-01",
    groupName: "POS Counter Billing",
  },
  {
    email: "sfa@almeezan.test",
    phone: "+923000000005",
    fullName: "Hamza Siddiqui (Order Taker SFA)",
    roleType: "ORDER_TAKER_SFA",
    employeeCode: "EMP-SFA-01",
    groupName: "Field Order Taker (Any Customer)",
  },
  {
    email: "warehouse@almeezan.test",
    phone: "+923000000006",
    fullName: "Zain Ul Abideen (Warehouse Manager)",
    roleType: "WAREHOUSE_MANAGER",
    employeeCode: "EMP-WH-01",
  },
  {
    email: "driver@almeezan.test",
    phone: "+923000000007",
    fullName: "Imran Khan (Delivery Driver)",
    roleType: "DELIVERY_DRIVER",
    employeeCode: "EMP-DRV-01",
  },
  {
    email: "cashier@almeezan.test",
    phone: "+923000000008",
    fullName: "Salman Qureshi (Finance Cashier)",
    roleType: "FINANCE_CASHIER",
    employeeCode: "EMP-FIN-01",
  },
  {
    email: "principal@almeezan.test",
    phone: "+923000000009",
    fullName: "Farhan Malik (Principal Depot Rep)",
    roleType: "SUPPLIER_PRINCIPAL_REP",
    employeeCode: "EMP-SUP-01",
  },
  {
    email: "retailer@almeezan.test",
    phone: "+923000000010",
    fullName: "Nadeem Kirana Store (B2B Buyer)",
    roleType: "B2B_RETAILER_BUYER",
    employeeCode: "EMP-B2B-01",
    groupName: "B2B Self-Order Buyer (Self Only)",
    customerKey: "B2B",
  },
  {
    email: "shopper@almeezan.test",
    phone: "+923000000011",
    fullName: "Ayesha Noor (End-User Shopper)",
    roleType: "B2C_END_USER_BUYER",
    employeeCode: null,
    groupName: "B2C End-User Shopper (MRP Only)",
    customerKey: "B2C",
  },
  {
    email: "procurement@almeezan.test",
    phone: "+923000000012",
    fullName: "Kamran Aslam (Procurement Officer)",
    roleType: "PROCUREMENT_OFFICER",
    employeeCode: "EMP-PRO-01",
  },
  {
    email: "vansales@almeezan.test",
    phone: "+923000000013",
    fullName: "Waqas Javed (Van Salesman)",
    roleType: "VAN_SALESMAN",
    employeeCode: "EMP-VAN-01",
  },
  {
    email: "claims@almeezan.test",
    phone: "+923000000014",
    fullName: "Sajid Hussain (Claims Inspector)",
    roleType: "CLAIMS_INSPECTOR",
    employeeCode: "EMP-CLM-01",
  },
];

async function upsertGlobalUser(
  spec: SeedUserSpec,
  passwordHash: string
): Promise<string> {
  const [existing] = await db
    .select({ id: globalUsers.id })
    .from(globalUsers)
    .where(eq(globalUsers.email, spec.email))
    .limit(1);

  if (existing) {
    return existing.id;
  }

  const [created] = await db
    .insert(globalUsers)
    .values({
      email: spec.email,
      phone: spec.phone,
      passwordHash,
      fullName: spec.fullName,
      isPlatformSuperAdmin: Boolean(spec.isPlatformSuperAdmin),
      isActive: true,
    })
    .returning({ id: globalUsers.id });

  return created.id;
}

/**
 * Reusable Seed Script (`pos/scripts/reusable/seed/seed-initial-tenant.ts`)
 * Seeds the Al-Meezan Traders tenant, permission catalog, default RBAC groups,
 * B2B/B2C linked customers, and multi-role login accounts (`DemoPass#2026`).
 */
export async function seedInitialTenant(): Promise<void> {
  const slugToPermissionId = await ensurePermissionCatalog(db);

  let [tenant] = await db
    .select({ id: tenants.id, slug: tenants.slug, tradeName: tenants.tradeName })
    .from(tenants)
    .where(eq(tenants.slug, "al-meezan"))
    .limit(1);

  if (!tenant) {
    const [inserted] = await db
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
      .returning({
        id: tenants.id,
        slug: tenants.slug,
        tradeName: tenants.tradeName,
      });
    tenant = inserted;
  }

  const passwordHash = hashSecret(DEMO_PASSWORD);
  const userIdsByEmail = new Map<string, string>();
  for (const spec of SEED_USERS) {
    userIdsByEmail.set(spec.email, await upsertGlobalUser(spec, passwordHash));
  }

  await withTenantContext(tenant.id, async (tx) => {
    const [existingBrand] = await tx
      .select({ id: tenantBrandConfigs.id })
      .from(tenantBrandConfigs)
      .where(eq(tenantBrandConfigs.tenantId, tenant.id))
      .limit(1);

    if (!existingBrand) {
      await tx.insert(tenantBrandConfigs).values({
        tenantId: tenant.id,
        displayBrandName: "Al-Meezan Traders",
        themePrimaryHex: "#1E3A8A",
        themeSecondaryHex: "#1E293B",
        qrStoreInviteCode: "QR-ALMEEZAN-01",
        receiptHeaderText: "Al-Meezan Traders — Wholesale & Cash Counter",
        receiptFooterText: "Thank you for your business. Verified FEFO Stock.",
      });
    }

    let [headBranch] = await tx
      .select({ id: tenantBranches.id })
      .from(tenantBranches)
      .where(
        and(
          eq(tenantBranches.tenantId, tenant.id),
          eq(tenantBranches.branchCode, "LHR-HO-01")
        )
      )
      .limit(1);

    if (!headBranch) {
      const [insertedBranch] = await tx
        .insert(tenantBranches)
        .values({
          tenantId: tenant.id,
          branchCode: "LHR-HO-01",
          branchName: "Main Wholesale Depot & Cash Counter (East Market)",
          city: "Lahore",
          isHeadOffice: true,
        })
        .returning({ id: tenantBranches.id });
      headBranch = insertedBranch;
    }

    const groupMap = await seedDefaultPermissionGroupsForTenant(
      tx,
      tenant.id,
      slugToPermissionId
    );

    const customerIds: Record<"B2B" | "B2C", string> = { B2B: "", B2C: "" };
    const customerDefs: Array<{
      key: "B2B" | "B2C";
      code: string;
      name: string;
      phone: string;
      tier: "BUSINESS_RETAILER" | "END_USER_MRP";
    }> = [
      {
        key: "B2B",
        code: "CUST-B2B-001",
        name: "Nadeem Kirana Store",
        phone: "+923000000010",
        tier: "BUSINESS_RETAILER",
      },
      {
        key: "B2C",
        code: "CUST-B2C-001",
        name: "Ayesha Noor (Walk-In / Online MRP)",
        phone: "+923000000011",
        tier: "END_USER_MRP",
      },
    ];

    for (const def of customerDefs) {
      const [existingCustomer] = await tx
        .select({ id: customers.id })
        .from(customers)
        .where(
          and(
            eq(customers.tenantId, tenant.id),
            eq(customers.customerCode, def.code)
          )
        )
        .limit(1);

      if (existingCustomer) {
        customerIds[def.key] = existingCustomer.id;
      } else {
        const [createdCustomer] = await tx
          .insert(customers)
          .values({
            tenantId: tenant.id,
            customerCode: def.code,
            shopOrBuyerName: def.name,
            phone: def.phone,
            buyerTier: def.tier,
            allowCreditBilling: def.key === "B2B",
          })
          .returning({ id: customers.id });
        customerIds[def.key] = createdCustomer.id;
      }
    }

    for (const spec of SEED_USERS) {
      const globalUserId = userIdsByEmail.get(spec.email);
      if (!globalUserId) {
        continue;
      }

      const [existingMembership] = await tx
        .select({ id: tenantMemberships.id })
        .from(tenantMemberships)
        .where(
          and(
            eq(tenantMemberships.tenantId, tenant.id),
            eq(tenantMemberships.globalUserId, globalUserId)
          )
        )
        .limit(1);

      if (!existingMembership) {
        await tx.insert(tenantMemberships).values({
          tenantId: tenant.id,
          globalUserId,
          branchId: headBranch.id,
          roleType: spec.roleType,
          permissionGroupId: spec.groupName
            ? (groupMap.get(spec.groupName) ?? null)
            : null,
          employeeCode: spec.employeeCode,
          linkedCustomerId: spec.customerKey
            ? customerIds[spec.customerKey]
            : null,
          isActive: true,
        });
      }
    }
  });

  const ownerUserId = userIdsByEmail.get("owner@almeezan.test");
  const retailerUserId = userIdsByEmail.get("retailer@almeezan.test");
  const [b2bCustomerRow] = await withTenantContext(tenant.id, (tx) =>
    tx
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          eq(customers.tenantId, tenant.id),
          eq(customers.customerCode, "CUST-B2B-001")
        )
      )
      .limit(1)
  );
  if (ownerUserId && retailerUserId && b2bCustomerRow) {
    await seedDemoNotificationsAndTicker({
      tenantId: tenant.id,
      ownerUserId,
      retailerUserId,
      retailerCustomerId: b2bCustomerRow.id,
    });
  }

  console.log(
    `Seeded tenant '${tenant.tradeName}' (${tenant.id}) with ${SEED_USERS.length} multi-role login accounts.`
  );
}

const isDirectExecution =
  typeof process !== "undefined" &&
  process.argv[1]?.replace(/\\/g, "/").endsWith("seed-initial-tenant.ts");

if (isDirectExecution) {
  seedInitialTenant()
    .then(async () => {
      await closeDatabaseConnection();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error("Failed to seed initial tenant:", error);
      await closeDatabaseConnection();
      process.exit(1);
    });
}
