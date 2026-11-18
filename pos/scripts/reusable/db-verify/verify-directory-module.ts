import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { closeDatabaseConnection, db, withTenantContext } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { customers, routeBeats } from "@/db/schema/06-customer-schemes-sales";
import { hashSecret } from "@/lib/auth/password";
import { ROLE_DEFAULT_PERMISSIONS } from "@/lib/auth/permissions-catalog";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { buildBrandThemeSummary } from "@/lib/auth/session-queries";
import {
  createDirectConsumer,
  createRouteBeat,
  updateDirectConsumer,
} from "@/lib/company/directory/directory-consumers-beats-mutations";
import { listConsumersDirectoryData, listTradeDirectoryData } from "@/lib/company/directory/directory-queries";
import { createTradeAccount, updateTradeAccount } from "@/lib/company/directory/directory-trade-mutations";

const META = { ipAddress: "127.0.0.1", deviceInfo: "verify-directory-module" };

function makeSession(p: {
  userId: string;
  fullName: string;
  tenantId: string;
  tenantSlug: string;
  tradeName: string;
  branchId: string;
  roleType: HydratedSessionPayload["roleType"];
  permissions: string[];
}): HydratedSessionPayload {
  return {
    userId: p.userId,
    fullName: p.fullName,
    roleType: p.roleType,
    permissions: p.permissions,
    membershipId: p.userId,
    email: null,
    phone: "+923999000111",
    isPlatformSuperAdmin: false,
    activeTenantId: p.tenantId,
    activeTenantSlug: p.tenantSlug,
    activeTenantTradeName: p.tradeName,
    activeBranchId: p.branchId,
    activeBranchName: "Head Office",
    employeeCode: null,
    linkedCustomerId: null,
    linkedSupplierId: null,
    orderScope: "ANY_CUSTOMER",
    homeRoute: "/company/retailers",
    brandConfig: buildBrandThemeSummary(null, p.tradeName),
    availableTenants: [],
  };
}

async function expectCode(fn: () => Promise<unknown>, expectedCode: string): Promise<void> {
  let caught: unknown = null;
  try {
    await fn();
  } catch (err) {
    caught = err;
  }
  const actual =
    caught !== null && typeof caught === "object" && "code" in caught
      ? (caught as { code?: string }).code
      : String(caught);
  assert.equal(actual, expectedCode, `Expected "${expectedCode}", got "${String(actual)}"`);
}

async function runDirectoryVerification(): Promise<void> {
  const tag = randomBytes(3).toString("hex").toLowerCase();
  const tenantIds: string[] = [];
  const userIds: string[] = [];

  async function cleanup(): Promise<void> {
    await Promise.all(
      tenantIds.map((tid) =>
        withTenantContext(tid, async (tx) => {
          await tx.delete(customers).where(eq(customers.tenantId, tid));
          await tx.delete(routeBeats).where(eq(routeBeats.tenantId, tid));
          await tx.delete(immutableAuditLogs).where(eq(immutableAuditLogs.tenantId, tid));
        })
      )
    );
    if (tenantIds.length > 0) await db.delete(tenants).where(inArray(tenants.id, tenantIds));
    if (userIds.length > 0) await db.delete(globalUsers).where(inArray(globalUsers.id, userIds));
    await closeDatabaseConnection();
  }

  let runError: unknown = null;
  try {
    const [alpha, rival] = await db
      .insert(tenants)
      .values([
        {
          slug: `dir-a-${tag}`,
          legalName: `Dir Alpha ${tag}`,
          tradeName: `Dir Alpha ${tag}`,
          businessType: "DISTRIBUTOR",
          partnerConnectionInviteCode: `DA-${tag.toUpperCase()}`,
        },
        {
          slug: `dir-r-${tag}`,
          legalName: `Dir Rival ${tag}`,
          tradeName: `Dir Rival ${tag}`,
          businessType: "DISTRIBUTOR",
          partnerConnectionInviteCode: `DR-${tag.toUpperCase()}`,
        },
      ])
      .returning();
    tenantIds.push(alpha.id, rival.id);

    const [owner, rivalOwner] = await db
      .insert(globalUsers)
      .values([
        { phone: `+923711${tag}`, fullName: "Dir Owner", passwordHash: hashSecret("Pass@123!") },
        { phone: `+923712${tag}`, fullName: "Dir Rival", passwordHash: hashSecret("Pass@123!") },
      ])
      .returning();
    userIds.push(owner.id, rivalOwner.id);

    const [[brA], [brR]] = await Promise.all([
      db.insert(tenantBranches).values({ tenantId: alpha.id, branchCode: "HO-A", branchName: "Alpha HO", city: "Lahore", isHeadOffice: true }).returning(),
      db.insert(tenantBranches).values({ tenantId: rival.id, branchCode: "HO-R", branchName: "Rival HO", city: "Karachi", isHeadOffice: true }).returning(),
    ]);

    await db.insert(tenantMemberships).values([
      { tenantId: alpha.id, globalUserId: owner.id, branchId: brA.id, roleType: "OWNER_CEO", isActive: true },
      { tenantId: rival.id, globalUserId: rivalOwner.id, branchId: brR.id, roleType: "OWNER_CEO", isActive: true },
    ]);

    const ownerSession = makeSession({
      userId: owner.id,
      fullName: owner.fullName,
      tenantId: alpha.id,
      tenantSlug: alpha.slug,
      tradeName: alpha.tradeName,
      branchId: brA.id,
      roleType: "OWNER_CEO",
      permissions: [...ROLE_DEFAULT_PERMISSIONS.OWNER_CEO],
    });

    // 1. Create Route Beat
    const beat = await createRouteBeat(ownerSession, {
      branchId: brA.id,
      beatCode: `BT-${tag.toUpperCase()}`,
      beatName: "Liberty Market Beat",
      cityOrZone: "Lahore",
      scheduledDayOfWeek: "MONDAY",
    }, META);
    assert.equal(beat.beatName, "Liberty Market Beat");

    // 2. Create B2B Trade Account + Portal Login + Strict Tier Validation + Duplicate Check
    await expectCode(
      () => createTradeAccount(ownerSession, { shopOrBuyerName: "Bad Tier", phone: `+923721${tag}`, buyerTier: "END_USER_MRP" }, META),
      "VALIDATION_ERROR"
    );

    const tradeAcc = await createTradeAccount(ownerSession, {
      customerCode: `TRD-${tag.toUpperCase()}`,
      shopOrBuyerName: "Al-Noor Wholesalers",
      ownerContactName: "Noor Ahmed",
      phone: `+923722${tag}`,
      buyerTier: "WHOLESALER",
      channelType: "WHOLESALE_SUB_DIST",
      assignedRouteBeatId: beat.id,
      creditLimitAmount: "150000.00",
      createPortalLogin: true,
      portalPassword: "BuyerPass#1",
    }, META);
    assert.equal(tradeAcc.buyerTier, "WHOLESALER");
    assert.equal(tradeAcc.hasPortalLogin, true);
    assert.equal(tradeAcc.assignedRouteBeatId, beat.id);

    await expectCode(
      () => createTradeAccount(ownerSession, { customerCode: `TRD-${tag.toUpperCase()}`, shopOrBuyerName: "Dup", phone: `+923723${tag}` }, META),
      "DUPLICATE_RECORD"
    );

    const updatedTrade = await updateTradeAccount(ownerSession, { id: tradeAcc.id, creditLimitAmount: "200000.00" }, META);
    assert.equal(updatedTrade.creditLimitAmount, "200000.00");

    // 3. Create B2C Direct Consumer + Strict Tier Check + Update
    await expectCode(
      () => createDirectConsumer(ownerSession, { fullName: "Bad B2C", phone: `+923731${tag}`, buyerTier: "WHOLESALER" }, META),
      "VALIDATION_ERROR"
    );

    const consumer = await createDirectConsumer(ownerSession, {
      fullName: "Sara Khan",
      phone: `+923732${tag}`,
      buyerTier: "VIP_MEMBER",
      address: "Model Town, Lahore",
      loyaltyPointsBalance: 120,
      createPortalLogin: true,
      portalPassword: "Consumer#1",
    }, META);
    assert.equal(consumer.buyerTier, "VIP_MEMBER");
    assert.equal(consumer.hasPortalLogin, true);
    assert.equal(consumer.loyaltyPointsBalance, 120);

    const updatedConsumer = await updateDirectConsumer(ownerSession, { id: consumer.id, loyaltyPointsBalance: 250 }, META);
    assert.equal(updatedConsumer.loyaltyPointsBalance, 250);

    // 4. Verify Queries + Audit Logs + Cross-Tenant Postgres RLS Isolation
    const [tradeList, consumerList] = await Promise.all([
      listTradeDirectoryData(ownerSession),
      listConsumersDirectoryData(ownerSession),
    ]);
    assert.equal(tradeList.accounts.length, 1);
    assert.equal(consumerList.consumers.length, 1);

    const auditCount = await withTenantContext(alpha.id, async (tx) => {
      const rows = await tx.select({ id: immutableAuditLogs.id }).from(immutableAuditLogs).where(eq(immutableAuditLogs.tenantId, alpha.id));
      return rows.length;
    });
    assert(auditCount >= 5, "Directory mutations must write immutable audit logs");

    const leaked = await withTenantContext(rival.id, async (tx) => {
      await tx.execute(sql.raw("SET LOCAL ROLE authenticated"));
      const [custs, bts, logs] = await Promise.all([
        tx.select().from(customers).where(eq(customers.tenantId, alpha.id)),
        tx.select().from(routeBeats).where(eq(routeBeats.tenantId, alpha.id)),
        tx.select().from(immutableAuditLogs).where(eq(immutableAuditLogs.tenantId, alpha.id)),
      ]);
      return custs.length + bts.length + logs.length;
    });
    assert.equal(leaked, 0, "Rival tenant leaked Alpha directory/RLS data!");

    // Track provisioned portal globalUsers for cleanup
    const extraUsers = await db.select({ id: globalUsers.id }).from(globalUsers).where(inArray(globalUsers.phone, [`+923722${tag}`, `+923732${tag}`]));
    for (const u of extraUsers) userIds.push(u.id);

    console.log("DIRECTORY_MODULE_VERIFIED");
  } catch (err) {
    runError = err;
  }
  await cleanup();
  if (runError) {
    console.error("[Directory Verification Failed]", runError);
    process.exit(1);
  }
}

void runDirectoryVerification();
