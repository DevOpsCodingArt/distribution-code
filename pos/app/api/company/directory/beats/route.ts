import type { NextRequest } from "next/server";
import { createRouteBeat, updateRouteBeat } from "@/lib/company/directory/directory-consumers-beats-mutations";
import { listTradeDirectoryData } from "@/lib/company/directory/directory-queries";
import { readJsonObjectBody, withDirectoryApiSession } from "@/lib/company/directory/route-handler";

export async function GET(request: NextRequest) {
  return withDirectoryApiSession(request, async ({ session }) => {
    const data = await listTradeDirectoryData(session);
    return { data: { beats: data.beats, pickers: data.pickers } };
  });
}

export async function POST(request: NextRequest) {
  return withDirectoryApiSession(request, async ({ session, meta }) => {
    const body = await readJsonObjectBody(request);
    return {
      data: { beat: await createRouteBeat(session, body, meta) },
      status: 201,
    };
  });
}

export async function PATCH(request: NextRequest) {
  return withDirectoryApiSession(request, async ({ session, meta }) => {
    const body = await readJsonObjectBody(request);
    return {
      data: { beat: await updateRouteBeat(session, body, meta) },
    };
  });
}
