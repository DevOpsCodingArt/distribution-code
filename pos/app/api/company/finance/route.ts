import type { NextRequest } from "next/server";
import {
  postManualJournalVoucher,
  recordOperationalExpense,
  submitEodCashHandover,
  transitionPdcCheque,
} from "@/lib/company/finance/finance-mutations";
import { getFinanceWorkspaceData } from "@/lib/company/finance/finance-queries";
import { readFinanceJsonBody, withFinanceApiSession } from "@/lib/company/finance/finance-route-helpers";

export async function GET(request: NextRequest) {
  return withFinanceApiSession(request, async ({ session }) => {
    return { data: await getFinanceWorkspaceData(session) };
  });
}

export async function POST(request: NextRequest) {
  return withFinanceApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readFinanceJsonBody(request);
    if (body.kind === "EOD_HANDOVER") {
      return { data: { result: await submitEodCashHandover(session, body, meta) }, status: 201 };
    }
    if (body.kind === "MANUAL_JOURNAL") {
      return { data: { result: await postManualJournalVoucher(session, body, meta) }, status: 201 };
    }
    return { data: { result: await recordOperationalExpense(session, body, meta) }, status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withFinanceApiSession(request, async ({ session, meta }) => {
    const body = await readFinanceJsonBody(request);
    return { data: await transitionPdcCheque(session, body, meta) };
  });
}
