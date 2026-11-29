import type { NextRequest } from "next/server";
import { withPortalApi } from "@/lib/portal/portal-guard";
import { listPortalOrders } from "@/lib/portal/portal-orders-query";

export async function GET(request: NextRequest) {
  return withPortalApi(request, "ANY", async (ctx) => ({
    data: await listPortalOrders(ctx),
  }));
}
