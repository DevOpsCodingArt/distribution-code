import type { NextRequest } from "next/server";
import { voidOperationalExpense } from "@/lib/company/finance/expense-void-helper";
import {
  postManualJournalVoucher,
  recordOperationalExpense,
  submitEodCashHandover,
  transitionPdcCheque,
} from "@/lib/company/finance/finance-mutations";
import {
  type FinanceTabScope,
  getFinanceWorkspaceData,
  getJournalEntryLines,
} from "@/lib/company/finance/finance-queries";
import { readFinanceJsonBody, withFinanceApiSession } from "@/lib/company/finance/finance-route-helpers";

export async function GET(request: NextRequest) {
  return withFinanceApiSession<unknown>(request, async ({ session }) => {
    const sp = request.nextUrl.searchParams;
    const entryId = sp.get("entryId");
    if (entryId) {
      return { data: { lines: await getJournalEntryLines(session, entryId) } };
    }
    const rawTab = sp.get("tab")?.toUpperCase();
    const tab: FinanceTabScope =
      rawTab === "ROZNAMCHA" || rawTab === "PDC" || rawTab === "EOD" || rawTab === "COA"
        ? rawTab
        : "ALL";
    return { data: await getFinanceWorkspaceData(session, { tab }) };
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
  return withFinanceApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readFinanceJsonBody(request);
    if (body.kind === "VOID_EXPENSE") {
      return { data: await voidOperationalExpense(session, body, meta) };
    }
    return { data: await transitionPdcCheque(session, body, meta) };
  });
}
