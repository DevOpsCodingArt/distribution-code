import type { NextRequest } from "next/server";
import { listTradeDirectoryData } from "@/lib/company/directory/directory-queries";
import { createTradeAccount, updateTradeAccount } from "@/lib/company/directory/directory-trade-mutations";
import { readJsonObjectBody, withDirectoryApiSession } from "@/lib/company/directory/route-handler";

export async function GET(request: NextRequest) {
  return withDirectoryApiSession(request, async ({ session }) => ({
    data: await listTradeDirectoryData(session),
  }));
}

export async function POST(request: NextRequest) {
  return withDirectoryApiSession(request, async ({ session, meta }) => {
    const body = await readJsonObjectBody(request);
    return {
      data: { account: await createTradeAccount(session, body, meta) },
      status: 201,
    };
  });
}

export async function PATCH(request: NextRequest) {
  return withDirectoryApiSession(request, async ({ session, meta }) => {
    const body = await readJsonObjectBody(request);
    return {
      data: { account: await updateTradeAccount(session, body, meta) },
    };
  });
}
