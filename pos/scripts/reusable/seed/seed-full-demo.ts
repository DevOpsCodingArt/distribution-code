import { and, asc, eq, sql } from "drizzle-orm";
import { closeDatabaseConnection, db, withTenantContext } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { products } from "@/db/schema/03-catalog-uom-pricing";
import { customers, dispatchLoadSheets, salesInvoices, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import { journalLines, postDatedChequeVault } from "@/db/schema/08-finance-roznamcha-gl";
import { ROLE_DEFAULT_PERMISSIONS, type PersonaRoleType } from "@/lib/auth/permissions-catalog";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { seedDirectoryAndInventory } from "./seed-demo-directory-inventory";
import { seedSalesDispatchAndFinance } from "./seed-demo-sales-finance";
import { seedInitialTenant } from "./seed-initial-tenant";

function makeSession(params: {
  tenant: { id: string; slug: string; tradeName: string };
  branch: { id: string; branchName: string };
  user: { id: string; fullName: string; email: string; phone: string };
  membershipId: string;
  roleType: PersonaRoleType;
  employeeCode: string | null;
}): HydratedSessionPayload {
  return {
    userId: params.user.id,
    fullName: params.user.fullName,
    email: params.user.email,
    phone: params.user.phone,
    isPlatformSuperAdmin: false,
    membershipId: params.membershipId,
    activeTenantId: params.tenant.id,
    activeTenantSlug: params.tenant.slug,
    activeTenantTradeName: params.tenant.tradeName,
    activeBranchId: params.branch.id,
    activeBranchName: params.branch.branchName,
    roleType: params.roleType,
    employeeCode: params.employeeCode,
    linkedCustomerId: null,
    linkedSupplierId: null,
    orderScope: "ANY_CUSTOMER",
    permissions: [...ROLE_DEFAULT_PERMISSIONS[params.roleType]],
    homeRoute: "/company/sales",
    brandConfig: {
      displayBrandName: params.tenant.tradeName,
      themePrimaryHex: "#1E3A8A",
      themeSecondaryHex: "#1E293B",
      enablePosCounter: true,
      enableOrderTakerSfa: true,
      enableB2bRetailerPortal: true,
      enableB2cEndUserPortal: true,
    },
    availableTenants: [],
  };
}

async function runFullDemoSeed(): Promise<void> {
  await seedInitialTenant();

  const [tenant] = await db.select().from(tenants).where(eq(tenants.slug, "al-meezan")).limit(1);
  if (!tenant) throw new Error("Tenant al-meezan not found after seedInitialTenant().");

  const [branch] = await db.select().from(tenantBranches).where(eq(tenantBranches.tenantId, tenant.id)).orderBy(asc(tenantBranches.createdAt)).limit(1);
  if (!branch) throw new Error("Head office branch missing.");

  const members = await db
    .select({ mem: tenantMemberships, user: globalUsers })
    .from(tenantMemberships)
    .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
    .where(and(eq(tenantMemberships.tenantId, tenant.id), eq(tenantMemberships.isActive, true)));

  const byEmail = new Map<string, (typeof members)[number]>();
  const userByEmail = new Map<string, string>();
  for (const m of members) {
    if (m.user.email) {
      byEmail.set(m.user.email, m);
      userByEmail.set(m.user.email, m.user.id);
    }
  }
  const owner = byEmail.get("owner@almeezan.test");
  const van = byEmail.get("vansales@almeezan.test");
  const driver = byEmail.get("driver@almeezan.test");
  if (!owner || !van || !driver) throw new Error("Core demo staff accounts missing.");

  const ownerSession = makeSession({ tenant, branch, user: { ...owner.user, email: owner.user.email ?? "owner@almeezan.test" }, membershipId: owner.mem.id, roleType: "OWNER_CEO", employeeCode: owner.mem.employeeCode });
  const vanSession = makeSession({ tenant, branch, user: { ...van.user, email: van.user.email ?? "vansales@almeezan.test" }, membershipId: van.mem.id, roleType: "VAN_SALESMAN", employeeCode: van.mem.employeeCode });

  const ctx = await seedDirectoryAndInventory(ownerSession, userByEmail, branch.id);
  const txOut = await seedSalesDispatchAndFinance({ ownerSession, vanSession, driverUserId: driver.user.id, vanUserId: van.user.id, ctx });

  const stats = await withTenantContext(tenant.id, async (tx) => {
    const [pCnt, cCnt, oCnt, iCnt, lCnt, pdcCnt, glSum] = await Promise.all([
      tx.select({ c: sql<number>`count(*)::int` }).from(products).where(eq(products.tenantId, tenant.id)),
      tx.select({ c: sql<number>`count(*)::int` }).from(customers).where(eq(customers.tenantId, tenant.id)),
      tx.select({ c: sql<number>`count(*)::int` }).from(salesOrders).where(eq(salesOrders.tenantId, tenant.id)),
      tx.select({ c: sql<number>`count(*)::int` }).from(salesInvoices).where(eq(salesInvoices.tenantId, tenant.id)),
      tx.select({ c: sql<number>`count(*)::int` }).from(dispatchLoadSheets).where(eq(dispatchLoadSheets.tenantId, tenant.id)),
      tx.select({ c: sql<number>`count(*)::int` }).from(postDatedChequeVault).where(eq(postDatedChequeVault.tenantId, tenant.id)),
      tx.select({
        dr: sql<string>`COALESCE(SUM(${journalLines.debitAmount}), 0)::text`,
        cr: sql<string>`COALESCE(SUM(${journalLines.creditAmount}), 0)::text`,
      }).from(journalLines).where(eq(journalLines.tenantId, tenant.id)),
    ]);
    return {
      products: pCnt[0]?.c ?? 0,
      customers: cCnt[0]?.c ?? 0,
      orders: oCnt[0]?.c ?? 0,
      invoices: iCnt[0]?.c ?? 0,
      loadSheets: lCnt[0]?.c ?? 0,
      pdcCheques: pdcCnt[0]?.c ?? 0,
      glDebit: glSum[0]?.dr ?? "0.00",
      glCredit: glSum[0]?.cr ?? "0.00",
    };
  });

  if (stats.glDebit !== stats.glCredit) {
    throw new Error(`GL imbalance detected: debit=${stats.glDebit} credit=${stats.glCredit}`);
  }

  console.log("FULL_DEMO_SEED_COMPLETED", JSON.stringify({
    tenant: tenant.slug,
    uploadedR2Images: ctx.uploadedMediaCount + txOut.uploadedMediaCount,
    seededTransactionsNow: txOut.seededTransactions,
    ...stats,
    demoPassword: process.env.SEED_DEMO_PASSWORD || "DemoPass#2026",
    managerOverridePin: "7492",
  }, null, 2));
}

void runFullDemoSeed()
  .then(async () => {
    await Promise.race([closeDatabaseConnection(), new Promise((r) => setTimeout(r, 2000))]);
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("[Full Demo Seed Failed]", err);
    await Promise.race([closeDatabaseConnection(), new Promise((r) => setTimeout(r, 2000))]);
    process.exit(1);
  });
