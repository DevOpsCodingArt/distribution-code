import type { NextRequest } from "next/server";
import {
  getPortalCart,
  removePortalCartItem,
  upsertPortalCartItem,
} from "@/lib/portal/portal-cart-service";
import { withPortalApi } from "@/lib/portal/portal-guard";

export async function GET(request: NextRequest) {
  return withPortalApi(request, "ANY", async (ctx) => ({
    data: await getPortalCart(ctx),
  }));
}

export async function PUT(request: NextRequest) {
  return withPortalApi(request, "ANY", async (ctx) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return { data: await upsertPortalCartItem(ctx, body) };
  });
}

export async function DELETE(request: NextRequest) {
  return withPortalApi(request, "ANY", async (ctx) => {
    const itemId = request.nextUrl.searchParams.get("itemId");
    return { data: await removePortalCartItem(ctx, itemId) };
  });
}
