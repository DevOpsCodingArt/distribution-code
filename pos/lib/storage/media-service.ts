import { randomUUID } from "node:crypto";
import { withTenantContext } from "@/db";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import {
  assertCategoryPermission,
  assertObjectKeyAccess,
  buildCanonicalObjectKey,
  buildMediaViewUrl,
  EXT_TO_MIME,
  parseAllowedImageMime,
  parseAndValidateObjectKey,
  parseMediaCategory,
  verifyMagicBytesForMime,
} from "./media-presets";
import {
  createPresignedPutUrl,
  deleteStoredObject,
  inspectStoredObjectHeader,
  signMediaToken,
  verifyMediaToken,
} from "./s3-storage";
import {
  StorageDomainError,
  type AllowedImageMime,
  type ConfirmUploadReceipt,
  type MediaCategory,
  type PresignUploadResult,
} from "./types";

interface ConfirmTokenPayload {
  objectKey: string;
  category: MediaCategory;
  expectedMime: AllowedImageMime;
  expectedBytes: number;
  tenantId: string;
  userId: string;
  customerId: string | null;
  exp: number;
}

export async function presignMediaUpload(
  session: HydratedSessionPayload,
  body: Record<string, unknown>
): Promise<PresignUploadResult> {
  const preset = parseMediaCategory(body.category);
  const mimeType = parseAllowedImageMime(body.mimeType);
  assertCategoryPermission(session, preset);

  const fileSizeBytes = Number(body.fileSizeBytes ?? 0);
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
    throw new StorageDomainError("VALIDATION_ERROR", "Valid positive fileSizeBytes is required.", 400);
  }
  if (fileSizeBytes > preset.hardMaxBytes) {
    throw new StorageDomainError(
      "PAYLOAD_TOO_LARGE",
      `Image size (${Math.round(fileSizeBytes / 1024)} KB) exceeds ${Math.round(preset.hardMaxBytes / 1024)} KB limit for ${preset.category}.`,
      413
    );
  }

  const fileUuid = randomUUID();
  const objectKey = buildCanonicalObjectKey(session, preset, mimeType, fileUuid);
  const expiresInSeconds = 60;
  const uploadUrl = await createPresignedPutUrl({
    objectKey,
    contentType: mimeType,
    maxBytes: preset.hardMaxBytes,
    expiresInSeconds,
  });

  const confirmToken = signMediaToken<ConfirmTokenPayload>({
    objectKey,
    category: preset.category,
    expectedMime: mimeType,
    expectedBytes: Math.trunc(fileSizeBytes),
    tenantId: session.activeTenantId.toLowerCase(),
    userId: session.userId.toLowerCase(),
    customerId: session.linkedCustomerId?.toLowerCase() ?? null,
    exp: Date.now() + 5 * 60 * 1000,
  });

  return {
    uploadUrl,
    objectKey,
    viewUrl: buildMediaViewUrl(objectKey),
    confirmToken,
    method: "PUT",
    expiresInSeconds,
  };
}

export async function confirmMediaUpload(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: { ipAddress: string | null; deviceInfo: string | null }
): Promise<ConfirmUploadReceipt> {
  const rawKey = typeof body.objectKey === "string" ? body.objectKey : "";
  const rawToken = typeof body.confirmToken === "string" ? body.confirmToken : "";
  if (!rawKey || !rawToken) {
    throw new StorageDomainError("VALIDATION_ERROR", "objectKey and confirmToken are required.", 400);
  }

  const parsed = parseAndValidateObjectKey(rawKey);
  const preset = assertObjectKeyAccess(session, parsed, "CONFIRM");
  const token = verifyMediaToken<ConfirmTokenPayload>(rawToken);

  if (
    token.objectKey !== parsed.rawKey ||
    token.userId !== session.userId.toLowerCase() ||
    EXT_TO_MIME[parsed.ext] !== token.expectedMime
  ) {
    throw new StorageDomainError(
      "INVALID_MEDIA_TOKEN",
      "Confirmation token does not match object key or user.",
      403
    );
  }

  if (!parsed.isGlobalAvatar && token.tenantId !== session.activeTenantId.toLowerCase()) {
    throw new StorageDomainError("INVALID_MEDIA_TOKEN", "Tenant mismatch on confirmation token.", 403);
  }

  const info = await inspectStoredObjectHeader(parsed.rawKey);
  if (!info.exists) {
    throw new StorageDomainError(
      "OBJECT_NOT_UPLOADED",
      "Uploaded file was not found in storage bucket.",
      404
    );
  }

  if (info.contentLength <= 0 || info.contentLength > preset.hardMaxBytes) {
    await deleteStoredObject(parsed.rawKey);
    throw new StorageDomainError(
      "PAYLOAD_TOO_LARGE",
      `Stored object (${info.contentLength} bytes) exceeds maximum allowed size (${preset.hardMaxBytes} bytes). Deleted.`,
      413
    );
  }

  if (!verifyMagicBytesForMime(info.headerBytes, token.expectedMime)) {
    await deleteStoredObject(parsed.rawKey);
    throw new StorageDomainError(
      "INVALID_IMAGE_SIGNATURE",
      `Uploaded file bytes do not match ${token.expectedMime} signature. Deleted.`,
      422
    );
  }

  await withTenantContext(session.activeTenantId, async (tx) => {
    await tx.insert(immutableAuditLogs).values({
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "storage",
      actionType: "MEDIA_UPLOAD_VERIFIED",
      entityTable: "media_objects",
      entityId: parsed.fileUuid,
      newValues: {
        objectKey: parsed.rawKey,
        category: preset.category,
        verifiedBytes: info.contentLength,
        contentType: token.expectedMime,
        etag: info.etag,
      },
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });
  });

  return {
    verified: true,
    objectKey: parsed.rawKey,
    viewUrl: buildMediaViewUrl(parsed.rawKey),
    verifiedBytes: info.contentLength,
    contentType: token.expectedMime,
    etag: info.etag,
    message: "Image verified and stored securely in bucket.",
  };
}

export async function deleteMediaObjectForSession(
  session: HydratedSessionPayload,
  rawKeyOrUrl: string
): Promise<{ deletedKey: string }> {
  const parsed = parseAndValidateObjectKey(rawKeyOrUrl);
  assertObjectKeyAccess(session, parsed, "DELETE");
  await deleteStoredObject(parsed.rawKey);
  return { deletedKey: parsed.rawKey };
}

export async function deleteMediaObjectIfOwned(
  session: HydratedSessionPayload,
  previousKeyOrUrl: string | null | undefined
): Promise<void> {
  if (!previousKeyOrUrl) return;
  try {
    await deleteMediaObjectForSession(session, previousKeyOrUrl);
  } catch {
    // Ignore cleanup errors on already-removed or external legacy URLs
  }
}
