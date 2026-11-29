import type { NextRequest } from "next/server";
import { readFinanceJsonBody, withFinanceApiSession } from "@/lib/company/finance/finance-route-helpers";
import { liftCustomerBounceLock, recordCustomerCollection, recordSupplierPayment } from "@/lib/company/finance/khata-mutations";
import { getKhataWorkspaceData, getPartyStatement, type KhataTabScope } from "@/lib/company/finance/khata-queries";
import { saveSupplier, toggleSupplierActive } from "@/lib/company/finance/supplier-service";

export async function GET(request: NextRequest) {
  return withFinanceApiSession<unknown>(request, async ({ session }) => {
    const sp = request.nextUrl.searchParams;
    const partyType = sp.get("partyType");
    const partyId = sp.get("partyId");
    if ((partyType === "CUSTOMER" || partyType === "SUPPLIER") && partyId) {
      return { data: await getPartyStatement(session, partyType, partyId) };
    }
    const rawTab = sp.get("tab")?.toUpperCase();
    const tab: KhataTabScope =
      rawTab === "CUSTOMERS" || rawTab === "SUPPLIERS" || rawTab === "PENDING" || rawTab === "CRATES"
        ? rawTab
        : "ALL";
    return { data: await getKhataWorkspaceData(session, { tab }) };
  });
}

export async function POST(request: NextRequest) {
  return withFinanceApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readFinanceJsonBody(request);
    if (body.kind === "SUPPLIER_PAYMENT") {
      return { data: { result: await recordSupplierPayment(session, body, meta) }, status: 201 };
    }
    if (body.kind === "SUPPLIER_SAVE") {
      return { data: { supplier: await saveSupplier(session, body, meta) }, status: 201 };
    }
    return { data: { result: await recordCustomerCollection(session, body, meta) }, status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withFinanceApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readFinanceJsonBody(request);
    if (body.kind === "SUPPLIER_SAVE") {
      return { data: { supplier: await saveSupplier(session, body, meta) } };
    }
    if (body.kind === "SUPPLIER_TOGGLE_ACTIVE") {
      return { data: await toggleSupplierActive(session, body, meta) };
    }
    const customerId = typeof body.customerId === "string" ? body.customerId : "";
    return { data: await liftCustomerBounceLock(session, customerId, meta) };
  });
}
