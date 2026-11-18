import type { AllowedImageExt, AllowedImageMime, MediaCategory, MediaPresetConfig } from "./types";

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
    allowedPermissions: ["orders.soft_lock", "customers.manage_b2b", "orders.scope_any_customer", "rbac.manage_users"],
  },
  CUSTOMER_PHOTO: {
    category: "CUSTOMER_PHOTO",
    scope: "public",
    pathSegment: "customers",
    maxDimensionPx: 1024,
    initialQuality: 0.82,
    targetMaxBytes: 250 * 1024,
    hardMaxBytes: 1024 * 1024,
    allowedPermissions: ["customers.manage_b2b", "customers.manage_b2c", "orders.scope_any_customer", "pos.counter_bill", "rbac.manage_users"],
  },
  CUSTOMER_DOC: {
    category: "CUSTOMER_DOC",
    scope: "private",
    pathSegment: "customer-docs",
    maxDimensionPx: 1280,
    initialQuality: 0.82,
    targetMaxBytes: 350 * 1024,
    hardMaxBytes: 1536 * 1024,
    allowedPermissions: ["customers.manage_b2b", "customers.manage_b2c", "orders.scope_any_customer", "rbac.manage_users"],
  },
};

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

export function buildMediaViewUrl(objectKeyOrUrl: string): string {
  const key = extractRawKeyFromInput(objectKeyOrUrl);
  if (!key) return "";
  if (key.startsWith("public/")) {
    return `/api/media/public?key=${encodeURIComponent(key)}`;
  }
  return `/api/media?key=${encodeURIComponent(key)}`;
}
