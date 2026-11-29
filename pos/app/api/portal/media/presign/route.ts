import type { NextRequest } from "next/server";
import { withPortalApi } from "@/lib/portal/portal-guard";
import { presignMediaUpload } from "@/lib/storage/media-service";
import { StorageDomainError } from "@/lib/storage/types";
import { PortalDomainError } from "@/lib/portal/portal-types";

export async function POST(request: NextRequest) {
  return withPortalApi(request, "B2B_ONLY", async (ctx) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      const data = await presignMediaUpload(ctx.session, { ...body, category: "CLAIM" });
      return { data };
    } catch (err) {
      if (err instanceof StorageDomainError) {
        throw new PortalDomainError(err.code, err.message, err.status);
      }
      throw err;
    }
  });
}
