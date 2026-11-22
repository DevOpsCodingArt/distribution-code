import type { NextRequest } from "next/server";
import { closePosShift, openPosShift } from "@/lib/company/sales/pos-shift-service";
import { readSalesJsonBody, withSalesApiSession } from "@/lib/company/sales/sales-route-helpers";

export async function POST(request: NextRequest) {
  return withSalesApiSession(request, async ({ session, meta }) => {
    const body = await readSalesJsonBody(request);
    return { data: await openPosShift(session, body, meta), status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withSalesApiSession(request, async ({ session, meta }) => {
    const body = await readSalesJsonBody(request);
    return { data: await closePosShift(session, body, meta) };
  });
}
