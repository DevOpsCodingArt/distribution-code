import type { NextRequest } from "next/server";
import { withInventoryApiSession } from "@/lib/company/inventory/route-helpers";
import { getStorefrontInventoryData } from "@/lib/company/inventory/storefront-queries";

export async function GET(request: NextRequest) {
  return withInventoryApiSession(request, async ({ session }) => {
    return { data: await getStorefrontInventoryData(session) };
  });
}
