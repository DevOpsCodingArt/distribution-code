import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { closeDatabaseConnection, db, withTenantContext } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { suppliers } from "@/db/schema/05-supplier-procurement-grn";
import { customers, salesInvoices, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import {
  chartOfAccounts,
  collectionInvoiceAllocations,
  journalEntries,
  journalLines,
  paymentCollections,
  postDatedChequeVault,
  salesmanEodHandovers,
} from "@/db/schema/08-finance-roznamcha-gl";
import { hashSecret } from "@/lib/auth/password";
import { ROLE_DEFAULT_PERMISSIONS, type PersonaRoleType } from "@/lib/auth/permissions-catalog";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import {
  postManualJournalVoucher,
  recordOperationalExpense,
  submitEodCashHandover,
  transitionPdcCheque,
} from "@/lib/company/finance/finance-mutations";
import { getFinanceWorkspaceData } from "@/lib/company/finance/finance-queries";
import { FinanceDomainError } from "@/lib/company/finance/finance-types";
import {
  liftCustomerBounceLock,
  recordCustomerCollection,
  recordSupplierPayment,
} from "@/lib/company/finance/khata-mutations";
import { getKhataWorkspaceData, getPartyStatement } from "@/lib/company/finance/khata-queries";
import { confirmMediaUpload, presignMediaUpload } from "@/lib/storage/media-service";
import { deleteStoredObject, isS3StorageConfigured, resolveLocalUploadPath } from "@/lib/storage/s3-storage";

const META = { ipAddress: "127.0.0.1", deviceInfo: "verify-finance-and-khata" };
const WEBP_BYTES = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);

function makeSession(p: {
  userId: string;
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
    membershipId: p.userId,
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
    permissions: [...ROLE_DEFAULT_PERMISSIONS[p.roleType]],
    homeRoute: "/company/finance",
    brandConfig: {
      displayBrandName: p.tenantSlug,
      themePrimaryHex: "#2563EB",
      themeSecondaryHex: "#0F172A",
      enablePosCounter: true,
      enableOrderTakerSfa: true,
      enableB2bRetailerPortal: true,
      enableB2cEndUserPortal: true,
    },
    availableTenants: [],
  };
}

async function expectErrorCode(fn: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await fn();
    assert.fail(`Expected error code ${code} but succeeded.`);
  } catch (err) {
    const matches =
      (err instanceof FinanceDomainError && err.code === code) ||
      (err instanceof AuthError && err.code === code);
    assert.ok(matches, `Expected ${code}, got ${String(err)}`);
  }
}

async function uploadChequeScan(session: HydratedSessionPayload, createdKeys: string[]): Promise<string> {
  const pre = await presignMediaUpload(session, {
    category: "CHEQUE",
    mimeType: "image/webp",
    fileSizeBytes: WEBP_BYTES.length,
  });
  createdKeys.push(pre.objectKey);
  if (isS3StorageConfigured()) {
    const res = await fetch(pre.uploadUrl, { method: "PUT", body: WEBP_BYTES, headers: { "Content-Type": "image/webp" } });
    assert.ok(res.ok, `R2 PUT failed (${res.status})`);
  } else {
    const fp = resolveLocalUploadPath(pre.objectKey);
    await fs.mkdir(path.dirname(fp), { recursive: true });
    await fs.writeFile(fp, WEBP_BYTES);
  }
  const receipt = await confirmMediaUpload(session, { objectKey: pre.objectKey, confirmToken: pre.confirmToken }, META);
  return receipt.objectKey;
}

async function runVerification(): Promise<void> {
  const tag = randomBytes(3).toString("hex").toLowerCase();
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const mediaKeys: string[] = [];
  let runError: unknown = null;

  try {
    const [alpha, rival] = await db
      .insert(tenants)
      .values([
        { slug: `fin-a-${tag}`, legalName: `Fin Alpha ${tag}`, tradeName: `Fin Alpha ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `FA-${tag.toUpperCase()}` },
        { slug: `fin-r-${tag}`, legalName: `Fin Rival ${tag}`, tradeName: `Fin Rival ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `FR-${tag.toUpperCase()}` },
      ])
      .returning();
    tenantIds.push(alpha.id, rival.id);

    const [owner, cashier, driver] = await db
      .insert(globalUsers)
      .values([
        { phone: `+923811${tag}`, fullName: "Fin Owner", passwordHash: hashSecret("Pass@123!") },
        { phone: `+923812${tag}`, fullName: "Fin Cashier", passwordHash: hashSecret("Pass@123!") },
        { phone: `+923813${tag}`, fullName: "Fin Driver", passwordHash: hashSecret("Pass@123!") },
      ])
      .returning();
    userIds.push(owner.id, cashier.id, driver.id);

    const [[brA], [brR]] = await Promise.all([
      db.insert(tenantBranches).values({ tenantId: alpha.id, branchCode: "HO-A", branchName: "Alpha HO", city: "Lahore", isHeadOffice: true }).returning(),
      db.insert(tenantBranches).values({ tenantId: rival.id, branchCode: "HO-R", branchName: "Rival HO", city: "Karachi", isHeadOffice: true }).returning(),
    ]);

    const [whA] = await db
      .insert(warehouses)
      .values({ tenantId: alpha.id, branchId: brA.id, warehouseCode: `WH-${tag}`, warehouseName: "Main Depot", warehouseType: "MAIN_GODOWN" })
      .returning();

    await db.insert(tenantMemberships).values([
      { tenantId: alpha.id, globalUserId: owner.id, branchId: brA.id, roleType: "OWNER_CEO", isActive: true },
      { tenantId: alpha.id, globalUserId: cashier.id, branchId: brA.id, roleType: "FINANCE_CASHIER", isActive: true },
      { tenantId: alpha.id, globalUserId: driver.id, branchId: brA.id, roleType: "DELIVERY_DRIVER", isActive: true },
      { tenantId: rival.id, globalUserId: owner.id, branchId: brR.id, roleType: "OWNER_CEO", isActive: true },
    ]);

    const [cust] = await db
      .insert(customers)
      .values({
        tenantId: alpha.id,
        customerCode: `C-${tag}`,
        shopOrBuyerName: "Al-Madina Mart",
        phone: `+923701${tag}`,
        buyerTier: "BUSINESS_RETAILER",
        allowCreditBilling: true,
        allowChequePayment: true,
        creditLimitAmount: "100000.00",
        currentOutstandingBalance: "50000.00",
      })
      .returning();

    const [order] = await db
      .insert(salesOrders)
      .values({
        tenantId: alpha.id,
        warehouseId: whA.id,
        customerId: cust.id,
        orderNumber: `SO-${tag}`,
        orderChannel: "ORDER_TAKER_APP",
        appliedBuyerTier: "BUSINESS_RETAILER",
        bookedByUserId: owner.id,
        grossTotalAmount: "30000.00",
        netPayableAmount: "30000.00",
      })
      .returning();

    const todayIso = new Date().toISOString().slice(0, 10);
    const [inv] = await db
      .insert(salesInvoices)
      .values({
        tenantId: alpha.id,
        salesOrderId: order.id,
        customerId: cust.id,
        invoiceNumber: `INV-${tag}`,
        invoiceDate: todayIso,
        grossAmount: "30000.00",
        netPayableAmount: "30000.00",
        balanceDueOnKhata: "30000.00",
      })
      .returning();

    const [sup] = await db
      .insert(suppliers)
      .values({
        tenantId: alpha.id,
        supplierCode: `S-${tag}`,
        supplierName: "National Foods Dist",
        phone: `+923702${tag}`,
        currentPayableBalance: "40000.00",
      })
      .returning();

    const ownerSession = makeSession({ userId: owner.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "OWNER_CEO" });
    const cashierSession = makeSession({ userId: cashier.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "FINANCE_CASHIER" });
    const driverSession = makeSession({ userId: driver.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "DELIVERY_DRIVER" });
    const rivalSession = makeSession({ userId: owner.id, tenantId: rival.id, tenantSlug: rival.slug, branchId: brR.id, roleType: "OWNER_CEO" });

    // 1. Office Cash Collection -> reduces balance + FIFO invoice + GL 1001/1200
    const col1 = await recordCustomerCollection(ownerSession, { customerId: cust.id, paymentMode: "CASH", amountCollected: "10000.00", narration: "Counter cash" }, META);
    assert.equal(col1.verificationStatus, "VERIFIED_IN_CASHIER_SAFE");

    const [custAfter1] = await db.select().from(customers).where(eq(customers.id, cust.id));
    assert.equal(custAfter1.currentOutstandingBalance, "40000.00");

    const [invAfter1] = await db.select().from(salesInvoices).where(eq(salesInvoices.id, inv.id));
    assert.equal(invAfter1.balanceDueOnKhata, "20000.00");

    // 2. Field Driver Provisional Cash Collection -> does NOT hit Safe Cash until EOD handover
    const colField = await recordCustomerCollection(driverSession, { customerId: cust.id, paymentMode: "CASH", amountCollected: "15000.00", narration: "Van route cash" }, META);
    assert.equal(colField.verificationStatus, "PROVISIONAL_COLLECTED_IN_FIELD");

    const finBeforeEod = await getFinanceWorkspaceData(ownerSession);
    assert.equal(finBeforeEod.kpis.cashInSafeRs, "10000.00");
    assert.equal(finBeforeEod.staffPendingCash.length, 1);
    assert.equal(finBeforeEod.staffPendingCash[0].expectedCashRs, "15000.00");

    // 3. EOD Cash Handover with Rs. 500 shortage -> DR 1001 14500 + DR 1250 500 / CR 1200 15000
    const eod = await submitEodCashHandover(
      cashierSession,
      { fieldStaffUserId: driver.id, routeDate: todayIso, denominations: { "1000": 14, "500": 1 } },
      META
    );
    assert.equal(eod.shortageRs, "500.00");

    const [custAfterEod] = await db.select().from(customers).where(eq(customers.id, cust.id));
    assert.equal(custAfterEod.currentOutstandingBalance, "25000.00");

    await expectErrorCode(
      () => submitEodCashHandover(cashierSession, { fieldStaffUserId: driver.id, denominations: { "1000": 1 } }, META),
      "VALIDATION_ERROR"
    );

    // 4. PDC Cheque with private R2 scan -> vault does not reduce balance until MARK_CLEARED
    const scanKey = await uploadChequeScan(ownerSession, mediaKeys);
    const pdc1Col = await recordCustomerCollection(
      cashierSession,
      {
        customerId: cust.id,
        paymentMode: "CHEQUE_PDC",
        amountCollected: "5000.00",
        bankName: "Meezan Bank",
        chequeNumber: `CHQ1-${tag}`,
        chequeMaturityDate: todayIso,
        chequePhotoUrl: scanKey,
      },
      META
    );
    const [pdc1Row] = await db.select().from(postDatedChequeVault).where(eq(postDatedChequeVault.collectionId, pdc1Col.collectionId));
    assert.ok(pdc1Row);
    const [custAfterPdc1] = await db.select().from(customers).where(eq(customers.id, cust.id));
    assert.equal(custAfterPdc1.currentOutstandingBalance, "25000.00");

    await transitionPdcCheque(cashierSession, { chequeId: pdc1Row.id, action: "DEPOSIT_IN_BANK" }, META);
    const cleared = await transitionPdcCheque(cashierSession, { chequeId: pdc1Row.id, action: "MARK_CLEARED" }, META);
    assert.equal(cleared.status, "CLEARED");

    // 5. Second PDC Cheque -> MARK_BOUNCED with Rs. 1000 penalty -> Gate-Stop Freeze + Lift
    const pdc2Col = await recordCustomerCollection(
      cashierSession,
      {
        customerId: cust.id,
        paymentMode: "CHEQUE_PDC",
        amountCollected: "4000.00",
        bankName: "HBL",
        chequeNumber: `CHQ2-${tag}`,
        chequeMaturityDate: todayIso,
      },
      META
    );
    const [pdc2Row] = await db.select().from(postDatedChequeVault).where(eq(postDatedChequeVault.collectionId, pdc2Col.collectionId));
    assert.ok(pdc2Row);
    await transitionPdcCheque(cashierSession, { chequeId: pdc2Row.id, action: "DEPOSIT_IN_BANK" }, META);
    await transitionPdcCheque(
      cashierSession,
      { chequeId: pdc2Row.id, action: "MARK_BOUNCED", bounceReason: "Insufficient funds", bouncePenaltyRs: "1000.00" },
      META
    );

    const [custLocked] = await db.select().from(customers).where(eq(customers.id, cust.id));
    assert.equal(custLocked.hasChequeBounceLock, true);
    assert.equal(custLocked.currentOutstandingBalance, "21000.00");

    await liftCustomerBounceLock(ownerSession, cust.id, META);
    const [custUnlocked] = await db.select().from(customers).where(eq(customers.id, cust.id));
    assert.equal(custUnlocked.hasChequeBounceLock, false);

    // 6. Expense + Supplier Payout + Manual Journal + Balanced Trial Balance
    await recordOperationalExpense(cashierSession, { expenseCategory: "FUEL_ROUTE", paidFrom: "CASH", amountRs: "2500.00", narration: "Van diesel refill" }, META);
    const supPay = await recordSupplierPayment(cashierSession, { supplierId: sup.id, paymentMode: "CASH", amountPaid: "10000.00", narration: "Part GRN settlement" }, META);
    assert.equal(supPay.newPayableBalance, "30000.00");

    await postManualJournalVoucher(
      ownerSession,
      {
        narration: "Deposit safe cash to bank",
        lines: [
          { accountCode: "1010", debitRs: "5000.00", creditRs: "0.00" },
          { accountCode: "1001", debitRs: "0.00", creditRs: "5000.00" },
        ],
      },
      META
    );

    const finFinal = await getFinanceWorkspaceData(ownerSession);
    assert.equal(finFinal.trialBalance?.isBalanced, true);
    assert.equal(finFinal.kpis.cashInSafeRs, "7000.00"); // 10000 + 14500 - 2500 - 10000 - 5000
    assert.equal(finFinal.kpis.bankBalanceRs, "10000.00"); // 5000 PDC + 5000 JV

    const stmt = await getPartyStatement(ownerSession, "CUSTOMER", cust.id);
    assert.ok(stmt.lines.length >= 4);

    // 7. RBAC + Cross-Tenant RLS Isolation
    const driverKhata = await getKhataWorkspaceData(driverSession);
    assert.equal(driverKhata.permissions.canViewPayables, false);
    assert.equal(driverKhata.suppliers.length, 0);
    assert.equal(driverKhata.kpis.totalPayablesRs, null);
    await expectErrorCode(() => getFinanceWorkspaceData(driverSession), "FORBIDDEN");

    const cashierFin = await getFinanceWorkspaceData(cashierSession);
    assert.equal(cashierFin.permissions.canViewCoaAndGl, false);
    assert.equal(cashierFin.coa.length, 0);
    assert.equal(cashierFin.trialBalance, null);
    await expectErrorCode(
      () => postManualJournalVoucher(cashierSession, { narration: "Blocked JV", lines: [{ accountCode: "1010", debitRs: "10", creditRs: "0" }, { accountCode: "1001", debitRs: "0", creditRs: "10" }] }, META),
      "FORBIDDEN"
    );

    await expectErrorCode(() => getPartyStatement(rivalSession, "CUSTOMER", cust.id), "NOT_FOUND");
    const rivalKhata = await getKhataWorkspaceData(rivalSession);
    assert.equal(rivalKhata.customers.length, 0);
    const rivalFin = await getFinanceWorkspaceData(rivalSession);
    assert.equal(rivalFin.roznamcha.length, 0);
    assert.equal(rivalFin.cheques.length, 0);

    const leaked = await withTenantContext(rival.id, async (tx) => {
      await tx.execute(sql`SET LOCAL ROLE authenticated`);
      return tx.select({ id: journalEntries.id }).from(journalEntries).where(eq(journalEntries.tenantId, alpha.id));
    });
    assert.equal(leaked.length, 0, "RLS isolation leak detected!");

    console.log("FINANCE_AND_KHATA_VERIFIED");
  } catch (err) {
    runError = err;
  } finally {
    for (const k of mediaKeys) {
      await deleteStoredObject(k).catch(() => undefined);
    }
    if (tenantIds.length > 0) {
      await db.delete(immutableAuditLogs).where(inArray(immutableAuditLogs.tenantId, tenantIds));
      await db.delete(postDatedChequeVault).where(inArray(postDatedChequeVault.tenantId, tenantIds));
      await db.delete(collectionInvoiceAllocations).where(inArray(collectionInvoiceAllocations.tenantId, tenantIds));
      await db.delete(paymentCollections).where(inArray(paymentCollections.tenantId, tenantIds));
      await db.delete(salesmanEodHandovers).where(inArray(salesmanEodHandovers.tenantId, tenantIds));
      await db.delete(journalLines).where(inArray(journalLines.tenantId, tenantIds));
      await db.delete(journalEntries).where(inArray(journalEntries.tenantId, tenantIds));
      await db.delete(chartOfAccounts).where(inArray(chartOfAccounts.tenantId, tenantIds));
      await db.delete(salesInvoices).where(inArray(salesInvoices.tenantId, tenantIds));
      await db.delete(salesOrders).where(inArray(salesOrders.tenantId, tenantIds));
      await db.delete(warehouses).where(inArray(warehouses.tenantId, tenantIds));
      await db.delete(customers).where(inArray(customers.tenantId, tenantIds));
      await db.delete(suppliers).where(inArray(suppliers.tenantId, tenantIds));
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
    console.error("FINANCE_AND_KHATA_VERIFY_FAILED:", runError);
    process.exit(1);
  }
}

void runVerification();
