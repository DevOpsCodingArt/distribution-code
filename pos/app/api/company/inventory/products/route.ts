import type { NextRequest } from "next/server";
import {
  createStorefrontProduct,
  removeProductUom,
  savePriceTierRule,
  saveProductUom,
  updateStorefrontProduct,
} from "@/lib/company/inventory/catalog-service";
import { readJsonBody, withInventoryApiSession } from "@/lib/company/inventory/route-helpers";

export async function POST(request: NextRequest) {
  return withInventoryApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readJsonBody(request);
    const kind = typeof body.kind === "string" ? body.kind : "PRODUCT";
    if (kind === "UOM") return { data: { result: await saveProductUom(session, body, meta) } };
    if (kind === "PRICE_TIER") return { data: { result: await savePriceTierRule(session, body, meta) } };
    return { data: { product: await createStorefrontProduct(session, body, meta) }, status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withInventoryApiSession(request, async ({ session, meta }) => {
    const body = await readJsonBody(request);
    return { data: { product: await updateStorefrontProduct(session, body, meta) } };
  });
}

export async function DELETE(request: NextRequest) {
  return withInventoryApiSession(request, async ({ session, meta }) => {
    const uomId = request.nextUrl.searchParams.get("uomId") ?? "";
    await removeProductUom(session, uomId, meta);
    return { data: { deleted: true } };
  });
}
