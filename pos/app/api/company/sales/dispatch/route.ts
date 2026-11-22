import type { NextRequest } from "next/server";
import { createDispatchLoadSheet, handleDispatchAction } from "@/lib/company/sales/dispatch-fleet-service";
import { readSalesJsonBody, withSalesApiSession } from "@/lib/company/sales/sales-route-helpers";
import { transferStockBetweenWarehouses } from "@/lib/company/sales/stock-bucket-ops";

export async function POST(request: NextRequest) {
  return withSalesApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readSalesJsonBody(request);
    if (body.kind === "STOCK_TRANSFER") {
      return { data: await transferStockBetweenWarehouses(session, body, meta), status: 201 };
    }
    return { data: await createDispatchLoadSheet(session, body, meta), status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withSalesApiSession(request, async ({ session, meta }) => {
    const body = await readSalesJsonBody(request);
    return { data: await handleDispatchAction(session, body, meta) };
  });
}
