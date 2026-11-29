import type { NextRequest } from "next/server";
import { withPortalApi } from "@/lib/portal/portal-guard";
import { getPortalOrderReceipt } from "@/lib/portal/portal-orders-query";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withPortalApi(request, "ANY", async (ctx) => {
    const { id } = await context.params;
    return { data: await getPortalOrderReceipt(ctx, id) };
  });
}
