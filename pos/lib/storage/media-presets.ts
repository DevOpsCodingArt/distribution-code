import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import {
  buildMediaViewUrl,
  EXT_TO_MIME,
  extractRawKeyFromInput,
  MEDIA_PRESETS,
  MIME_TO_EXT,
} from "./preset-catalog";
import {
  StorageDomainError,
  type AllowedImageExt,
  type AllowedImageMime,
  type MediaCategory,
  type MediaPresetConfig,
  type ParsedObjectKey,
} from "./types";

export { buildMediaViewUrl, EXT_TO_MIME, extractRawKeyFromInput, MEDIA_PRESETS, MIME_TO_EXT };

const SEGMENT_TO_PRESET = new Map<string, MediaPresetConfig>(
  Object.values(MEDIA_PRESETS).map((p) => [p.pathSegment, p])
);

const UUID_PART = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const EXT_PART = "(webp|jpg|png)";
const GLOBAL_AVATAR_RE = new RegExp(`^public\\/global\\/avatars\\/(${UUID_PART})\\/(${UUID_PART})\\.${EXT_PART}$`, "i");
const TENANT_STANDARD_RE = new RegExp(
  `^(public|private)\\/(${UUID_PART})\\/(logos|products|customers|customer-docs|epod|cheques|claims|grn|visits)\\/(${UUID_PART})\\.${EXT_PART}$`,
  "i"
);
const TENANT_CUSTOMER_RE = new RegExp(
  `^private\\/(${UUID_PART})\\/(cheques|claims)\\/cust-(${UUID_PART})\\/(${UUID_PART})\\.${EXT_PART}$`,
  "i"
);

export function parseMediaCategory(value: unknown): MediaPresetConfig {
  const s = typeof value === "string" ? value.trim().toUpperCase() : "";
  if (!(s in MEDIA_PRESETS)) {
    throw new StorageDomainError("INVALID_MEDIA_CATEGORY", "Unsupported media category.", 400);
  }
  return MEDIA_PRESETS[s as MediaCategory];
}

export function parseAllowedImageMime(value: unknown): AllowedImageMime {
  const s = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (s !== "image/webp" && s !== "image/jpeg" && s !== "image/png") {
    throw new StorageDomainError(
      "UNSUPPORTED_MEDIA_TYPE",
      "Only image/webp, image/jpeg, and image/png are allowed.",
      415
    );
  }
  return s;
}

export function assertCategoryPermission(
  session: HydratedSessionPayload,
  preset: MediaPresetConfig
): void {
  if (preset.category === "AVATAR") return;

  const permSet = new Set(session.permissions);
  const hasPerm = preset.allowedPermissions.some((p) => permSet.has(p));
  if (!hasPerm) {
    throw new AuthError("FORBIDDEN", 403, `Missing permission for ${preset.category} media.`);
  }

  if (session.orderScope === "SELF_ONLY") {
    if (preset.category !== "CHEQUE" && preset.category !== "CLAIM") {
      throw new AuthError("FORBIDDEN", 403, "Portal accounts can only upload claim or cheque media.");
    }
    if (!session.linkedCustomerId) {
      throw new AuthError("FORBIDDEN", 403, "Portal account is missing linked customer profile.");
    }
  }
}

export function buildCanonicalObjectKey(
  session: HydratedSessionPayload,
  preset: MediaPresetConfig,
  mimeType: AllowedImageMime,
  fileUuid: string
): string {
  const ext = MIME_TO_EXT[mimeType];
  if (preset.category === "AVATAR") {
    return `public/global/avatars/${session.userId.toLowerCase()}/${fileUuid.toLowerCase()}.${ext}`;
  }
  if (preset.scope === "private" && session.orderScope === "SELF_ONLY" && session.linkedCustomerId) {
    return `private/${session.activeTenantId.toLowerCase()}/${preset.pathSegment}/cust-${session.linkedCustomerId.toLowerCase()}/${fileUuid.toLowerCase()}.${ext}`;
  }
  return `${preset.scope}/${session.activeTenantId.toLowerCase()}/${preset.pathSegment}/${fileUuid.toLowerCase()}.${ext}`;
}

export function parseAndValidateObjectKey(rawInput: string): ParsedObjectKey {
  const rawKey = extractRawKeyFromInput(rawInput);
  if (!rawKey || rawKey.includes("..") || rawKey.includes("\\") || rawKey.startsWith("/")) {
    throw new StorageDomainError("INVALID_OBJECT_KEY", "Invalid or unsafe media object key.", 400);
  }

  const avatarMatch = GLOBAL_AVATAR_RE.exec(rawKey);
  if (avatarMatch) {
    return {
      rawKey: rawKey.toLowerCase(),
      scope: "public",
      isGlobalAvatar: true,
      tenantId: null,
      userId: avatarMatch[1].toLowerCase(),
      categorySegment: "avatars",
      customerId: null,
      fileUuid: avatarMatch[2].toLowerCase(),
      ext: avatarMatch[3].toLowerCase() as AllowedImageExt,
    };
  }

  const custMatch = TENANT_CUSTOMER_RE.exec(rawKey);
  if (custMatch) {
    return {
      rawKey: rawKey.toLowerCase(),
      scope: "private",
      isGlobalAvatar: false,
      tenantId: custMatch[1].toLowerCase(),
      userId: null,
      categorySegment: custMatch[2].toLowerCase() as MediaPresetConfig["pathSegment"],
      customerId: custMatch[3].toLowerCase(),
      fileUuid: custMatch[4].toLowerCase(),
      ext: custMatch[5].toLowerCase() as AllowedImageExt,
    };
  }

  const stdMatch = TENANT_STANDARD_RE.exec(rawKey);
  if (stdMatch) {
    const scope = stdMatch[1].toLowerCase() as "public" | "private";
    const segment = stdMatch[3].toLowerCase() as MediaPresetConfig["pathSegment"];
    const preset = SEGMENT_TO_PRESET.get(segment);
    if (!preset || preset.scope !== scope) {
      throw new StorageDomainError("INVALID_OBJECT_KEY", "Key scope does not match category.", 400);
    }
    return {
      rawKey: rawKey.toLowerCase(),
      scope,
      isGlobalAvatar: false,
      tenantId: stdMatch[2].toLowerCase(),
      userId: null,
      categorySegment: segment,
      customerId: null,
      fileUuid: stdMatch[4].toLowerCase(),
      ext: stdMatch[5].toLowerCase() as AllowedImageExt,
    };
  }

  throw new StorageDomainError("INVALID_OBJECT_KEY", "Malformed media object key.", 400);
}

export function assertObjectKeyAccess(
  session: HydratedSessionPayload,
  parsed: ParsedObjectKey,
  mode: "READ" | "CONFIRM" | "DELETE"
): MediaPresetConfig {
  const preset = SEGMENT_TO_PRESET.get(parsed.categorySegment);
  if (!preset) {
    throw new StorageDomainError("INVALID_OBJECT_KEY", "Unknown media category segment.", 400);
  }

  if (parsed.isGlobalAvatar) {
    if (mode !== "READ" && session.userId.toLowerCase() !== parsed.userId) {
      throw new AuthError("FORBIDDEN", 403, "Cannot modify another user's avatar.");
    }
    return preset;
  }

  if (session.activeTenantId.toLowerCase() !== parsed.tenantId) {
    throw new AuthError("FORBIDDEN", 403, "Cross-tenant media access denied.");
  }

  if (parsed.scope === "public" && mode === "READ") {
    return preset;
  }

  assertCategoryPermission(session, preset);

  if (session.orderScope === "SELF_ONLY") {
    const linked = session.linkedCustomerId?.toLowerCase() ?? null;
    if (!linked || parsed.customerId !== linked) {
      throw new AuthError(
        "FORBIDDEN",
        403,
        "Self-service buyers can only access their own customer media."
      );
    }
  }

  return preset;
}

export function verifyMagicBytesForMime(
  header: Uint8Array,
  expectedMime: AllowedImageMime
): boolean {
  if (expectedMime === "image/webp") {
    return (
      header.length >= 12 &&
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46 &&
      header[8] === 0x57 &&
      header[9] === 0x45 &&
      header[10] === 0x42 &&
      header[11] === 0x50
    );
  }
  if (expectedMime === "image/jpeg") {
    return header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  }
  if (expectedMime === "image/png") {
    return (
      header.length >= 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47 &&
      header[4] === 0x0d &&
      header[5] === 0x0a &&
      header[6] === 0x1a &&
      header[7] === 0x0a
    );
  }
  return false;
}
