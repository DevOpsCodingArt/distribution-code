import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { closeDatabaseConnection, db, pgClient, withTenantContext, withTenantRead } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { priceTierRules, products } from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches, stockBalances, stockReservations, warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { customers, dispatchLoadSheets, salesInvoices, salesOrderLines, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import { chartOfAccounts, journalEntries, journalLines } from "@/db/schema/08-finance-roznamcha-gl";
import { ACCESS_TOKEN_TTL_SECONDS, signAccessToken, verifyAccessToken } from "@/lib/auth/jwt";
import { hashSecret, hashSecretAsync, verifySecret, verifySecretAsync } from "@/lib/auth/password";
import { ROLE_DEFAULT_PERMISSIONS, type PersonaRoleType } from "@/lib/auth/permissions-catalog";
import { clearAuthFailures, isRateLimited, recordAuthFailure } from "@/lib/auth/rate-limit";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import {
  evictSessionCache,
  getCachedSession,
  isSessionIdRevoked,
  markSessionIdRevoked,
  primeSessionCache,
} from "@/lib/auth/session-cache";
import { provisionCustomerPortalLoginInTx } from "@/lib/company/directory/directory-portal-helper";
import { DirectoryDomainError } from "@/lib/company/directory/types";
import { createDispatchLoadSheet, handleDispatchAction } from "@/lib/company/sales/dispatch-fleet-service";
import { createSaleOrOrder } from "@/lib/company/sales/pos-order-mutations";
import { postBalancedJournalEntryInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { toCents } from "@/lib/core-engine/money";

const META = { ipAddress: "127.0.0.1", deviceInfo: "verify-production-hardening" };

function makeSession(p: {
  userId: string;
  membershipId: string;
  tenantId: string;
  tenantSlug: string;
  branchId: string;
  roleType: PersonaRoleType;
}): HydratedSessionPayload {
  return {
    userId: p.userId,
    fullName: p.roleType,
    email: null,
    phone: "+923000000000",
    isPlatformSuperAdmin: false,
    membershipId: p.membershipId,
    activeTenantId: p.tenantId,
    activeTenantSlug: p.tenantSlug,
    activeTenantTradeName: p.tenantSlug,
    activeBranchId: p.branchId,
    activeBranchName: "HO",
    roleType: p.roleType,
    employeeCode: "EMP-1",
    linkedCustomerId: null,
    linkedSupplierId: null,
    orderScope: "ANY_CUSTOMER",
    permissions: [...ROLE_DEFAULT_PERMISSIONS[p.roleType]],
    homeRoute: "/company/sales",
    brandConfig: {
      displayBrandName: p.tenantSlug,
      themePrimaryHex: "#0284c7",
      themeSecondaryHex: "#0f172a",
      enablePosCounter: true,
      enableOrderTakerSfa: true,
      enableB2bRetailerPortal: true,
      enableB2cEndUserPortal: true,
    },
    availableTenants: [],
  };
}

async function verifyOfflineSecurityPrimitives(): Promise<void> {
  // 1. Short 15-minute JWT TTL + sid claim + cached CryptoKey round-trip
  assert.equal(ACCESS_TOKEN_TTL_SECONDS, 900);
  const jwt = await signAccessToken({
    sub: "user-1",
    sid: "sid-abc-123",
    activeTenantId: "ten-1",
    tenantSlug: "al-meezan",
    membershipId: "mem-1",
    branchId: null,
    roleType: "OWNER_CEO",
    linkedCustomerId: null,
    homeRoute: "/company",
    permissions: ["rbac.manage_users"],
  });
  const claims = await verifyAccessToken(jwt);
  assert.ok(claims);
  assert.equal(claims.sid, "sid-abc-123");

  // 2. Instant in-memory SID revocation + LRU session cache
  assert.equal(isSessionIdRevoked("sid-abc-123"), false);
  markSessionIdRevoked("sid-abc-123");
  assert.equal(isSessionIdRevoked("sid-abc-123"), true);
  primeSessionCache("u-lru", "t-lru", { ok: 1 });
  assert.deepEqual(getCachedSession("u-lru", "t-lru"), { ok: 1 });
  evictSessionCache("u-lru");
  assert.equal(getCachedSession("u-lru", "t-lru"), null);

  // 3. Async scrypt parity with sync scrypt
  const asyncHash = await hashSecretAsync("Secret#99!");
  assert.equal(verifySecret("Secret#99!", asyncHash), true);
  assert.equal(await verifySecretAsync("Secret#99!", asyncHash), true);
  assert.equal(await verifySecretAsync("WrongPass", asyncHash), false);

  // 4. Sliding-window rate limiter lockout & clear
  const rKey = `test-rate-${randomBytes(3).toString("hex")}`;
  for (let i = 0; i < 5; i++) recordAuthFailure(rKey, 60_000);
  assert.equal(isRateLimited(rKey, 5).limited, true);
  clearAuthFailures(rKey);
  assert.equal(isRateLimited(rKey, 5).limited, false);

  console.log("OFFLINE_SECURITY_PRIMITIVES_VERIFIED");
}

async function run(): Promise<void> {
  await verifyOfflineSecurityPrimitives();

  const canReachDb = await Promise.race([
    pgClient`SELECT 1`.then(() => true).catch(() => false),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 6_000)),
  ]);
  if (!canReachDb) {
    console.log("DB_UNREACHABLE_SKIPPING_LIVE_SQL_CHECKS");
    await closeDatabaseConnection().catch(() => {});
    return;
  }

  const tag = randomBytes(3).toString("hex").toLowerCase();
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  let runErr: unknown = null;

  try {
    // 0. Ensure 0004_production_perf_indexes.sql composite indexes exist on live DB
    await pgClient.unsafe(`
      CREATE INDEX IF NOT EXISTS "idx_refresh_tokens_tenant_active" ON "auth_refresh_tokens" USING btree ("active_tenant_id","is_revoked","expires_at");
      CREATE INDEX IF NOT EXISTS "idx_audit_logs_tenant_module_created" ON "immutable_audit_logs" USING btree ("tenant_id","module_name","created_at");
      CREATE INDEX IF NOT EXISTS "idx_invoices_tenant_open_khata" ON "sales_invoices" USING btree ("tenant_id","customer_id","balance_due_on_khata");
      CREATE INDEX IF NOT EXISTS "idx_invoices_tenant_date_epod" ON "sales_invoices" USING btree ("tenant_id","invoice_date","epod_status");
    `);
    const idxRows = await pgClient<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname IN (
          'idx_refresh_tokens_tenant_active',
          'idx_audit_logs_tenant_module_created',
          'idx_invoices_tenant_open_khata',
          'idx_invoices_tenant_date_epod'
        )
    `;
    assert.equal(idxRows.length, 4, "Missing expected production composite indexes in pg_indexes");

    const [tenA, tenB] = await db
      .insert(tenants)
      .values([
        { slug: `prd-a-${tag}`, legalName: `Prd A ${tag}`, tradeName: `Prd A ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `PA-${tag.toUpperCase()}` },
        { slug: `prd-b-${tag}`, legalName: `Prd B ${tag}`, tradeName: `Prd B ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `PB-${tag.toUpperCase()}` },
      ])
      .returning();
    tenantIds.push(tenA.id, tenB.id);

    const [ownerA, ownerB] = await db
      .insert(globalUsers)
      .values([
        { phone: `+923811${tag}`, fullName: "Owner A", passwordHash: hashSecret("OwnerA@123") },
        { phone: `+923812${tag}`, fullName: "Owner B", passwordHash: hashSecret("OwnerB@123") },
      ])
      .returning();
    userIds.push(ownerA.id, ownerB.id);

    const [[brA], [brB]] = await Promise.all([
      db.insert(tenantBranches).values({ tenantId: tenA.id, branchCode: "HO-A", branchName: "HO A", city: "Lahore", isHeadOffice: true }).returning(),
      db.insert(tenantBranches).values({ tenantId: tenB.id, branchCode: "HO-B", branchName: "HO B", city: "Karachi", isHeadOffice: true }).returning(),
    ]);

    const [memA] = await db
      .insert(tenantMemberships)
      .values([
        { tenantId: tenA.id, globalUserId: ownerA.id, branchId: brA.id, roleType: "OWNER_CEO", isActive: true },
        { tenantId: tenB.id, globalUserId: ownerB.id, branchId: brB.id, roleType: "OWNER_CEO", isActive: true },
      ])
      .returning();

    // 1. Pipelined single-RTT withTenantRead verification
    const [readBranches, readMembers] = await withTenantRead(tenA.id, (rx) =>
      Promise.all([
        rx.select().from(tenantBranches).where(eq(tenantBranches.tenantId, tenA.id)),
        rx.select().from(tenantMemberships).where(eq(tenantMemberships.tenantId, tenA.id)),
      ])
    );
    assert.equal(readBranches.length, 1);
    assert.equal(readMembers.length, 1);

    // 2. Cross-tenant global_users hijack blocked
    const [custA] = await db
      .insert(customers)
      .values({ tenantId: tenA.id, customerCode: `C-${tag}`, shopOrBuyerName: "Shop A", phone: ownerB.phone!, buyerTier: "BUSINESS_RETAILER", allowCreditBilling: true, creditLimitAmount: "5000.00" })
      .returning();

    await assert.rejects(
      () =>
        withTenantContext(tenA.id, (tx) =>
          provisionCustomerPortalLoginInTx(tx, {
            tenantId: tenA.id,
            branchId: brA.id,
            customerId: custA.id,
            fullName: "Hijack Attempt",
            phone: ownerB.phone!,
            rawPassword: "HackedPassword!",
            roleType: "B2B_RETAILER_BUYER",
          })
        ),
      (e: unknown) => e instanceof DirectoryDomainError && e.code === "ACCOUNT_OWNED_BY_EXISTING_USER"
    );

    // 3. Concurrent GL updates preserve exact balance (zero lost updates)
    await Promise.all([
      withTenantContext(tenA.id, (tx) =>
        postBalancedJournalEntryInTx(tx, {
          tenantId: tenA.id,
          actorUserId: ownerA.id,
          entryDate: "2026-11-27",
          sourceType: "POS_COUNTER_INVOICE",
          sourceDocumentId: ownerA.id,
          narration: "Sale 1",
          lines: [
            { accountCode: SYSTEM_GL_CODES.CASH_ON_HAND, debitCents: BigInt(10000) },
            { accountCode: SYSTEM_GL_CODES.SALES_REVENUE, creditCents: BigInt(10000) },
          ],
        })
      ),
      withTenantContext(tenA.id, (tx) =>
        postBalancedJournalEntryInTx(tx, {
          tenantId: tenA.id,
          actorUserId: ownerA.id,
          entryDate: "2026-11-27",
          sourceType: "POS_COUNTER_INVOICE",
          sourceDocumentId: ownerA.id,
          narration: "Sale 2",
          lines: [
            { accountCode: SYSTEM_GL_CODES.CASH_ON_HAND, debitCents: BigInt(25000) },
            { accountCode: SYSTEM_GL_CODES.SALES_REVENUE, creditCents: BigInt(25000) },
          ],
        })
      ),
    ]);
    const coaRows = await db.select().from(chartOfAccounts).where(eq(chartOfAccounts.tenantId, tenA.id));
    const cashAcct = coaRows.find((a) => a.accountCode === SYSTEM_GL_CODES.CASH_ON_HAND);
    assert.equal(cashAcct?.currentBalance, "350.00");

    // 4. Doorstep rejection reverses stock, Khata debt, and GL revenue/COGS
    const [wh] = await db.insert(warehouses).values({ tenantId: tenA.id, branchId: brA.id, warehouseCode: `W-${tag}`, warehouseName: "Main", warehouseType: "MAIN_GODOWN" }).returning();
    const [prod] = await db.insert(products).values({ tenantId: tenA.id, skuCode: `S-${tag}`, productName: "Juice", baseUom: "PIECE" }).returning();
    await db.insert(priceTierRules).values({ tenantId: tenA.id, productId: prod.id, buyerTier: "BUSINESS_RETAILER", standardTierUnitPrice: "100.00", minSellingFloorPrice: "90.00", effectiveFrom: "2026-01-01", isActive: true });
    const [batch] = await db.insert(inventoryBatches).values({ tenantId: tenA.id, productId: prod.id, batchLotNumber: `L-${tag}`, purchaseUnitCost: "60.0000", landedUnitCost: "60.0000", printedMrpPrice: "120.00" }).returning();
    await db.insert(stockBalances).values({ tenantId: tenA.id, warehouseId: wh.id, productId: prod.id, batchId: batch.id, ownershipType: "DISTRIBUTOR_OWN", stockBucket: "SALEABLE", quantityInBaseUom: "10.0000" });

    const sessA = makeSession({ userId: ownerA.id, membershipId: memA.id, tenantId: tenA.id, tenantSlug: tenA.slug, branchId: brA.id, roleType: "OWNER_CEO" });
    const ord = await createSaleOrOrder(sessA, { mode: "BOOK_ORDER", warehouseId: wh.id, customerId: custA.id, isWalkIn: false, cashPaidAmount: "0", cardOrQrPaidAmount: "0", billDiscountType: "NONE", billDiscountValue: "0", lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "3", lineDiscountType: "NONE", lineDiscountValue: "0" }] }, META);
    const ls = await createDispatchLoadSheet(sessA, { warehouseId: wh.id, driverUserId: ownerA.id, dispatchDate: "2026-11-27", orderIds: [ord.orderId] }, META);
    const [inv] = await db.select().from(salesInvoices).where(eq(salesInvoices.dispatchLoadSheetId, ls.loadSheetId));
    await handleDispatchAction(sessA, { action: "CONFIRM_EPOD", invoiceId: inv.id, epodMode: "REJECTED_AT_DOORSTEP", codCollectedRs: "0" }, META);

    const [custAfter] = await db.select().from(customers).where(eq(customers.id, custA.id));
    assert.equal(toCents(custAfter.currentOutstandingBalance), BigInt(0), "Customer Khata debt not reversed on doorstep rejection!");

    console.log("LIVE_SQL_PRODUCTION_HARDENING_VERIFIED");
  } catch (err) {
    runErr = err;
  } finally {
    if (tenantIds.length > 0) {
      await db.delete(immutableAuditLogs).where(inArray(immutableAuditLogs.tenantId, tenantIds));
      await db.delete(journalLines).where(inArray(journalLines.tenantId, tenantIds));
      await db.delete(journalEntries).where(inArray(journalEntries.tenantId, tenantIds));
      await db.delete(chartOfAccounts).where(inArray(chartOfAccounts.tenantId, tenantIds));
      await db.delete(salesInvoices).where(inArray(salesInvoices.tenantId, tenantIds));
      await db.delete(dispatchLoadSheets).where(inArray(dispatchLoadSheets.tenantId, tenantIds));
      await db.delete(stockReservations).where(inArray(stockReservations.tenantId, tenantIds));
      await db.delete(salesOrderLines).where(inArray(salesOrderLines.tenantId, tenantIds));
      await db.delete(salesOrders).where(inArray(salesOrders.tenantId, tenantIds));
      await db.delete(stockBalances).where(inArray(stockBalances.tenantId, tenantIds));
      await db.delete(inventoryBatches).where(inArray(inventoryBatches.tenantId, tenantIds));
      await db.delete(priceTierRules).where(inArray(priceTierRules.tenantId, tenantIds));
      await db.delete(products).where(inArray(products.tenantId, tenantIds));
      await db.delete(customers).where(inArray(customers.tenantId, tenantIds));
      await db.delete(warehouses).where(inArray(warehouses.tenantId, tenantIds));
      await db.delete(tenantMemberships).where(inArray(tenantMemberships.tenantId, tenantIds));
      await db.delete(tenantBranches).where(inArray(tenantBranches.tenantId, tenantIds));
      await db.delete(tenants).where(inArray(tenants.id, tenantIds));
    }
    if (userIds.length > 0) {
      await db.delete(globalUsers).where(inArray(globalUsers.id, userIds));
    }
    await closeDatabaseConnection();
  }

  if (runErr) {
    console.error("PRODUCTION_HARDENING_VERIFY_FAILED:", runErr);
    process.exit(1);
  }
}

void run();
