import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { closeDatabaseConnection, db } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { immutableAuditLogs, makerCheckerApprovals } from "@/db/schema/02-rbac-and-security";
import { priceTierRules, products } from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches, stockBalances, stockReservations, warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { customers, salesOrderLines, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import { hashSecret } from "@/lib/auth/password";
import { PERMISSION_CATALOG, ROLE_DEFAULT_PERMISSIONS, type PersonaRoleType } from "@/lib/auth/permissions-catalog";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { AdminDomainError } from "@/lib/company/admin/admin-types";
import { exportAuditLogsCsv, getAuditLogsWorkspaceData } from "@/lib/company/admin/audit-service";
import { resolveMakerCheckerApproval } from "@/lib/company/admin/rbac-mutations";
import { getRbacWorkspaceData } from "@/lib/company/admin/rbac-queries";
import { writeStandaloneAuditSafe } from "@/lib/company/admin/standalone-audit";
import { createSaleOrOrder } from "@/lib/company/sales/pos-order-mutations";
import { SalesDomainError } from "@/lib/company/sales/sales-types";

const META = { ipAddress: "127.0.0.1", deviceInfo: "verify-rbac-audit-upgrade" };

function makeSession(p: {
  userId: string;
  membershipId: string;
  tenantId: string;
  tenantSlug: string;
  branchId: string;
  roleType: PersonaRoleType;
  permissions?: string[];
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
    activeBranchName: "Head Office",
    roleType: p.roleType,
    employeeCode: "EMP-1",
    linkedCustomerId: null,
    linkedSupplierId: null,
    orderScope: "ANY_CUSTOMER",
    permissions: p.permissions ?? [...ROLE_DEFAULT_PERMISSIONS[p.roleType]],
    homeRoute: "/company/rbac",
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

async function run(): Promise<void> {
  const tag = randomBytes(3).toString("hex").toLowerCase();
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  let runError: unknown = null;

  try {
    // 1. Verify 7 new granular permission slugs exist in catalog
    const slugs = new Set(PERMISSION_CATALOG.map((p) => p.slug));
    for (const s of [
      "pos.apply_discount",
      "sales.print_documents",
      "dispatch.create_load_sheet",
      "inventory.transfer_stock",
      "finance.manual_journal",
      "rbac.approve_requests",
      "audit.export_logs",
    ]) {
      assert.ok(slugs.has(s), `Missing catalog slug: ${s}`);
    }

    const [tenant] = await db
      .insert(tenants)
      .values({ slug: `rba-${tag}`, legalName: `RBA ${tag}`, tradeName: `RBA ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `RB-${tag.toUpperCase()}` })
      .returning();
    tenantIds.push(tenant.id);

    const [owner, mgr, cashier] = await db
      .insert(globalUsers)
      .values([
        { phone: `+923711${tag}`, fullName: "Owner CEO", passwordHash: hashSecret("Pass@123!") },
        { phone: `+923712${tag}`, fullName: "Ops Manager", passwordHash: hashSecret("Pass@123!") },
        { phone: `+923713${tag}`, fullName: "POS Cashier", passwordHash: hashSecret("Pass@123!") },
      ])
      .returning();
    userIds.push(owner.id, mgr.id, cashier.id);

    const [br] = await db
      .insert(tenantBranches)
      .values({ tenantId: tenant.id, branchCode: "HO", branchName: "Head Office", city: "Lahore", isHeadOffice: true })
      .returning();

    const [ownerMem, mgrMem, cashierMem] = await db
      .insert(tenantMemberships)
      .values([
        { tenantId: tenant.id, globalUserId: owner.id, branchId: br.id, roleType: "OWNER_CEO", isActive: true, managerOverridePinHash: hashSecret("9876") },
        { tenantId: tenant.id, globalUserId: mgr.id, branchId: br.id, roleType: "OPERATIONS_MANAGER", isActive: true },
        { tenantId: tenant.id, globalUserId: cashier.id, branchId: br.id, roleType: "BILLING_OPERATOR_POS", isActive: true },
      ])
      .returning();

    const [wh] = await db
      .insert(warehouses)
      .values({ tenantId: tenant.id, branchId: br.id, warehouseCode: `WH-${tag}`, warehouseName: "Main WH", warehouseType: "MAIN_GODOWN" })
      .returning();
    const [cust] = await db
      .insert(customers)
      .values({ tenantId: tenant.id, customerCode: `C-${tag}`, shopOrBuyerName: "Test Mart", phone: "+923001112233", buyerTier: "BUSINESS_RETAILER", allowCreditBilling: true, creditLimitAmount: "100.00" })
      .returning();
    const [prod] = await db
      .insert(products)
      .values({ tenantId: tenant.id, skuCode: `SKU-${tag}`, productName: "Test Cola", baseUom: "PIECE" })
      .returning();
    await db.insert(priceTierRules).values({
      tenantId: tenant.id,
      productId: prod.id,
      buyerTier: "BUSINESS_RETAILER",
      standardTierUnitPrice: "200.00",
      minSellingFloorPrice: "180.00",
      effectiveFrom: "2026-01-01",
      isActive: true,
    });
    const [batch] = await db
      .insert(inventoryBatches)
      .values({
        tenantId: tenant.id,
        productId: prod.id,
        batchLotNumber: `B-${tag}`,
        purchaseUnitCost: "110.0000",
        landedUnitCost: "120.0000",
        printedMrpPrice: "220.00",
      })
      .returning();
    const [saleableBal] = await db
      .insert(stockBalances)
      .values({ tenantId: tenant.id, warehouseId: wh.id, productId: prod.id, batchId: batch.id, ownershipType: "DISTRIBUTOR_OWN", stockBucket: "SALEABLE", quantityInBaseUom: "50.0000" })
      .returning();

    const ownerSession = makeSession({ userId: owner.id, membershipId: ownerMem.id, tenantId: tenant.id, tenantSlug: tenant.slug, branchId: br.id, roleType: "OWNER_CEO" });
    const approverOnlySession = makeSession({
      userId: mgr.id,
      membershipId: mgrMem.id,
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      branchId: br.id,
      roleType: "OPERATIONS_MANAGER",
      permissions: ["rbac.approve_requests", "account.manage_self"],
    });
    const noDiscountCashier = makeSession({
      userId: cashier.id,
      membershipId: cashierMem.id,
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      branchId: br.id,
      roleType: "BILLING_OPERATOR_POS",
      permissions: ROLE_DEFAULT_PERMISSIONS.BILLING_OPERATOR_POS.filter((p) => p !== "pos.apply_discount"),
    });

    // 2. Cashier without pos.apply_discount is blocked with DISCOUNT_FORBIDDEN
    await assert.rejects(
      () =>
        createSaleOrOrder(
          noDiscountCashier,
          {
            mode: "DESK_SALE",
            warehouseId: wh.id,
            customerId: cust.id,
            isWalkIn: false,
            cashPaidAmount: "190.00",
            cardOrQrPaidAmount: "0.00",
            billDiscountType: "FLAT_RS",
            billDiscountValue: "10.00",
            lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "1", lineDiscountType: "NONE", lineDiscountValue: "0" }],
          },
          META
        ),
      (err: unknown) => err instanceof SalesDomainError && err.code === "DISCOUNT_FORBIDDEN"
    );

    // 3. Approval-only manager can access getRbacWorkspaceData with canManageRbac=false
    const apprWs = await getRbacWorkspaceData(approverOnlySession);
    assert.equal(apprWs.permissions.canManageRbac, false);
    assert.equal(apprWs.permissions.canApproveRequests, true);

    // 4. Book credit-held order -> reject via RBAC queue -> order cancelled + stock released
    const held1 = await createSaleOrOrder(
      makeSession({ userId: cashier.id, membershipId: cashierMem.id, tenantId: tenant.id, tenantSlug: tenant.slug, branchId: br.id, roleType: "BILLING_OPERATOR_POS", permissions: ["orders.soft_lock"] }),
      {
        mode: "BOOK_ORDER",
        warehouseId: wh.id,
        customerId: cust.id,
        isWalkIn: false,
        cashPaidAmount: "0.00",
        cardOrQrPaidAmount: "0.00",
        billDiscountType: "NONE",
        billDiscountValue: "0",
        lines: [{ productId: prod.id, orderedUom: "PIECE", orderedQty: "2", lineDiscountType: "NONE", lineDiscountValue: "0" }],
      },
      META
    );
    assert.equal(held1.creditGateStatus, "HELD_LIMIT_EXCEEDED");
    const [pendingAppr1] = await db
      .select()
      .from(makerCheckerApprovals)
      .where(eq(makerCheckerApprovals.referenceEntityId, held1.orderId));
    assert.ok(pendingAppr1 && pendingAppr1.status === "PENDING");

    // Non-owner self-approval blocked
    const selfMakerSession = makeSession({
      userId: cashier.id,
      membershipId: cashierMem.id,
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      branchId: br.id,
      roleType: "BILLING_OPERATOR_POS",
      permissions: ["rbac.approve_requests"],
    });
    await assert.rejects(
      () => resolveMakerCheckerApproval(selfMakerSession, { approvalId: pendingAppr1.id, decision: "APPROVED", reason: "Self" }, META),
      (err: unknown) => err instanceof AdminDomainError && err.code === "SELF_APPROVAL_BLOCKED"
    );

    // Rejecting via approverOnlySession cancels order and returns 2 PCS back to SALEABLE (50.0000)
    await resolveMakerCheckerApproval(approverOnlySession, { approvalId: pendingAppr1.id, decision: "REJECTED", reason: "Over limit" }, META);
    const [ordAfterReject] = await db.select().from(salesOrders).where(eq(salesOrders.id, held1.orderId));
    assert.equal(ordAfterReject.fulfillmentStatus, "CANCELLED_OR_REJECTED");
    const [balAfterReject] = await db.select().from(stockBalances).where(eq(stockBalances.id, saleableBal.id));
    assert.equal(balAfterReject.quantityInBaseUom, "50.0000");

    // 5. Standalone audit helper + server-side filtering + CSV export + formula injection escaping
    await writeStandaloneAuditSafe({
      tenantId: tenant.id,
      actorUserId: owner.id,
      moduleName: "auth",
      actionType: "AUTH_LOGIN_FAILED",
      entityTable: "global_users",
      entityId: owner.id,
      newValues: { note: "test" },
      reason: "=SUM(A1:A2)",
      ipAddress: META.ipAddress,
      deviceInfo: META.deviceInfo,
    });
    const highRiskWs = await getAuditLogsWorkspaceData(ownerSession, { risk: "HIGH", page: 1, pageSize: 10 });
    assert.ok(highRiskWs.logs.length >= 1);
    assert.ok(highRiskWs.logs.every((l) => l.riskLevel === "HIGH"));
    const entityFiltered = await getAuditLogsWorkspaceData(ownerSession, { entityId: held1.orderId });
    assert.ok(entityFiltered.logs.every((l) => l.entityId === held1.orderId));
    const csv = await exportAuditLogsCsv(ownerSession, { module: "auth" });
    assert.ok(csv.includes("AUTH_LOGIN_FAILED"));
    assert.ok(csv.includes("'=SUM(A1:A2)"), "CSV formula injection guard failed!");

    console.log("RBAC_AUDIT_UPGRADE_VERIFIED");
  } catch (err) {
    runError = err;
  } finally {
    if (tenantIds.length > 0) {
      await db.delete(immutableAuditLogs).where(inArray(immutableAuditLogs.tenantId, tenantIds));
      await db.delete(makerCheckerApprovals).where(inArray(makerCheckerApprovals.tenantId, tenantIds));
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

  if (runError) {
    console.error("RBAC_AUDIT_UPGRADE_FAILED:", runError);
    process.exit(1);
  }
}

void run();
