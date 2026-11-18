import type { NextRequest } from "next/server";
import {
  createDirectConsumer,
  updateDirectConsumer,
} from "@/lib/company/directory/directory-consumers-beats-mutations";
import { listConsumersDirectoryData } from "@/lib/company/directory/directory-queries";
import { readJsonObjectBody, withDirectoryApiSession } from "@/lib/company/directory/route-handler";

export async function GET(request: NextRequest) {
  return withDirectoryApiSession(request, async ({ session }) => ({
    data: await listConsumersDirectoryData(session),
  }));
}

export async function POST(request: NextRequest) {
  return withDirectoryApiSession(request, async ({ session, meta }) => {
    const body = await readJsonObjectBody(request);
    return {
      data: { consumer: await createDirectConsumer(session, body, meta) },
      status: 201,
    };
  });
}

export async function PATCH(request: NextRequest) {
  return withDirectoryApiSession(request, async ({ session, meta }) => {
    const body = await readJsonObjectBody(request);
    return {
      data: { consumer: await updateDirectConsumer(session, body, meta) },
    };
  });
}
