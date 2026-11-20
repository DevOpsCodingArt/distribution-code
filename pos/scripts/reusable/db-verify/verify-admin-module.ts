import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { closeDatabaseConnection, db, withTenantContext } from "@/db";
import {
  brandDivisions,
  globalUsers,
  tenantBrandConfigs,
  tenantBranches,
  tenantMemberships,
  tenants,
} from "@/db/schema/01-tenant-and-network";
import {
  authRefreshTokens,
  immutableAuditLogs,
  makerCheckerApprovals,
  permissionGroupItems,
  permissionGroups,
  userPermissionOverrides,
} from "@/db/schema/02-rbac-and-security";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { routeBeats } from "@/db/schema/06-customer-schemes-sales";
import { hashSecret, verifySecret } from "@/lib/auth/password";
import { ROLE_DEFAULT_PERMISSIONS, type PersonaRoleType } from "@/lib/auth/permissions-catalog";
import { AuthError, type HydratedSessionPayload, loadTenantAuthContextAndPermissions } from "@/lib/auth/session";
import { AdminDomainError } from "@/lib/company/admin/admin-types";
import { getAuditLogsWorkspaceData, revokeRefreshSession } from "@/lib/company/admin/audit-service";
import {
  deletePermissionGroup,
  resolveMakerCheckerApproval,
  savePermissionGroup,
  saveUserPermissionOverrides,
} from "@/lib/company/admin/rbac-mutations";
import { getRbacWorkspaceData } from "@/lib/company/admin/rbac-queries";
import {
  changeMyPassword,
  createBrandDivision,
  saveBranch,
  updateBrandingAndRules,
  updateCompanyProfile,
  updateMyProfile,
} from "@/lib/company/admin/settings-mutations";
import { getSettingsWorkspaceData } from "@/lib/company/admin/settings-queries";
import {
  onboardStaffMember,
  setStaffActiveStatus,
  updateFieldAssignment,
  updateStaffMember,
} from "@/lib/company/admin/staff-mutations";
import { getStaffWorkspaceData } from "@/lib/company/admin/staff-queries";
import { confirmMediaUpload, presignMediaUpload } from "@/lib/storage/media-service";
import { deleteStoredObject, isS3StorageConfigured, resolveLocalUploadPath } from "@/lib/storage/s3-storage";

const META = { ipAddress: "127.0.0.1", deviceInfo: "verify-admin-module" };
const WEBP_BYTES = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);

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
    activeBranchName: "Head Office",
    roleType: p.roleType,
    employeeCode: "EMP-1",
    linkedCustomerId: null,
    linkedSupplierId: null,
    orderScope: "ANY_CUSTOMER",
    permissions: [...ROLE_DEFAULT_PERMISSIONS[p.roleType]],
    homeRoute: "/company/staff",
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

async function expectErrorCode(fn: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await fn();
    assert.fail(`Expected error ${code} but succeeded.`);
  } catch (err) {
    const ok = (err instanceof AdminDomainError && err.code === code) || (err instanceof AuthError && err.code === code);
    assert.ok(ok, `Expected ${code}, got ${String(err)}`);
  }
}

async function uploadMedia(session: HydratedSessionPayload, category: "LOGO" | "AVATAR", keys: string[]): Promise<string> {
  const pre = await presignMediaUpload(session, { category, mimeType: "image/webp", fileSizeBytes: WEBP_BYTES.length });
  keys.push(pre.objectKey);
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
        { slug: `adm-a-${tag}`, legalName: `Adm Alpha ${tag}`, tradeName: `Adm Alpha ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `AA-${tag.toUpperCase()}` },
        { slug: `adm-r-${tag}`, legalName: `Adm Rival ${tag}`, tradeName: `Adm Rival ${tag}`, businessType: "HYBRID", partnerConnectionInviteCode: `AR-${tag.toUpperCase()}` },
      ])
      .returning();
    tenantIds.push(alpha.id, rival.id);

    const [owner, driver] = await db
      .insert(globalUsers)
      .values([
        { phone: `+923611${tag}`, fullName: "Admin Owner", passwordHash: hashSecret("OldPass@123!") },
        { phone: `+923612${tag}`, fullName: "Field Driver", passwordHash: hashSecret("OldPass@123!") },
      ])
      .returning();
    userIds.push(owner.id, driver.id);

    const [[brA], [brR]] = await Promise.all([
      db.insert(tenantBranches).values({ tenantId: alpha.id, branchCode: "HO-A", branchName: "Alpha HO", city: "Lahore", isHeadOffice: true }).returning(),
      db.insert(tenantBranches).values({ tenantId: rival.id, branchCode: "HO-R", branchName: "Rival HO", city: "Karachi", isHeadOffice: true }).returning(),
    ]);

    const [ownerMem, driverMem, rivalMem] = await db
      .insert(tenantMemberships)
      .values([
        { tenantId: alpha.id, globalUserId: owner.id, branchId: brA.id, roleType: "OWNER_CEO", isActive: true },
        { tenantId: alpha.id, globalUserId: driver.id, branchId: brA.id, roleType: "DELIVERY_DRIVER", isActive: true },
        { tenantId: rival.id, globalUserId: owner.id, branchId: brR.id, roleType: "OWNER_CEO", isActive: true },
      ])
      .returning();

    const [beat] = await db
      .insert(routeBeats)
      .values({ tenantId: alpha.id, branchId: brA.id, beatCode: `BT-${tag}`, beatName: "Gulberg Beat", cityOrZone: "Lahore" })
      .returning();
    const [van] = await db
      .insert(warehouses)
      .values({ tenantId: alpha.id, branchId: brA.id, warehouseCode: `VAN-${tag}`, warehouseName: "Van #1", warehouseType: "VAN_VEHICLE", vehiclePlateNumber: "LEB-9012" })
      .returning();

    const ownerSession = makeSession({ userId: owner.id, membershipId: ownerMem.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "OWNER_CEO" });
    const driverSession = makeSession({ userId: driver.id, membershipId: driverMem.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "DELIVERY_DRIVER" });
    const rivalSession = makeSession({ userId: owner.id, membershipId: rivalMem.id, tenantId: rival.id, tenantSlug: rival.slug, branchId: brR.id, roleType: "OWNER_CEO" });

    // 1. Staff onboard, update, PIN, beat & vehicle assignments, anti-lockout
    const onboarded = await onboardStaffMember(
      ownerSession,
      { fullName: "Bilal Cashier", phone: `+923619${tag}`, password: "Pass@123!", roleType: "FINANCE_CASHIER", employeeCode: "EMP-99", branchId: brA.id, managerOverridePin: "4829" },
      META
    );
    userIds.push(onboarded.userId);
    const [memRow] = await db.select().from(tenantMemberships).where(eq(tenantMemberships.id, onboarded.membershipId));
    assert.ok(verifySecret("4829", memRow.managerOverridePinHash));

    await updateStaffMember(ownerSession, { membershipId: onboarded.membershipId, fullName: "Bilal Senior Cashier", roleType: "FINANCE_CASHIER", branchId: brA.id, employeeCode: "EMP-100" }, META);
    await updateFieldAssignment(ownerSession, { targetType: "BEAT_DRIVER", targetId: beat.id, userId: driver.id }, META);
    await updateFieldAssignment(ownerSession, { targetType: "VEHICLE_DRIVER", targetId: van.id, userId: driver.id }, META);

    await expectErrorCode(() => setStaffActiveStatus(ownerSession, { membershipId: ownerMem.id, isActive: false }, META), "SELF_LOCKOUT_BLOCKED");
    await expectErrorCode(() => updateStaffMember(ownerSession, { membershipId: ownerMem.id, fullName: "Admin Owner", roleType: "FINANCE_CASHIER" }, META), "LAST_OWNER_PROTECTED");

    const staffWs = await getStaffWorkspaceData(ownerSession);
    assert.equal(staffWs.members.length, 3);
    assert.equal(staffWs.beats[0].assignedDriverUserId, driver.id);
    assert.equal(staffWs.vehicles[0].assignedVehicleUserId, driver.id);

    // 2. RBAC Permission Group, Per-User Override, Escalation Block, Maker-Checker Approval
    await expectErrorCode(
      () => savePermissionGroup(ownerSession, { groupName: "Bad Group", permissionSlugs: ["admin.manage_tenants"] }, META),
      "FORBIDDEN_PERMISSION"
    );
    const grp = await savePermissionGroup(
      ownerSession,
      { groupName: "Branch Cashier", description: "Custom group", permissionSlugs: ["finance.roznamcha", "khata.manage_ledgers", "account.manage_self"] },
      META
    );
    await saveUserPermissionOverrides(
      ownerSession,
      { membershipId: onboarded.membershipId, permissionGroupId: grp.groupId, overrides: [{ slug: "audit.view_logs", isGranted: true, reason: "Audit assist" }] },
      META
    );
    await expectErrorCode(
      () => saveUserPermissionOverrides(ownerSession, { membershipId: ownerMem.id, permissionGroupId: null, overrides: [{ slug: "rbac.manage_users", isGranted: false }] }, META),
      "SELF_LOCKOUT_BLOCKED"
    );

    const hydratedAuth = await loadTenantAuthContextAndPermissions({
      tenantId: alpha.id,
      membershipId: onboarded.membershipId,
      roleType: "FINANCE_CASHIER",
      permissionGroupId: grp.groupId,
      branchId: brA.id,
      fallbackBrandName: alpha.tradeName,
    });
    assert.ok(hydratedAuth.permissions.includes("audit.view_logs"));

    const [appr] = await db
      .insert(makerCheckerApprovals)
      .values({
        tenantId: alpha.id,
        actionType: "FLOOR_PRICE_BARGAIN_OVERRIDE",
        referenceEntityTable: "sales_orders",
        referenceEntityId: beat.id,
        requestedByUserId: driver.id,
        requestedAmountOrRate: "95.00",
        thresholdFloorOrLimit: "100.00",
        requestReason: "Bulk discount request",
      })
      .returning();
    const resolved = await resolveMakerCheckerApproval(ownerSession, { approvalId: appr.id, decision: "APPROVED", reason: "OK" }, META);
    assert.equal(resolved.status, "APPROVED");

    const rbacWs = await getRbacWorkspaceData(ownerSession);
    assert.equal(rbacWs.groups.length, 1);
    assert.equal(rbacWs.approvals[0].status, "APPROVED");
    await deletePermissionGroup(ownerSession, grp.groupId, META);

    // 3. Audit Trail & Active Session Revocation
    const [tok] = await db
      .insert(authRefreshTokens)
      .values({
        globalUserId: driver.id,
        activeTenantId: alpha.id,
        tokenHash: `hash-${tag}`,
        deviceName: "Android Van App",
        ipAddress: "10.0.0.5",
        expiresAt: new Date(Date.now() + 86_400_000),
      })
      .returning();

    const logsBefore = await getAuditLogsWorkspaceData(ownerSession);
    assert.ok(logsBefore.logs.length >= 6);
    assert.equal(logsBefore.kpis.activeSessionsCount, 1);

    await revokeRefreshSession(ownerSession, { sessionId: tok.id }, META);
    const [tokAfter] = await db.select().from(authRefreshTokens).where(eq(authRefreshTokens.id, tok.id));
    assert.equal(tokAfter.isRevoked, true);

    // 4. Settings: Profile + Avatar R2 + Password + Company + Branch + Division + Branding/Rules + Logo R2
    const [avatarKey, logoKey] = await Promise.all([
      uploadMedia(ownerSession, "AVATAR", mediaKeys),
      uploadMedia(ownerSession, "LOGO", mediaKeys),
    ]);
    await updateMyProfile(ownerSession, { fullName: "Admin Owner Updated", email: `owner-${tag}@test.pk`, preferredLocale: "ur", avatarUrl: avatarKey }, META);
    await changeMyPassword(ownerSession, { currentPassword: "OldPass@123!", newPassword: "NewPass@456!", confirmPassword: "NewPass@456!" }, META);
    const [ownerDb] = await db.select().from(globalUsers).where(eq(globalUsers.id, owner.id));
    assert.ok(verifySecret("NewPass@456!", ownerDb.passwordHash));
    assert.equal(verifySecret("OldPass@123!", ownerDb.passwordHash), false);

    await updateCompanyProfile(ownerSession, { tradeName: "Al-Meezan Pro", legalName: "Al-Meezan Distributors Pvt Ltd", taxRegistrationNumber: "NTN-7788" }, META);
    await saveBranch(ownerSession, { branchCode: "KHI-01", branchName: "Karachi South Depot", city: "Karachi", isHeadOffice: false, isActive: true }, META);
    await createBrandDivision(ownerSession, { divisionCode: "NESTLE", divisionName: "Nestle Dairy" }, META);
    await updateBrandingAndRules(
      ownerSession,
      {
        displayBrandName: "Al-Meezan Live",
        primaryLogoUrl: logoKey,
        secondaryLogoUrl: null,
        themePrimaryHex: "#2563eb",
        themeSecondaryHex: "#0f172a",
        defaultLocale: "en",
        enablePosCounter: true,
        enableOrderTakerSfa: true,
        enableB2bRetailerPortal: true,
        enableB2cEndUserPortal: false,
        enableCompanyDepotHub: true,
        workflowRulesConfig: {
          strictFefoEnabled: true,
          allowNegativeStockBilling: false,
          softLockExpiryMinutes: 180,
          instantSpotClaimThresholdRs: 3000,
          requireGeofenceForOrderTaker: true,
          geofenceRadiusMeters: 150,
          creditLimitHardBlock: true,
          countSelfServiceOrdersInSalesmanTarget: true,
          schemeReturnPolicy: "PRO_RATA_NET_REFUND",
          defaultCurrencyCode: "PKR",
        },
      },
      META
    );

    const setWs = await getSettingsWorkspaceData(ownerSession);
    assert.equal(setWs.company?.tradeName, "Al-Meezan Pro");
    assert.equal(setWs.brand?.themePrimaryHex, "#2563eb");
    assert.equal(setWs.branches.length, 2);
    assert.equal(setWs.divisions.length, 1);

    // 5. RBAC & Cross-Tenant RLS Isolation
    await expectErrorCode(() => getStaffWorkspaceData(driverSession), "FORBIDDEN");
    await expectErrorCode(() => getRbacWorkspaceData(driverSession), "FORBIDDEN");
    await expectErrorCode(() => getAuditLogsWorkspaceData(driverSession), "FORBIDDEN");
    await expectErrorCode(() => updateCompanyProfile(driverSession, { tradeName: "Hack", legalName: "Hack" }, META), "FORBIDDEN");
    const driverSet = await getSettingsWorkspaceData(driverSession);
    assert.equal(driverSet.permissions.canWhiteLabel, false);
    assert.equal(driverSet.company, null);

    const rivalLogs = await getAuditLogsWorkspaceData(rivalSession);
    assert.equal(rivalLogs.logs.length, 0);
    const leaked = await withTenantContext(rival.id, async (tx) => {
      await tx.execute(sql`SET LOCAL ROLE authenticated`);
      return tx.select({ id: immutableAuditLogs.id }).from(immutableAuditLogs).where(eq(immutableAuditLogs.tenantId, alpha.id));
    });
    assert.equal(leaked.length, 0, "RLS cross-tenant leak detected!");

    console.log("ADMIN_MODULE_VERIFIED");
  } catch (err) {
    runError = err;
  } finally {
    for (const k of mediaKeys) {
      await deleteStoredObject(k).catch(() => undefined);
    }
    if (tenantIds.length > 0) {
      await db.delete(immutableAuditLogs).where(inArray(immutableAuditLogs.tenantId, tenantIds));
      await db.delete(makerCheckerApprovals).where(inArray(makerCheckerApprovals.tenantId, tenantIds));
      await db.delete(userPermissionOverrides).where(inArray(userPermissionOverrides.tenantId, tenantIds));
      await db.delete(permissionGroupItems).where(inArray(permissionGroupItems.tenantId, tenantIds));
      await db.delete(permissionGroups).where(inArray(permissionGroups.tenantId, tenantIds));
      await db.delete(authRefreshTokens).where(inArray(authRefreshTokens.activeTenantId, tenantIds));
      await db.delete(routeBeats).where(inArray(routeBeats.tenantId, tenantIds));
      await db.delete(warehouses).where(inArray(warehouses.tenantId, tenantIds));
      await db.delete(tenantMemberships).where(inArray(tenantMemberships.tenantId, tenantIds));
      await db.delete(brandDivisions).where(inArray(brandDivisions.tenantId, tenantIds));
      await db.delete(tenantBrandConfigs).where(inArray(tenantBrandConfigs.tenantId, tenantIds));
      await db.delete(tenantBranches).where(inArray(tenantBranches.tenantId, tenantIds));
      await db.delete(tenants).where(inArray(tenants.id, tenantIds));
    }
    if (userIds.length > 0) {
      await db.delete(globalUsers).where(inArray(globalUsers.id, userIds));
    }
    await closeDatabaseConnection();
  }

  if (runError) {
    console.error("ADMIN_MODULE_VERIFY_FAILED:", runError);
    process.exit(1);
  }
}

void runVerification();
