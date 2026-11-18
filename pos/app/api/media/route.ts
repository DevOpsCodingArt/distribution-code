import { NextResponse, type NextRequest } from "next/server";
import { apiError } from "@/lib/api-response";
import { AuthError, getServerSession } from "@/lib/auth/session";
import { assertObjectKeyAccess, parseAndValidateObjectKey } from "@/lib/storage/media-presets";
import { resolveObjectReadTarget } from "@/lib/storage/s3-storage";
import { StorageDomainError } from "@/lib/storage/types";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";

  try {
    const session = await getServerSession();
    if (!session) {
      return apiError("UNAUTHORIZED", "Authentication required.", 401, fallbackSlug);
    }

    const rawKey = request.nextUrl.searchParams.get("key") ?? "";
    const parsed = parseAndValidateObjectKey(rawKey);
    assertObjectKeyAccess(session, parsed, "READ");

    const ttlSeconds = parsed.scope === "public" ? 3600 : 300;
    const target = await resolveObjectReadTarget(parsed.rawKey, ttlSeconds);

    if (target.kind === "redirect") {
      const res = NextResponse.redirect(target.signedUrl, 307);
      res.headers.set("Cache-Control", "private, no-store, max-age=0");
      return res;
    }

    return new NextResponse(new Uint8Array(target.buffer), {
      status: 200,
      headers: {
        "Content-Type": target.contentType,
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return apiError(err.code, err.message, err.status, fallbackSlug);
    }
    if (err instanceof StorageDomainError) {
      return apiError(err.code, err.message, err.status, fallbackSlug);
    }
    return apiError("INTERNAL_ERROR", "Unable to load media object.", 500, fallbackSlug);
  }
}
