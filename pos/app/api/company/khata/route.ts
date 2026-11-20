import type { NextRequest } from "next/server";
import { readFinanceJsonBody, withFinanceApiSession } from "@/lib/company/finance/finance-route-helpers";
import { liftCustomerBounceLock, recordCustomerCollection, recordSupplierPayment } from "@/lib/company/finance/khata-mutations";
import { getKhataWorkspaceData, getPartyStatement } from "@/lib/company/finance/khata-queries";

export async function GET(request: NextRequest) {
  return withFinanceApiSession<unknown>(request, async ({ session }) => {
    const partyType = request.nextUrl.searchParams.get("partyType");
    const partyId = request.nextUrl.searchParams.get("partyId");
    if ((partyType === "CUSTOMER" || partyType === "SUPPLIER") && partyId) {
      return { data: await getPartyStatement(session, partyType, partyId) };
    }
    return { data: await getKhataWorkspaceData(session) };
  });
}

export async function POST(request: NextRequest) {
  return withFinanceApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readFinanceJsonBody(request);
    if (body.kind === "SUPPLIER_PAYMENT") {
      return { data: { result: await recordSupplierPayment(session, body, meta) }, status: 201 };
    }
    return { data: { result: await recordCustomerCollection(session, body, meta) }, status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withFinanceApiSession(request, async ({ session, meta }) => {
    const body = await readFinanceJsonBody(request);
    const customerId = typeof body.customerId === "string" ? body.customerId : "";
    return { data: await liftCustomerBounceLock(session, customerId, meta) };
  });
}
