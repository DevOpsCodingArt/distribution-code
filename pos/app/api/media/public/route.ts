import { NextResponse, type NextRequest } from "next/server";
import { apiError } from "@/lib/api-response";
import { parseAndValidateObjectKey } from "@/lib/storage/media-presets";
import { resolveObjectReadTarget } from "@/lib/storage/s3-storage";
import { StorageDomainError } from "@/lib/storage/types";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";

  try {
    const rawKey = request.nextUrl.searchParams.get("key") ?? "";
    const parsed = parseAndValidateObjectKey(rawKey);

    if (parsed.scope !== "public") {
      return apiError(
        "FORBIDDEN",
        "Private media objects cannot be accessed via the public media endpoint.",
        403,
        fallbackSlug
      );
    }

    const target = await resolveObjectReadTarget(parsed.rawKey, 3600);
    if (target.kind === "redirect") {
      const res = NextResponse.redirect(target.signedUrl, 307);
      res.headers.set("Cache-Control", "public, max-age=3600, s-maxage=3600");
      return res;
    }

    return new NextResponse(new Uint8Array(target.buffer), {
      status: 200,
      headers: {
        "Content-Type": target.contentType,
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
      },
    });
  } catch (err) {
    if (err instanceof StorageDomainError) {
      return apiError(err.code, err.message, err.status, fallbackSlug);
    }
    return apiError("INTERNAL_ERROR", "Unable to load public media.", 500, fallbackSlug);
  }
}
