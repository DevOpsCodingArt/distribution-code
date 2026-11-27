import { createHmac, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { EXT_TO_MIME, parseAndValidateObjectKey } from "./media-presets";
import { StorageDomainError, type AllowedImageMime } from "./types";

interface S3EnvConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

let cachedS3Client: { key: string; client: S3Client } | null = null;

function readS3Config(): S3EnvConfig | null {
  const endpoint = process.env.STORAGE_ENDPOINT?.trim() ?? "";
  const bucket = process.env.STORAGE_BUCKET?.trim() ?? "";
  const accessKeyId = process.env.STORAGE_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = process.env.STORAGE_SECRET_ACCESS_KEY?.trim() ?? "";
  const region = process.env.STORAGE_REGION?.trim() || "auto";
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }
  return { endpoint, region, bucket, accessKeyId, secretAccessKey };
}

export function isS3StorageConfigured(): boolean {
  return readS3Config() !== null;
}

function getS3ClientAndBucket(): { client: S3Client; bucket: string } {
  const cfg = readS3Config();
  if (!cfg) {
    throw new StorageDomainError(
      "STORAGE_NOT_CONFIGURED",
      "Cloudflare R2 storage environment variables are not configured.",
      500
    );
  }
  const cacheKey = `${cfg.endpoint}|${cfg.bucket}|${cfg.accessKeyId}`;
  if (!cachedS3Client || cachedS3Client.key !== cacheKey) {
    cachedS3Client = {
      key: cacheKey,
      client: new S3Client({
        region: cfg.region,
        endpoint: cfg.endpoint,
        credentials: {
          accessKeyId: cfg.accessKeyId,
          secretAccessKey: cfg.secretAccessKey,
        },
      }),
    };
  }
  return { client: cachedS3Client.client, bucket: cfg.bucket };
}

function getHmacSecret(): string {
  const configured = process.env.AUTH_JWT_SECRET?.trim() ?? "";
  if (configured.length >= 32) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new StorageDomainError(
      "STORAGE_NOT_CONFIGURED",
      "AUTH_JWT_SECRET (>= 32 chars) is required in production.",
      500
    );
  }
  return configured || "dev-fallback-storage-hmac-secret-32chars";
}

export function signMediaToken<T extends object>(payload: T): string {
  const dataB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getHmacSecret()).update(dataB64).digest("base64url");
  return `${dataB64}.${sig}`;
}

export function verifyMediaToken<T extends { exp: number }>(token: string): T {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new StorageDomainError("INVALID_MEDIA_TOKEN", "Malformed upload token.", 401);
  }
  const expectedSig = createHmac("sha256", getHmacSecret()).update(parts[0]).digest("base64url");
  const a = Buffer.from(parts[1], "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new StorageDomainError("INVALID_MEDIA_TOKEN", "Invalid upload token signature.", 401);
  }
  const decoded = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as T;
  if (!decoded.exp || Date.now() > decoded.exp) {
    throw new StorageDomainError("EXPIRED_MEDIA_TOKEN", "Upload token has expired.", 401);
  }
  return decoded;
}

export function resolveLocalUploadPath(rawKey: string): string {
  const parsed = parseAndValidateObjectKey(rawKey);
  const rootDir = path.resolve(process.cwd(), ".uploads");
  const targetPath = path.resolve(rootDir, ...parsed.rawKey.split("/"));
  if (!targetPath.startsWith(`${rootDir}${path.sep}`)) {
    throw new StorageDomainError("INVALID_OBJECT_KEY", "Path traversal blocked.", 400);
  }
  return targetPath;
}

export interface LocalPutTokenPayload {
  objectKey: string;
  contentType: AllowedImageMime;
  maxBytes: number;
  exp: number;
}

export async function createPresignedPutUrl(params: {
  objectKey: string;
  contentType: AllowedImageMime;
  maxBytes: number;
  expiresInSeconds?: number;
}): Promise<string> {
  const ttl = params.expiresInSeconds ?? 60;
  if (isS3StorageConfigured()) {
    const { client, bucket } = getS3ClientAndBucket();
    const cmd = new PutObjectCommand({
      Bucket: bucket,
      Key: params.objectKey,
      ContentType: params.contentType,
    });
    return getSignedUrl(client, cmd, { expiresIn: ttl });
  }

  if (process.env.NODE_ENV === "production") {
    throw new StorageDomainError(
      "STORAGE_NOT_CONFIGURED",
      "R2 storage credentials are required in production.",
      500
    );
  }

  const localToken = signMediaToken<LocalPutTokenPayload>({
    objectKey: params.objectKey,
    contentType: params.contentType,
    maxBytes: params.maxBytes,
    exp: Date.now() + ttl * 1000,
  });
  return `/api/company/media/local-upload?token=${encodeURIComponent(localToken)}`;
}

export async function inspectStoredObjectHeader(objectKey: string): Promise<{
  exists: boolean;
  contentLength: number;
  etag: string | null;
  headerBytes: Uint8Array;
}> {
  const parsed = parseAndValidateObjectKey(objectKey);

  if (isS3StorageConfigured()) {
    const { client, bucket } = getS3ClientAndBucket();
    try {
      const [headRes, rangeRes] = await Promise.all([
        client.send(new HeadObjectCommand({ Bucket: bucket, Key: parsed.rawKey })),
        client.send(
          new GetObjectCommand({
            Bucket: bucket,
            Key: parsed.rawKey,
            Range: "bytes=0-11",
          })
        ),
      ]);
      const byteArr = rangeRes.Body ? await rangeRes.Body.transformToByteArray() : new Uint8Array(0);
      return {
        exists: true,
        contentLength: Number(headRes.ContentLength ?? 0),
        etag: headRes.ETag ? headRes.ETag.replace(/"/g, "") : null,
        headerBytes: byteArr.slice(0, 12),
      };
    } catch {
      return { exists: false, contentLength: 0, etag: null, headerBytes: new Uint8Array(0) };
    }
  }

  const filePath = resolveLocalUploadPath(parsed.rawKey);
  try {
    const stat = await fs.stat(filePath);
    const handle = await fs.open(filePath, "r");
    const buf = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buf, 0, 12, 0);
    await handle.close();
    return {
      exists: true,
      contentLength: stat.size,
      etag: `local-${stat.size}-${Math.trunc(stat.mtimeMs)}`,
      headerBytes: new Uint8Array(buf.buffer, buf.byteOffset, bytesRead),
    };
  } catch {
    return { exists: false, contentLength: 0, etag: null, headerBytes: new Uint8Array(0) };
  }
}

export async function deleteStoredObject(objectKey: string): Promise<void> {
  const parsed = parseAndValidateObjectKey(objectKey);
  if (isS3StorageConfigured()) {
    const { client, bucket } = getS3ClientAndBucket();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: parsed.rawKey })).catch(() => undefined);
    return;
  }
  const filePath = resolveLocalUploadPath(parsed.rawKey);
  await fs.unlink(filePath).catch(() => undefined);
}

export async function resolveObjectReadTarget(
  objectKey: string,
  expiresInSeconds: number
): Promise<
  | { kind: "redirect"; signedUrl: string }
  | { kind: "buffer"; buffer: Buffer; contentType: AllowedImageMime }
> {
  const parsed = parseAndValidateObjectKey(objectKey);
  const contentType = EXT_TO_MIME[parsed.ext];

  if (isS3StorageConfigured()) {
    const { client, bucket } = getS3ClientAndBucket();
    const cmd = new GetObjectCommand({
      Bucket: bucket,
      Key: parsed.rawKey,
      ResponseContentType: contentType,
    });
    const signedUrl = await getSignedUrl(client, cmd, { expiresIn: expiresInSeconds });
    return { kind: "redirect", signedUrl };
  }

  const filePath = resolveLocalUploadPath(parsed.rawKey);
  try {
    const buffer = await fs.readFile(filePath);
    return { kind: "buffer", buffer, contentType };
  } catch {
    throw new StorageDomainError("MEDIA_NOT_FOUND", "Media object not found.", 404);
  }
}
