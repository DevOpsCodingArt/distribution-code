import type { NextRequest } from "next/server";
import { getPrintableDocumentData } from "@/lib/company/sales/print-document-query";
import { withSalesApiSession } from "@/lib/company/sales/sales-route-helpers";

export async function GET(request: NextRequest) {
  return withSalesApiSession(request, async ({ session }) => {
    const sp = request.nextUrl.searchParams;
    const data = await getPrintableDocumentData(session, {
      orderId: sp.get("orderId"),
      invoiceId: sp.get("invoiceId"),
      loadSheetId: sp.get("loadSheetId"),
    });
    return { data };
  });
}
