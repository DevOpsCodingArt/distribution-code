import type { NextRequest } from "next/server";
import { handleOrderAction } from "@/lib/company/sales/order-lifecycle-mutations";
import { createSaleOrOrder } from "@/lib/company/sales/pos-order-mutations";
import { processCounterReturnRefund } from "@/lib/company/sales/pos-return-service";
import { readSalesJsonBody, withSalesApiSession } from "@/lib/company/sales/sales-route-helpers";
import { getShopWorkspaceData } from "@/lib/company/sales/shop-360-query";
import { getSalesWorkspaceData, type SalesWorkspaceTabScope } from "@/lib/company/sales/shop-workspace-queries";

export async function GET(request: NextRequest) {
  return withSalesApiSession<unknown>(request, async ({ session }) => {
    const sp = request.nextUrl.searchParams;
    const shopId = sp.get("shopId");
    const isWalkIn = sp.get("walkIn") === "1";
    const warehouseId = sp.get("warehouseId");
    if (shopId || isWalkIn) {
      return { data: await getShopWorkspaceData(session, { customerId: shopId, isWalkIn, warehouseId }) };
    }
    const rawTab = sp.get("tab")?.toUpperCase();
    const tab: SalesWorkspaceTabScope =
      rawTab === "DESK" || rawTab === "ORDERS" ? rawTab : "ALL";
    return { data: await getSalesWorkspaceData(session, { tab }) };
  });
}

export async function POST(request: NextRequest) {
  return withSalesApiSession(request, async ({ session, meta }) => {
    const body = await readSalesJsonBody(request);
    return { data: await createSaleOrOrder(session, body, meta), status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withSalesApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readSalesJsonBody(request);
    if (body.action === "COUNTER_RETURN_REFUND") {
      return { data: await processCounterReturnRefund(session, body, meta) };
    }
    return { data: await handleOrderAction(session, body, meta) };
  });
}
