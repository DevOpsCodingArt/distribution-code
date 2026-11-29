import type { NextRequest } from "next/server";
import { withPortalApi } from "@/lib/portal/portal-guard";
import { getPortalKhata } from "@/lib/portal/portal-khata-query";

export async function GET(request: NextRequest) {
  return withPortalApi(request, "B2B_ONLY", async (ctx) => {
    const sp = request.nextUrl.searchParams;
    return {
      data: await getPortalKhata(ctx, {
        fromDate: sp.get("from"),
        toDate: sp.get("to"),
      }),
    };
  });
}
