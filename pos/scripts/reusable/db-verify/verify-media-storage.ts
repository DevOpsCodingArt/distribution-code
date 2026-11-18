import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { closeDatabaseConnection, db, withTenantContext } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { hashSecret } from "@/lib/auth/password";
import { ROLE_DEFAULT_PERMISSIONS } from "@/lib/auth/permissions-catalog";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { buildBrandThemeSummary } from "@/lib/auth/session-queries";
import {
  assertObjectKeyAccess,
  parseAndValidateObjectKey,
} from "@/lib/storage/media-presets";
import {
  confirmMediaUpload,
  deleteMediaObjectForSession,
  deleteMediaObjectIfOwned,
  presignMediaUpload,
} from "@/lib/storage/media-service";
import {
  deleteStoredObject,
  inspectStoredObjectHeader,
  isS3StorageConfigured,
  resolveLocalUploadPath,
} from "@/lib/storage/s3-storage";
import type { PresignUploadResult } from "@/lib/storage/types";

const META = { ipAddress: "127.0.0.1", deviceInfo: "verify-media-storage" };

const VALID_WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);
const VALID_JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

function makeSession(p: {
  userId: string;
  tenantId: string;
  tenantSlug: string;
  branchId: string;
  roleType: HydratedSessionPayload["roleType"];
  orderScope?: "ANY_CUSTOMER" | "SELF_ONLY";
  linkedCustomerId?: string | null;
}): HydratedSessionPayload {
  return {
    userId: p.userId,
    fullName: p.roleType,
    roleType: p.roleType,
    permissions: [...ROLE_DEFAULT_PERMISSIONS[p.roleType]],
    membershipId: p.userId,
    email: null,
    phone: "+923001112233",
    isPlatformSuperAdmin: false,
    activeTenantId: p.tenantId,
    activeTenantSlug: p.tenantSlug,
    activeTenantTradeName: p.tenantSlug,
    activeBranchId: p.branchId,
    activeBranchName: "HO",
    employeeCode: null,
    linkedCustomerId: p.linkedCustomerId ?? null,
    linkedSupplierId: null,
    orderScope: p.orderScope ?? "ANY_CUSTOMER",
    homeRoute: "/company",
    brandConfig: buildBrandThemeSummary(null, p.tenantSlug),
    availableTenants: [],
  };
}

async function expectErrorCode(fn: () => Promise<unknown>, expectedCode: string): Promise<void> {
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

async function putUploadBytes(
  presign: PresignUploadResult,
  contentType: string,
  bytes: Buffer
): Promise<void> {
  if (isS3StorageConfigured()) {
    const res = await fetch(presign.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: new Uint8Array(bytes),
    });
    assert(
      res.ok,
      `Direct R2 presigned PUT failed (${res.status}): ${await res.text().catch(() => "")}`
    );
    return;
  }
  const filePath = resolveLocalUploadPath(presign.objectKey);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, bytes);
}

async function runMediaStorageVerification(): Promise<void> {
  const tag = randomBytes(3).toString("hex").toLowerCase();
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const createdKeys: string[] = [];

  async function cleanup(): Promise<void> {
    await Promise.all(
      createdKeys.map(async (k) => {
        await deleteStoredObject(k).catch(() => undefined);
      })
    );
    await Promise.all(
      tenantIds.map((tid) =>
        withTenantContext(tid, async (tx) => {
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
    const [alpha, beta] = await db
      .insert(tenants)
      .values([
        {
          slug: `med-a-${tag}`,
          legalName: `Media Alpha ${tag}`,
          tradeName: `Media Alpha ${tag}`,
          businessType: "DISTRIBUTOR",
          partnerConnectionInviteCode: `MA-${tag.toUpperCase()}`,
        },
        {
          slug: `med-b-${tag}`,
          legalName: `Media Beta ${tag}`,
          tradeName: `Media Beta ${tag}`,
          businessType: "DISTRIBUTOR",
          partnerConnectionInviteCode: `MB-${tag.toUpperCase()}`,
        },
      ])
      .returning();
    tenantIds.push(alpha.id, beta.id);

    const [ownerUser, otherUser] = await db
      .insert(globalUsers)
      .values([
        { phone: `+923601${tag}`, fullName: "Media Owner", passwordHash: hashSecret("Pass@123!") },
        { phone: `+923602${tag}`, fullName: "Other Staff", passwordHash: hashSecret("Pass@123!") },
      ])
      .returning();
    userIds.push(ownerUser.id, otherUser.id);

    const [[brA], [brB]] = await Promise.all([
      db.insert(tenantBranches).values({ tenantId: alpha.id, branchCode: "HO-A", branchName: "Alpha HO", city: "Lahore", isHeadOffice: true }).returning(),
      db.insert(tenantBranches).values({ tenantId: beta.id, branchCode: "HO-B", branchName: "Beta HO", city: "Karachi", isHeadOffice: true }).returning(),
    ]);

    await db.insert(tenantMemberships).values([
      { tenantId: alpha.id, globalUserId: ownerUser.id, branchId: brA.id, roleType: "OWNER_CEO", isActive: true },
      { tenantId: beta.id, globalUserId: ownerUser.id, branchId: brB.id, roleType: "OWNER_CEO", isActive: true },
      { tenantId: alpha.id, globalUserId: otherUser.id, branchId: brA.id, roleType: "ORDER_TAKER_SFA", isActive: true },
    ]);

    const ownerAlpha = makeSession({ userId: ownerUser.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "OWNER_CEO" });
    const ownerBeta = makeSession({ userId: ownerUser.id, tenantId: beta.id, tenantSlug: beta.slug, branchId: brB.id, roleType: "OWNER_CEO" });
    const orderTaker = makeSession({ userId: otherUser.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "ORDER_TAKER_SFA" });
    const posCashier = makeSession({ userId: otherUser.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "BILLING_OPERATOR_POS" });

    const custAId = randomUUID();
    const custBId = randomUUID();
    const b2bBuyerA = makeSession({ userId: otherUser.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "B2B_RETAILER_BUYER", orderScope: "SELF_ONLY", linkedCustomerId: custAId });
    const b2bBuyerB = makeSession({ userId: otherUser.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "B2B_RETAILER_BUYER", orderScope: "SELF_ONLY", linkedCustomerId: custBId });
    const b2cBuyer = makeSession({ userId: otherUser.id, tenantId: alpha.id, tenantSlug: alpha.slug, branchId: brA.id, roleType: "B2C_END_USER_BUYER", orderScope: "SELF_ONLY", linkedCustomerId: custAId });

    // 1. Persona Permission Matrix + MIME + JPEG Extension Checks
    await expectErrorCode(() => presignMediaUpload(ownerAlpha, { category: "PRODUCT", mimeType: "image/svg+xml", fileSizeBytes: 1024 }), "UNSUPPORTED_MEDIA_TYPE");
    await expectErrorCode(() => presignMediaUpload(orderTaker, { category: "LOGO", mimeType: "image/webp", fileSizeBytes: 1024 }), "FORBIDDEN");
    await expectErrorCode(() => presignMediaUpload(b2cBuyer, { category: "CHEQUE", mimeType: "image/webp", fileSizeBytes: 1024 }), "FORBIDDEN");

    const otCheque = await presignMediaUpload(orderTaker, { category: "CHEQUE", mimeType: "image/jpeg", fileSizeBytes: 2048 });
    assert(otCheque.objectKey.endsWith(".jpg"), "JPEG fallback must mint .jpg extension");

    const posClaim = await presignMediaUpload(posCashier, { category: "CLAIM", mimeType: "image/webp", fileSizeBytes: 2048 });
    assert(posClaim.objectKey.startsWith(`private/${alpha.id.toLowerCase()}/claims/`));

    const b2cClaim = await presignMediaUpload(b2cBuyer, { category: "CLAIM", mimeType: "image/webp", fileSizeBytes: 2048 });
    assert(b2cClaim.objectKey.includes(`/cust-${custAId.toLowerCase()}/`), "SELF_ONLY buyer key must include cust-<id>");

    // 2. Full Upload + Confirm Receipt + Audit Log UUID entityId + Spoofed Magic-Byte Rollback
    const prodPresign = await presignMediaUpload(ownerAlpha, { category: "PRODUCT", mimeType: "image/webp", fileSizeBytes: VALID_WEBP_BYTES.length });
    createdKeys.push(prodPresign.objectKey);
    await putUploadBytes(prodPresign, "image/webp", VALID_WEBP_BYTES);

    const receipt = await confirmMediaUpload(ownerAlpha, { objectKey: prodPresign.objectKey, confirmToken: prodPresign.confirmToken }, META);
    assert.equal(receipt.verified, true);
    assert.equal(receipt.viewUrl.startsWith("/api/media/public?key="), true);

    // Spoofed JPEG bytes inside a .webp key must fail confirm & auto-delete
    const spoofPresign = await presignMediaUpload(ownerAlpha, { category: "PRODUCT", mimeType: "image/webp", fileSizeBytes: VALID_JPEG_BYTES.length });
    createdKeys.push(spoofPresign.objectKey);
    await putUploadBytes(spoofPresign, "image/webp", VALID_JPEG_BYTES);
    await expectErrorCode(
      () => confirmMediaUpload(ownerAlpha, { objectKey: spoofPresign.objectKey, confirmToken: spoofPresign.confirmToken }, META),
      "INVALID_IMAGE_SIGNATURE"
    );
    const spoofCheck = await inspectStoredObjectHeader(spoofPresign.objectKey);
    assert.equal(spoofCheck.exists, false, "Spoofed object must be deleted immediately on confirm failure");

    // 3. Cross-Customer (SELF_ONLY) Isolation & Cross-Tenant Isolation
    const custAPresign = await presignMediaUpload(b2bBuyerA, { category: "CHEQUE", mimeType: "image/webp", fileSizeBytes: VALID_WEBP_BYTES.length });
    createdKeys.push(custAPresign.objectKey);
    await putUploadBytes(custAPresign, "image/webp", VALID_WEBP_BYTES);
    const parsedCustAKey = parseAndValidateObjectKey(custAPresign.objectKey);

    assert.throws(() => assertObjectKeyAccess(b2bBuyerB, parsedCustAKey, "READ"), /FORBIDDEN|Self-service/);
    await expectErrorCode(() => deleteMediaObjectForSession(b2bBuyerB, custAPresign.objectKey), "FORBIDDEN");
    await expectErrorCode(() => deleteMediaObjectForSession(ownerBeta, prodPresign.objectKey), "FORBIDDEN");

    // 4. Cross-Tenant Global Avatar Key & Cleanup
    const avatarPresign = await presignMediaUpload(ownerAlpha, { category: "AVATAR", mimeType: "image/webp", fileSizeBytes: VALID_WEBP_BYTES.length });
    createdKeys.push(avatarPresign.objectKey);
    assert(avatarPresign.objectKey.startsWith(`public/global/avatars/${ownerUser.id.toLowerCase()}/`));
    await putUploadBytes(avatarPresign, "image/webp", VALID_WEBP_BYTES);
    await confirmMediaUpload(ownerAlpha, { objectKey: avatarPresign.objectKey, confirmToken: avatarPresign.confirmToken }, META);

    await expectErrorCode(() => deleteMediaObjectForSession(orderTaker, avatarPresign.objectKey), "FORBIDDEN");
    await deleteMediaObjectIfOwned(ownerBeta, avatarPresign.objectKey);
    const avatarAfterDelete = await inspectStoredObjectHeader(avatarPresign.objectKey);
    assert.equal(avatarAfterDelete.exists, false, "User switching to Tenant B must be able to delete their global avatar");

    // 5. Path Traversal Guard & Audit Log Verification
    assert.throws(() => parseAndValidateObjectKey("../secret.webp"), { code: "INVALID_OBJECT_KEY" });
    const logs = await withTenantContext(alpha.id, (tx) =>
      tx.select().from(immutableAuditLogs).where(eq(immutableAuditLogs.tenantId, alpha.id))
    );
    assert.equal(logs.length, 2, "Both product and global avatar confirms must log under session.activeTenantId");

    console.log(
      `MEDIA_STORAGE_MODULE_VERIFIED (mode=${isS3StorageConfigured() ? "CLOUDFLARE_R2_LIVE" : "LOCAL_DEV_FALLBACK"})`
    );
  } catch (err) {
    runError = err;
  }
  await cleanup();
  if (runError) {
    console.error("[Media Storage Verification Failed]", runError);
    process.exit(1);
  }
}

void runMediaStorageVerification();
