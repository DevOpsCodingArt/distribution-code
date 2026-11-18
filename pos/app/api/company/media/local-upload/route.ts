import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api-response";
import {
  isS3StorageConfigured,
  type LocalPutTokenPayload,
  resolveLocalUploadPath,
  verifyMediaToken,
} from "@/lib/storage/s3-storage";
import { StorageDomainError } from "@/lib/storage/types";

export async function PUT(request: NextRequest) {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";

  if (process.env.NODE_ENV === "production" || isS3StorageConfigured()) {
    return apiError(
      "FORBIDDEN",
      "Local upload endpoint is disabled when R2 storage is active.",
      403,
      fallbackSlug
    );
  }

  try {
    const token = request.nextUrl.searchParams.get("token") ?? "";
    const decoded = verifyMediaToken<LocalPutTokenPayload>(token);
    const arrayBuffer = await request.arrayBuffer();
    const byteLength = arrayBuffer.byteLength;

    if (byteLength <= 0 || byteLength > decoded.maxBytes) {
      return apiError(
        "PAYLOAD_TOO_LARGE",
        `Upload payload (${byteLength} bytes) exceeds limit (${decoded.maxBytes} bytes).`,
        413,
        fallbackSlug
      );
    }

    const filePath = resolveLocalUploadPath(decoded.objectKey);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, Buffer.from(arrayBuffer));

    const res = apiSuccess({ stored: true, bytes: byteLength }, 200, fallbackSlug);
    res.headers.set("ETag", `"local-${byteLength}"`);
    return res;
  } catch (err) {
    if (err instanceof StorageDomainError) {
      return apiError(err.code, err.message, err.status, fallbackSlug);
    }
    return NextResponse.json(
      { success: false, data: null, error: { code: "UPLOAD_FAILED", message: "Local upload failed." } },
      { status: 500 }
    );
  }
}
