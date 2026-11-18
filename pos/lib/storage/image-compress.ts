import { MEDIA_PRESETS } from "./preset-catalog";
import { StorageDomainError, type AllowedImageMime, type MediaCategory } from "./types";

const MAX_SOURCE_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_INPUT_MIMES = new Set<string>(["image/webp", "image/jpeg", "image/png"]);

export interface CompressedImageResult {
  blob: Blob;
  mimeType: AllowedImageMime;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

interface DecodedSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImageWithFallback(file: File): Promise<DecodedSource> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    }
  }

  return new Promise<DecodedSource>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        resolve({
          source: img,
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
          cleanup: () => undefined,
        });
      };
      img.onerror = () => {
        reject(new StorageDomainError("DECODE_FAILED", "Unable to decode selected image file.", 400));
      };
      img.src = typeof reader.result === "string" ? reader.result : "";
    };
    reader.onerror = () => {
      reject(new StorageDomainError("DECODE_FAILED", "Unable to read selected image file.", 400));
    };
    reader.readAsDataURL(file);
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export async function compressImageForCategory(
  file: File,
  category: MediaCategory
): Promise<CompressedImageResult> {
  const inputMime = file.type.trim().toLowerCase();
  if (!ALLOWED_INPUT_MIMES.has(inputMime)) {
    throw new StorageDomainError(
      "UNSUPPORTED_MEDIA_TYPE",
      "Only WebP, JPEG, and PNG images are allowed (SVG and other formats are blocked).",
      415
    );
  }
  if (file.size <= 0 || file.size > MAX_SOURCE_FILE_BYTES) {
    throw new StorageDomainError(
      "PAYLOAD_TOO_LARGE",
      "Source image must be between 1 byte and 15 MB.",
      413
    );
  }

  const preset = MEDIA_PRESETS[category];
  const decoded = await decodeImageWithFallback(file);

  try {
    const maxEdge = Math.max(decoded.width, decoded.height, 1);
    const scale = maxEdge > preset.maxDimensionPx ? preset.maxDimensionPx / maxEdge : 1;
    const targetWidth = Math.max(1, Math.round(decoded.width * scale));
    const targetHeight = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new StorageDomainError("CANVAS_UNAVAILABLE", "Browser 2D canvas unavailable.", 500);
    }
    ctx.drawImage(decoded.source, 0, 0, targetWidth, targetHeight);

    const qualities = [preset.initialQuality, 0.72, 0.62];
    let bestBlob: Blob | null = null;
    let resolvedMime: AllowedImageMime = "image/webp";

    const tryStep = async (idx: number): Promise<void> => {
      if (idx >= qualities.length) return;
      const q = qualities[idx];
      let candidate = await canvasToBlob(canvas, "image/webp", q);
      let candidateMime: AllowedImageMime = "image/webp";

      if (!candidate || candidate.type !== "image/webp") {
        candidate = await canvasToBlob(canvas, "image/jpeg", q);
        candidateMime = "image/jpeg";
      }

      if (candidate) {
        bestBlob = candidate;
        resolvedMime = candidateMime;
        if (candidate.size <= preset.targetMaxBytes) {
          return;
        }
      }
      await tryStep(idx + 1);
    };

    await tryStep(0);

    if (!bestBlob) {
      throw new StorageDomainError("ENCODE_FAILED", "Unable to compress image.", 500);
    }
    const finalBlob: Blob = bestBlob;
    if (finalBlob.size > preset.hardMaxBytes) {
      throw new StorageDomainError(
        "PAYLOAD_TOO_LARGE",
        `Compressed image (${Math.round(finalBlob.size / 1024)} KB) still exceeds ${Math.round(preset.hardMaxBytes / 1024)} KB maximum.`,
        413
      );
    }

    return {
      blob: finalBlob,
      mimeType: resolvedMime,
      originalBytes: file.size,
      compressedBytes: finalBlob.size,
      width: targetWidth,
      height: targetHeight,
    };
  } finally {
    decoded.cleanup();
  }
}
