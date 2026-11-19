import type { NextRequest } from "next/server";
import { readJsonObjectBody, withInventoryApiSession } from "@/lib/company/inventory/route-handler";
import { getInitialStockTabData } from "@/lib/company/inventory/wms-queries";
import { InventoryDomainError } from "@/lib/company/inventory/types";

export async function GET(request: NextRequest) {
  return withInventoryApiSession(request, async ({ session }) => {
    return { data: await getInitialStockTabData(session) };
  });
}

export async function POST(request: NextRequest) {
  return withInventoryApiSession(request, async ({ session }) => {
    const body = await readJsonObjectBody(request);
    void session;
    void body;
    throw new InventoryDomainError(
      "NOT_IMPLEMENTED",
      "Opening stock and transfer actions will be enabled in Slice 2.",
      501
    );
  });
}
