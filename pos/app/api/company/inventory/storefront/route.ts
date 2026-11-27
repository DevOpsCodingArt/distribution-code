import type { NextRequest } from "next/server";
import { withInventoryApiSession } from "@/lib/company/inventory/route-helpers";
import { getStorefrontInventoryData, type InventoryTabScope } from "@/lib/company/inventory/storefront-queries";

export async function GET(request: NextRequest) {
  return withInventoryApiSession(request, async ({ session }) => {
    const rawTab = request.nextUrl.searchParams.get("tab")?.toUpperCase();
    const tab: InventoryTabScope = rawTab === "CATALOG" || rawTab === "PICKERS" ? rawTab : "ALL";
    return { data: await getStorefrontInventoryData(session, { tab }) };
  });
}
