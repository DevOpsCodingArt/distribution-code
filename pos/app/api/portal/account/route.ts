import type { NextRequest } from "next/server";
import {
  connectPortalStoreByInviteCode,
  getPortalAccount,
  updatePortalAccount,
} from "@/lib/portal/portal-account-service";
import { withPortalApi } from "@/lib/portal/portal-guard";

export async function GET(request: NextRequest) {
  return withPortalApi(request, "ANY", async (ctx) => ({
    data: await getPortalAccount(ctx),
  }));
}

export async function PATCH(request: NextRequest) {
  return withPortalApi(request, "ANY", async (ctx, meta) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return { data: await updatePortalAccount(ctx, body, meta) };
  });
}

export async function POST(request: NextRequest) {
  return withPortalApi(request, "ANY", async (ctx, meta) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const inviteCode = typeof body.inviteCode === "string" ? body.inviteCode : "";
    return {
      data: await connectPortalStoreByInviteCode(ctx, inviteCode, meta),
      status: 201,
    };
  });
}
