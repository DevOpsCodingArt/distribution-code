import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { closeDatabaseConnection, db, withTenantContext } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { authRefreshTokens, immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { customers, routeBeats } from "@/db/schema/06-customer-schemes-sales";
import { hashSecret, verifySecret } from "@/lib/auth/password";
import { ROLE_DEFAULT_PERMISSIONS } from "@/lib/auth/permissions-catalog";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { buildBrandThemeSummary } from "@/lib/auth/session-queries";
import { createRouteBeat } from "@/lib/company/directory/directory-beat-mutations";
import {
  createDirectConsumer,
  updateDirectConsumer,
} from "@/lib/company/directory/directory-consumers-beats-mutations";
import { listConsumersDirectoryData, listTradeDirectoryData } from "@/lib/company/directory/directory-queries";
import { createTradeAccount, updateTradeAccount } from "@/lib/company/directory/directory-trade-mutations";
import { confirmMediaUpload, presignMediaUpload } from "@/lib/storage/media-service";
import {
  deleteStoredObject,
  inspectStoredObjectHeader,
  isS3StorageConfigured,
  resolveLocalUploadPath,
} from "@/lib/storage/s3-storage";
import type { MediaCategory } from "@/lib/storage/types";

const META = { ipAddress: "127.0.0.1", deviceInfo: "verify-directory-module" };
const VALID_WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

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

async function uploadAndConfirmTestWebp(
  session: HydratedSessionPayload,
  category: MediaCategory,
  createdKeys: string[]
): Promise<string> {
  const presign = await presignMediaUpload(session, {
    category,
    mimeType: "image/webp",
    fileSizeBytes: VALID_WEBP_BYTES.length,
  });
  createdKeys.push(presign.objectKey);
  if (isS3StorageConfigured()) {
    const res = await fetch(presign.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "image/webp" },
      body: new Uint8Array(VALID_WEBP_BYTES),
    });
    assert(res.ok, `Direct R2 PUT failed (${res.status})`);
  } else {
    const filePath = resolveLocalUploadPath(presign.objectKey);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, VALID_WEBP_BYTES);
  }
  const receipt = await confirmMediaUpload(
    session,
    { objectKey: presign.objectKey, confirmToken: presign.confirmToken },
    META
  );
  return receipt.objectKey;
}

async function runDirectoryVerification(): Promise<void> {
  const tag = randomBytes(3).toString("hex").toLowerCase();
  const phoneTag = String(Math.floor(100000 + Math.random() * 899999));
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const createdKeys: string[] = [];

  async function cleanup(): Promise<void> {
    await Promise.all(createdKeys.map((k) => deleteStoredObject(k).catch(() => undefined)));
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
        { slug: `dir-a-${tag}`, legalName: `Dir Alpha ${tag}`, tradeName: `Dir Alpha ${tag}`, businessType: "DISTRIBUTOR", partnerConnectionInviteCode: `DA-${tag.toUpperCase()}` },
        { slug: `dir-r-${tag}`, legalName: `Dir Rival ${tag}`, tradeName: `Dir Rival ${tag}`, businessType: "DISTRIBUTOR", partnerConnectionInviteCode: `DR-${tag.toUpperCase()}` },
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
      userId: owner.id, fullName: owner.fullName, tenantId: alpha.id, tenantSlug: alpha.slug,
      tradeName: alpha.tradeName, branchId: brA.id, roleType: "OWNER_CEO", permissions: [...ROLE_DEFAULT_PERMISSIONS.OWNER_CEO],
    });
    const rivalSession = makeSession({
      userId: rivalOwner.id, fullName: rivalOwner.fullName, tenantId: rival.id, tenantSlug: rival.slug,
      tradeName: rival.tradeName, branchId: brR.id, roleType: "OWNER_CEO", permissions: [...ROLE_DEFAULT_PERMISSIONS.OWNER_CEO],
    });

    const beat = await createRouteBeat(ownerSession, {
      branchId: brA.id, beatCode: `BT-${tag.toUpperCase()}`, beatName: "Liberty Market Beat", cityOrZone: "Lahore", scheduledDayOfWeek: "MONDAY",
    }, META);
    assert.equal(beat.beatName, "Liberty Market Beat");

    // 1. Direct R2 uploads for Shop Photo, Private KYC Doc, and Portal Avatar
    const [shopKey1, shopKey2, kycKey, avatarKey, rivalPhotoKey] = await Promise.all([
      uploadAndConfirmTestWebp(ownerSession, "CUSTOMER_PHOTO", createdKeys),
      uploadAndConfirmTestWebp(ownerSession, "CUSTOMER_PHOTO", createdKeys),
      uploadAndConfirmTestWebp(ownerSession, "CUSTOMER_DOC", createdKeys),
      uploadAndConfirmTestWebp(ownerSession, "AVATAR", createdKeys),
      uploadAndConfirmTestWebp(rivalSession, "CUSTOMER_PHOTO", createdKeys),
    ]);

    await expectCode(
      () => createTradeAccount(ownerSession, { shopOrBuyerName: "Cross Tenant Media", phone: `+923720${phoneTag}`, shopPhotoUrl: rivalPhotoKey }, META),
      "FORBIDDEN"
    );

    await expectCode(
      () => createTradeAccount(ownerSession, { shopOrBuyerName: "Bad Tier", phone: `+923721${phoneTag}`, buyerTier: "END_USER_MRP" }, META),
      "VALIDATION_ERROR"
    );

    await expectCode(
      () => createTradeAccount(ownerSession, { shopOrBuyerName: "Zero Credit", phone: `+923721${phoneTag}`, allowCreditBilling: true, creditLimitAmount: "0.00" }, META),
      "VALIDATION_ERROR"
    );

    const tradeAcc = await createTradeAccount(ownerSession, {
      customerCode: "SPOOFED-NOT-USED", shopOrBuyerName: "Al-Noor Wholesalers", ownerContactName: "Noor Ahmed",
      phone: `+923722${phoneTag}`, buyerTier: "WHOLESALER", channelType: "WHOLESALE_SUB_DIST", assignedRouteBeatId: beat.id,
      creditLimitAmount: "150000.00", shopPhotoUrl: shopKey1, documentPhotoUrl: kycKey,
      createPortalLogin: true, portalEmail: `noor.${tag}@shop.pk`, portalAvatarUrl: avatarKey, portalPassword: "BuyerPass#1",
    }, META);
    assert.match(tradeAcc.customerCode, /^TRD-[0-9A-F]{12}$/, "Trade code must be random 12-hex CSPRNG");
    assert.equal(tradeAcc.shopPhotoUrl, shopKey1);
    assert.equal(tradeAcc.documentPhotoUrl, kycKey);
    assert.equal(tradeAcc.portalEmail, `noor.${tag}@shop.pk`);
    assert.equal(tradeAcc.portalAvatarUrl, avatarKey);
    assert.equal(tradeAcc.allowCreditBilling, false, "Trade allowCreditBilling must default to false");
    assert.equal(tradeAcc.allowChequePayment, false, "Trade allowChequePayment must default to false");
    assert.equal(tradeAcc.isVerifiedActive, false, "Trade isVerifiedActive must default to false");
    assert(tradeAcc.portalUserId);

    await expectCode(
      () => createRouteBeat(ownerSession, { branchId: brA.id, beatCode: `BT-${tag.toUpperCase()}`, beatName: "Dup", cityOrZone: "Lahore" }, META),
      "DUPLICATE_RECORD"
    );

    // Seed refresh token so password reset revocation is verified
    await db.insert(authRefreshTokens).values({
      globalUserId: tradeAcc.portalUserId,
      tokenHash: hashSecret(`rt-${tag}`),
      expiresAt: new Date(Date.now() + 86400_000),
      isRevoked: false,
    });

    const updatedTrade = await updateTradeAccount(ownerSession, {
      id: tradeAcc.id, creditLimitAmount: "200000.00", shopPhotoUrl: shopKey2,
      createPortalLogin: true, portalPassword: "BuyerReset#2",
    }, META);
    assert.equal(updatedTrade.creditLimitAmount, "200000.00");
    assert.equal(updatedTrade.shopPhotoUrl, shopKey2);

    const oldHeader = await inspectStoredObjectHeader(shopKey1);
    assert.equal(oldHeader.exists, false, "Replaced shopPhotoUrl must be deleted from R2/storage");

    const [resetUser] = await db.select().from(globalUsers).where(eq(globalUsers.id, tradeAcc.portalUserId));
    assert(verifySecret("BuyerReset#2", resetUser.passwordHash), "Portal password reset hash must verify");
    const [rtRow] = await db.select().from(authRefreshTokens).where(eq(authRefreshTokens.globalUserId, tradeAcc.portalUserId));
    assert.equal(rtRow.isRevoked, true, "Password reset must revoke active refresh tokens");

    // 2. B2C Consumer Media, Credit Policy & Portal Check
    const consumerPhotoKey = await uploadAndConfirmTestWebp(ownerSession, "CUSTOMER_PHOTO", createdKeys);
    const consumer = await createDirectConsumer(ownerSession, {
      customerCode: "SPOOFED-CON-1", fullName: "Sara Khan", phone: `+923732${phoneTag}`, buyerTier: "VIP_MEMBER", address: "Model Town, Lahore",
      loyaltyPointsBalance: 120, photoUrl: consumerPhotoKey, createPortalLogin: true, portalEmail: `sara.${tag}@mail.pk`, portalPassword: "Consumer#1",
    }, META);
    assert.match(consumer.customerCode, /^CON-[0-9A-F]{12}$/, "Consumer code must be random 12-hex CSPRNG");
    assert.equal(consumer.photoUrl, consumerPhotoKey);
    assert.equal(consumer.portalEmail, `sara.${tag}@mail.pk`);
    assert.equal(consumer.allowCreditBilling, false, "Consumer allowCreditBilling must default to false");
    assert.equal(consumer.allowChequePayment, false, "Consumer allowChequePayment must default to false");
    assert.equal(consumer.isVerifiedActive, false, "Consumer isVerifiedActive must default to false");

    const updatedConsumer = await updateDirectConsumer(ownerSession, {
      id: consumer.id,
      loyaltyPointsBalance: 250,
      taxRegistrationNo: "35202-1234567-1",
      isTaxFiler: true,
      allowCreditBilling: true,
      allowChequePayment: true,
      creditLimitAmount: "25000.00",
      creditAgingLimitDays: 30,
      maxOpenUnpaidBills: 5,
      isVerifiedActive: true,
    }, META);
    assert.equal(updatedConsumer.loyaltyPointsBalance, 250);
    assert.equal(updatedConsumer.taxRegistrationNo, "35202-1234567-1");
    assert.equal(updatedConsumer.isTaxFiler, true);
    assert.equal(updatedConsumer.allowCreditBilling, true);
    assert.equal(updatedConsumer.allowChequePayment, true);
    assert.equal(updatedConsumer.creditLimitAmount, "25000.00");
    assert.equal(updatedConsumer.creditAgingLimitDays, 30);
    assert.equal(updatedConsumer.maxOpenUnpaidBills, 5);
    assert.equal(updatedConsumer.isVerifiedActive, true);

    const [tradeList, consumerList] = await Promise.all([listTradeDirectoryData(ownerSession), listConsumersDirectoryData(ownerSession)]);
    assert.equal(tradeList.accounts.length, 1);
    assert.equal(consumerList.consumers.length, 1);

    const leaked = await withTenantContext(rival.id, async (tx) => {
      await tx.execute(sql.raw("SET LOCAL ROLE authenticated"));
      const [custs, bts] = await Promise.all([
        tx.select().from(customers).where(eq(customers.tenantId, alpha.id)),
        tx.select().from(routeBeats).where(eq(routeBeats.tenantId, alpha.id)),
      ]);
      return custs.length + bts.length;
    });
    assert.equal(leaked, 0, "Rival tenant leaked Alpha directory/RLS data!");

    const extraUsers = await db.select({ id: globalUsers.id }).from(globalUsers).where(inArray(globalUsers.phone, [`+923722${phoneTag}`, `+923732${phoneTag}`]));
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
