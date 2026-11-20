import type { NextRequest } from "next/server";
import {
  createQuickWarehouse,
  performBatchExpiryAction,
  receiveSupplyBatch,
} from "@/lib/company/inventory/batch-stock-service";
import { readJsonBody, withInventoryApiSession } from "@/lib/company/inventory/route-helpers";

export async function POST(request: NextRequest) {
  return withInventoryApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readJsonBody(request);
    if (body.kind === "QUICK_WAREHOUSE") {
      return { data: { warehouse: await createQuickWarehouse(session, body, meta) }, status: 201 };
    }
    return { data: { result: await receiveSupplyBatch(session, body, meta) }, status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withInventoryApiSession(request, async ({ session, meta }) => {
    const body = await readJsonBody(request);
    return { data: await performBatchExpiryAction(session, body, meta) };
  });
}
