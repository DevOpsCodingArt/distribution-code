import type { NextRequest } from "next/server";
import { checkoutPortalCart } from "@/lib/portal/portal-checkout-service";
import { withPortalApi } from "@/lib/portal/portal-guard";

export async function POST(request: NextRequest) {
  return withPortalApi(request, "ANY", async (ctx, meta) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      data: await checkoutPortalCart(ctx, body, meta),
      status: 201,
    };
  });
}
