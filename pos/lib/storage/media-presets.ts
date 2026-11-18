import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import {
  StorageDomainError,
  type AllowedImageExt,
  type AllowedImageMime,
  type MediaCategory,
  type MediaPresetConfig,
  type ParsedObjectKey,
} from "./types";

export const MIME_TO_EXT: Record<AllowedImageMime, AllowedImageExt> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

export const EXT_TO_MIME: Record<AllowedImageExt, AllowedImageMime> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  png: "image/png",
};

export const MEDIA_PRESETS: Record<MediaCategory, MediaPresetConfig> = {
  LOGO: {
    category: "LOGO",
    scope: "public",
    pathSegment: "logos",
    maxDimensionPx: 512,
    initialQuality: 0.86,
    targetMaxBytes: 150 * 1024,
    hardMaxBytes: 512 * 1024,
    allowedPermissions: ["settings.white_label", "rbac.manage_users"],
  },
  AVATAR: {
    category: "AVATAR",
    scope: "public",
    pathSegment: "avatars",
    maxDimensionPx: 512,
    initialQuality: 0.82,
    targetMaxBytes: 150 * 1024,
    hardMaxBytes: 512 * 1024,
    allowedPermissions: [],
  },
  PRODUCT: {
    category: "PRODUCT",
    scope: "public",
    pathSegment: "products",
    maxDimensionPx: 1024,
    initialQuality: 0.82,
    targetMaxBytes: 250 * 1024,
    hardMaxBytes: 1024 * 1024,
    allowedPermissions: ["inventory.blind_grn", "rbac.manage_users"],
  },
  EPOD_SIGNATURE: {
    category: "EPOD_SIGNATURE",
    scope: "private",
    pathSegment: "epod",
    maxDimensionPx: 512,
    initialQuality: 0.85,
    targetMaxBytes: 80 * 1024,
    hardMaxBytes: 300 * 1024,
    allowedPermissions: ["dispatch.manage_epod", "rbac.manage_users"],
  },
  CHEQUE: {
    category: "CHEQUE",
    scope: "private",
    pathSegment: "cheques",
    maxDimensionPx: 1280,
    initialQuality: 0.8,
    targetMaxBytes: 350 * 1024,
    hardMaxBytes: 1536 * 1024,
    allowedPermissions: [
      "finance.roznamcha",
      "dispatch.manage_epod",
      "khata.manage_ledgers",
      "orders.scope_any_customer",
      "portal.b2b_order",
      "rbac.manage_users",
    ],
  },
  CLAIM: {
    category: "CLAIM",
    scope: "private",
    pathSegment: "claims",
    maxDimensionPx: 1280,
    initialQuality: 0.78,
    targetMaxBytes: 300 * 1024,
    hardMaxBytes: 1536 * 1024,
    allowedPermissions: [
      "claims.inspect",
      "dispatch.manage_epod",
      "orders.soft_lock",
      "pos.counter_bill",
      "portal.b2b_order",
      "portal.b2c_shop",
      "rbac.manage_users",
    ],
  },
  GRN: {
    category: "GRN",
    scope: "private",
    pathSegment: "grn",
    maxDimensionPx: 1280,
    initialQuality: 0.78,
    targetMaxBytes: 300 * 1024,
    hardMaxBytes: 1536 * 1024,
    allowedPermissions: ["inventory.blind_grn", "rbac.manage_users"],
  },
  VISIT: {
    category: "VISIT",
    scope: "private",
    pathSegment: "visits",
    maxDimensionPx: 1024,
    initialQuality: 0.76,
    targetMaxBytes: 250 * 1024,
    hardMaxBytes: 1024 * 1024,
    allowedPermissions: [
      "orders.soft_lock",
      "customers.manage_b2b",
      "orders.scope_any_customer",
      "rbac.manage_users",
    ],
  },
};

const SEGMENT_TO_PRESET = new Map<string, MediaPresetConfig>(
  Object.values(MEDIA_PRESETS).map((p) => [p.pathSegment, p])
);

const GLOBAL_AVATAR_RE =
  /^public\/global\/avatars\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(webp|jpg|png)$/i;
const TENANT_STANDARD_RE =
  /^(public|private)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(logos|products|epod|cheques|claims|grn|visits)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(webp|jpg|png)$/i;
const TENANT_CUSTOMER_RE =
  /^private\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(cheques|claims)\/cust-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(webp|jpg|png)$/i;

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

export function extractRawKeyFromInput(keyOrUrl: string): string {
  const trimmed = keyOrUrl.trim();
  if (trimmed.startsWith("/api/media")) {
    const qIdx = trimmed.indexOf("?");
    if (qIdx >= 0) {
      const params = new URLSearchParams(trimmed.slice(qIdx + 1));
      return (params.get("key") ?? "").trim();
    }
  }
  return trimmed;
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

export function buildMediaViewUrl(objectKeyOrUrl: string): string {
  const key = extractRawKeyFromInput(objectKeyOrUrl);
  if (!key) return "";
  if (key.startsWith("public/")) {
    return `/api/media/public?key=${encodeURIComponent(key)}`;
  }
  return `/api/media?key=${encodeURIComponent(key)}`;
}
