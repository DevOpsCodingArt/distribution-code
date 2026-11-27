import { compressImageForCategory, type CompressedImageResult } from "./image-compress";
import {
  StorageDomainError,
  type ConfirmUploadReceipt,
  type MediaCategory,
  type PresignUploadResult,
} from "./types";

export type UploadLifecycleStage =
  | "IDLE"
  | "COMPRESSING"
  | "PRESIGNING"
  | "UPLOADING"
  | "CONFIRMING"
  | "VERIFIED"
  | "ERROR";

export interface CompletedMediaUpload {
  receipt: ConfirmUploadReceipt;
  compression: CompressedImageResult;
}

async function fetchMediaApiWithRetry<T>(
  url: string,
  init: RequestInit,
  hasRetried = false
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });

  if (response.status === 401 && !hasRetried) {
    await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
    }).catch(() => null);
    return fetchMediaApiWithRetry<T>(url, init, true);
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new StorageDomainError(
        "UNAUTHORIZED",
        "Session expired — please sign in again to upload images.",
        401
      );
    }
    const errJson = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string } | null;
    } | null;
    throw new StorageDomainError(
      errJson?.error?.code ?? "UPLOAD_REQUEST_FAILED",
      errJson?.error?.message ?? `Storage request failed (${response.status}).`,
      response.status
    );
  }

  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: T | null;
    error?: { code?: string; message?: string } | null;
  } | null;

  if (!payload?.success || payload.data == null) {
    throw new StorageDomainError(
      payload?.error?.code ?? "INVALID_RESPONSE",
      payload?.error?.message ?? "Invalid server response.",
      response.status
    );
  }

  return payload.data;
}

function putBlobDirectWithProgress(
  uploadUrl: string,
  blob: Blob,
  mimeType: string,
  onProgress: (pct: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", mimeType);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(
          new StorageDomainError(
            "DIRECT_PUT_FAILED",
            `Direct bucket upload failed (HTTP ${xhr.status}).`,
            xhr.status || 500
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new StorageDomainError(
          "NETWORK_UPLOAD_ERROR",
          "Network error while uploading directly to storage bucket.",
          502
        )
      );
    };

    xhr.send(blob);
  });
}

async function executeDirectUpload(params: {
  file: File;
  category: MediaCategory;
  previousUnsavedKey?: string | null;
  setStage?: (stage: UploadLifecycleStage) => void;
  setProgressPct?: (pct: number) => void;
}): Promise<CompletedMediaUpload> {
  params.setProgressPct?.(0);
  params.setStage?.("COMPRESSING");
  const compression = await compressImageForCategory(params.file, params.category);

  params.setStage?.("PRESIGNING");
  const presign = await fetchMediaApiWithRetry<PresignUploadResult>(
    "/api/company/media/presign",
    {
      method: "POST",
      body: JSON.stringify({
        category: params.category,
        mimeType: compression.mimeType,
        fileSizeBytes: compression.compressedBytes,
      }),
    }
  );

  params.setStage?.("UPLOADING");
  await putBlobDirectWithProgress(
    presign.uploadUrl,
    compression.blob,
    compression.mimeType,
    (pct) => params.setProgressPct?.(pct)
  );

  params.setStage?.("CONFIRMING");
  const receipt = await fetchMediaApiWithRetry<ConfirmUploadReceipt>(
    "/api/company/media/confirm",
    {
      method: "POST",
      body: JSON.stringify({
        objectKey: presign.objectKey,
        confirmToken: presign.confirmToken,
      }),
    }
  );

  if (params.previousUnsavedKey && params.previousUnsavedKey !== receipt.objectKey) {
    await deleteUploadedMediaKey(params.previousUnsavedKey);
  }

  params.setStage?.("VERIFIED");
  return { receipt, compression };
}

export async function uploadDeferredMediaFile(
  file: File,
  category: MediaCategory
): Promise<string> {
  const res = await executeDirectUpload({ file, category });
  return res.receipt.objectKey;
}

export async function runDirectImageUploadFlow(params: {
  file: File;
  category: MediaCategory;
  previousUnsavedKey: string | null;
  setStage: (stage: UploadLifecycleStage) => void;
  setProgressPct: (pct: number) => void;
  setErrorText: (msg: string | null) => void;
  onSuccess: (res: CompletedMediaUpload) => void;
}): Promise<void> {
  params.setErrorText(null);
  try {
    const res = await executeDirectUpload({
      file: params.file,
      category: params.category,
      previousUnsavedKey: params.previousUnsavedKey,
      setStage: params.setStage,
      setProgressPct: params.setProgressPct,
    });
    params.onSuccess(res);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Image upload failed.";
    params.setErrorText(msg);
    params.setStage("ERROR");
  }
}

export async function deleteUploadedMediaKey(objectKey: string): Promise<void> {
  if (!objectKey) return;
  await fetchMediaApiWithRetry<{ deletedKey: string }>(
    `/api/company/media?key=${encodeURIComponent(objectKey)}`,
    { method: "DELETE" }
  ).catch(() => null);
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
