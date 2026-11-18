export type MediaCategory =
  | "LOGO"
  | "AVATAR"
  | "PRODUCT"
  | "CUSTOMER_PHOTO"
  | "CUSTOMER_DOC"
  | "EPOD_SIGNATURE"
  | "CHEQUE"
  | "CLAIM"
  | "GRN"
  | "VISIT";

export type MediaScope = "public" | "private";

export type AllowedImageMime = "image/webp" | "image/jpeg" | "image/png";
export type AllowedImageExt = "webp" | "jpg" | "png";

export class StorageDomainError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "StorageDomainError";
    this.code = code;
    this.status = status;
  }
}

export interface MediaPresetConfig {
  category: MediaCategory;
  scope: MediaScope;
  pathSegment:
    | "logos"
    | "avatars"
    | "products"
    | "customers"
    | "customer-docs"
    | "epod"
    | "cheques"
    | "claims"
    | "grn"
    | "visits";
  maxDimensionPx: number;
  initialQuality: number;
  targetMaxBytes: number;
  hardMaxBytes: number;
  allowedPermissions: readonly string[];
}

export interface ParsedObjectKey {
  rawKey: string;
  scope: MediaScope;
  isGlobalAvatar: boolean;
  tenantId: string | null;
  userId: string | null;
  categorySegment: MediaPresetConfig["pathSegment"];
  customerId: string | null;
  fileUuid: string;
  ext: AllowedImageExt;
}

export interface PresignUploadResult {
  uploadUrl: string;
  objectKey: string;
  viewUrl: string;
  confirmToken: string;
  method: "PUT";
  expiresInSeconds: number;
}

export interface ConfirmUploadReceipt {
  verified: true;
  objectKey: string;
  viewUrl: string;
  verifiedBytes: number;
  contentType: AllowedImageMime;
  etag: string | null;
  message: string;
}
