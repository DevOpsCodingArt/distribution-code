import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import {
  buildCanonicalObjectKey,
  MEDIA_PRESETS,
  parseAndValidateObjectKey,
  verifyMagicBytesForMime,
} from "@/lib/storage/media-presets";
import { inspectStoredObjectHeader, isS3StorageConfigured, resolveLocalUploadPath } from "@/lib/storage/s3-storage";
import type { AllowedImageMime, MediaCategory } from "@/lib/storage/types";

let cachedClient: S3Client | null = null;

function getSeedS3(): { client: S3Client; bucket: string } {
  if (!cachedClient) {
    cachedClient = new S3Client({
      region: process.env.STORAGE_REGION?.trim() || "auto",
      endpoint: process.env.STORAGE_ENDPOINT!.trim(),
      credentials: {
        accessKeyId: process.env.STORAGE_ACCESS_KEY_ID!.trim(),
        secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY!.trim(),
      },
    });
  }
  return { client: cachedClient, bucket: process.env.STORAGE_BUCKET!.trim() };
}

function detectMimeFromBytes(buf: Buffer): AllowedImageMime | null {
  const head = new Uint8Array(buf.buffer, buf.byteOffset, Math.min(12, buf.length));
  if (verifyMagicBytesForMime(head, "image/jpeg")) return "image/jpeg";
  if (verifyMagicBytesForMime(head, "image/png")) return "image/png";
  if (verifyMagicBytesForMime(head, "image/webp")) return "image/webp";
  return null;
}

async function fetchImageBuffer(urls: readonly string[]): Promise<{ buffer: Buffer; mime: AllowedImageMime }> {
  let lastErr = "No image URLs provided.";
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "NexaPOS-DemoSeed/1.0 (+https://almeezan.local)",
          Accept: "image/jpeg,image/png,image/webp,*/*",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        lastErr = `HTTP ${res.status} for ${url}`;
        continue;
      }
      const arr = await res.arrayBuffer();
      const buffer = Buffer.from(arr);
      const mime = detectMimeFromBytes(buffer);
      if (!mime) {
        lastErr = `Invalid image magic bytes for ${url}`;
        continue;
      }
      return { buffer, mime };
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(`Failed to download seed image: ${lastErr}`);
}

export async function isCanonicalKeyAlreadyStored(existingKey: string | null | undefined): Promise<boolean> {
  if (!existingKey) return false;
  try {
    const parsed = parseAndValidateObjectKey(existingKey);
    const info = await inspectStoredObjectHeader(parsed.rawKey);
    return info.exists && info.contentLength > 0;
  } catch {
    return false;
  }
}

export async function downloadAndUploadSeedMedia(params: {
  session: HydratedSessionPayload;
  category: MediaCategory;
  candidateUrls: readonly string[];
  existingKey?: string | null;
}): Promise<{ objectKey: string; uploaded: boolean; bytes: number }> {
  if (await isCanonicalKeyAlreadyStored(params.existingKey)) {
    return { objectKey: params.existingKey!, uploaded: false, bytes: 0 };
  }

  const preset = MEDIA_PRESETS[params.category];
  const { buffer, mime } = await fetchImageBuffer(params.candidateUrls);
  if (buffer.length > preset.hardMaxBytes) {
    throw new Error(
      `Seed image (${Math.round(buffer.length / 1024)} KB) exceeds ${Math.round(preset.hardMaxBytes / 1024)} KB cap for ${params.category}.`
    );
  }

  const objectKey = buildCanonicalObjectKey(params.session, preset, mime, randomUUID());

  if (isS3StorageConfigured()) {
    const { client, bucket } = getSeedS3();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: buffer,
        ContentType: mime,
      })
    );
  } else {
    const targetPath = resolveLocalUploadPath(objectKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, buffer);
  }

  return { objectKey, uploaded: true, bytes: buffer.length };
}
