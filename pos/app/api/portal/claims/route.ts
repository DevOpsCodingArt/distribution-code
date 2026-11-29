import type { NextRequest } from "next/server";
import {
  listPortalClaimsWorkspace,
  submitPortalClaim,
} from "@/lib/portal/portal-claims-service";
import { withPortalApi } from "@/lib/portal/portal-guard";

export async function GET(request: NextRequest) {
  return withPortalApi(request, "B2B_ONLY", async (ctx) => ({
    data: await listPortalClaimsWorkspace(ctx),
  }));
}

export async function POST(request: NextRequest) {
  return withPortalApi(request, "B2B_ONLY", async (ctx, meta) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      data: await submitPortalClaim(ctx, body, meta),
      status: 201,
    };
  });
}
