import type { NextRequest } from "next/server";
import { withPortalApi } from "@/lib/portal/portal-guard";
import { PortalDomainError } from "@/lib/portal/portal-types";
import { confirmMediaUpload } from "@/lib/storage/media-service";
import { StorageDomainError } from "@/lib/storage/types";

export async function POST(request: NextRequest) {
  return withPortalApi(request, "B2B_ONLY", async (ctx, meta) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      const data = await confirmMediaUpload(ctx.session, body, {
        ipAddress: meta.ipAddress,
        deviceInfo: meta.deviceInfo,
      });
      return { data };
    } catch (err) {
      if (err instanceof StorageDomainError) {
        throw new PortalDomainError(err.code, err.message, err.status);
      }
      throw err;
    }
  });
}
