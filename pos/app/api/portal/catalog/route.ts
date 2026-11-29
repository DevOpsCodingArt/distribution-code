import type { NextRequest } from "next/server";
import { getPortalCatalog } from "@/lib/portal/portal-catalog-query";
import { withPortalApi } from "@/lib/portal/portal-guard";

export async function GET(request: NextRequest) {
  return withPortalApi(request, "ANY", async (ctx) => {
    const sp = request.nextUrl.searchParams;
    const data = await getPortalCatalog(ctx, {
      search: sp.get("search"),
      category: sp.get("category"),
      inStockOnly: sp.get("inStock") === "1",
    });
    return { data };
  });
}
