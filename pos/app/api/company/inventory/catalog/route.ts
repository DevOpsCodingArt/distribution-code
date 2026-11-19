import type { NextRequest } from "next/server";
import {
  addProductVariantOrBundle,
  createProduct,
  deleteProductUom,
  updateProduct,
  upsertProductUom,
} from "@/lib/company/inventory/catalog-mutations";
import {
  runBulkMarginPriceRevision,
  upsertCustomerSpecialRate,
  upsertPriceTierRule,
} from "@/lib/company/inventory/catalog-pricing-mutations";
import {
  getCatalogTabData,
  lookupBarcodeAcrossCatalog,
} from "@/lib/company/inventory/catalog-queries";
import { readJsonObjectBody, withInventoryApiSession } from "@/lib/company/inventory/route-handler";

export async function GET(request: NextRequest) {
  return withInventoryApiSession<unknown>(request, async ({ session }) => {
    const code = request.nextUrl.searchParams.get("lookupBarcode");
    if (code !== null) {
      return { data: { matches: await lookupBarcodeAcrossCatalog(session, code) } };
    }
    return { data: await getCatalogTabData(session) };
  });
}

export async function POST(request: NextRequest) {
  return withInventoryApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readJsonObjectBody(request);
    const kind = typeof body.kind === "string" ? body.kind : "PRODUCT";

    if (kind === "UOM") return { data: { result: await upsertProductUom(session, body, meta) } };
    if (kind === "VARIANT" || kind === "BUNDLE") {
      return {
        data: { result: await addProductVariantOrBundle(session, { ...body, mode: kind === "VARIANT" ? "ADD_VARIANT" : "ADD_BUNDLE" }, meta) },
        status: 201,
      };
    }
    if (kind === "PRICE_TIER") return { data: { result: await upsertPriceTierRule(session, body, meta) } };
    if (kind === "SPECIAL_RATE") return { data: { result: await upsertCustomerSpecialRate(session, body, meta) } };
    if (kind === "BULK_MARGIN_REVISION") {
      return { data: { result: await runBulkMarginPriceRevision(session, body, meta) } };
    }
    return { data: { product: await createProduct(session, body, meta) }, status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withInventoryApiSession(request, async ({ session, meta }) => {
    const body = await readJsonObjectBody(request);
    return { data: { product: await updateProduct(session, body, meta) } };
  });
}

export async function DELETE(request: NextRequest) {
  return withInventoryApiSession(request, async ({ session, meta }) => {
    const uomId = request.nextUrl.searchParams.get("uomId") ?? "";
    await deleteProductUom(session, uomId, meta);
    return { data: { deleted: true } };
  });
}
