import { and, asc, eq } from "drizzle-orm";
import type { NextRequest, NextResponse } from "next/server";
import type { DatabaseTransaction } from "@/db";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { customers } from "@/db/schema/06-customer-schemes-sales";
import { apiError, apiSuccess } from "@/lib/api-response";
import { AuthError, getServerSession, type HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, toCents } from "@/lib/core-engine/money";
import {
  PortalDomainError,
  type PortalAuditMeta,
  type PortalCustomerSummaryDto,
} from "./portal-types";

export interface PortalSessionContext {
  session: HydratedSessionPayload;
  customerId: string;
  isB2b: boolean;
}

export function buildPortalContextFromSession(
  session: HydratedSessionPayload,
  mode: "ANY" | "B2B_ONLY" = "ANY"
): PortalSessionContext | null {
  const hasB2b = session.permissions.includes("portal.b2b_order");
  const hasB2c = session.permissions.includes("portal.b2c_shop");
  if (!hasB2b && !hasB2c) return null;
  if (mode === "B2B_ONLY" && !hasB2b) return null;
  if (!session.linkedCustomerId) return null;
  const isB2b = hasB2b && session.roleType !== "B2C_END_USER_BUYER";
  if (isB2b && !session.brandConfig.enableB2bRetailerPortal) return null;
  if (!isB2b && !session.brandConfig.enableB2cEndUserPortal) return null;
  return { session, customerId: session.linkedCustomerId, isB2b };
}

export async function requirePortalSession(
  mode: "ANY" | "B2B_ONLY" = "ANY"
): Promise<PortalSessionContext> {
  const session = await getServerSession();
  if (!session) {
    throw new AuthError("UNAUTHORIZED", 401, "Authentication required.");
  }

  const hasB2b = session.permissions.includes("portal.b2b_order");
  const hasB2c = session.permissions.includes("portal.b2c_shop");
  if (!hasB2b && !hasB2c) {
    throw new AuthError("FORBIDDEN", 403, "Portal access requires a B2B or B2C buyer account.");
  }

  if (mode === "B2B_ONLY" && !hasB2b) {
    throw new AuthError("FORBIDDEN", 403, "This feature is only available to B2B retailer accounts.");
  }

  if (!session.linkedCustomerId) {
    throw new PortalDomainError(
      "NO_LINKED_CUSTOMER",
      "Your login is not linked to a customer profile in this store.",
      403
    );
  }

  const isB2b = hasB2b && session.roleType !== "B2C_END_USER_BUYER";
  if (isB2b && !session.brandConfig.enableB2bRetailerPortal) {
    throw new PortalDomainError(
      "CHANNEL_DISABLED",
      "B2B Retailer Portal is currently disabled for this distributor.",
      403
    );
  }
  if (!isB2b && !session.brandConfig.enableB2cEndUserPortal) {
    throw new PortalDomainError(
      "CHANNEL_DISABLED",
      "B2C Online Storefront is currently disabled for this distributor.",
      403
    );
  }

  return {
    session,
    customerId: session.linkedCustomerId,
    isB2b,
  };
}

export function extractPortalAuditMeta(request: NextRequest): PortalAuditMeta {
  return {
    ipAddress:
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      null,
    deviceInfo: request.headers.get("user-agent")?.slice(0, 240) ?? null,
  };
}

export async function withPortalApi<T>(
  request: NextRequest,
  mode: "ANY" | "B2B_ONLY",
  handler: (ctx: PortalSessionContext, meta: PortalAuditMeta) => Promise<{ data: T; status?: number }>
): Promise<NextResponse> {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";
  try {
    const ctx = await requirePortalSession(mode);
    const meta = extractPortalAuditMeta(request);
    const out = await handler(ctx, meta);
    return apiSuccess(out.data, out.status ?? 200, ctx.session.activeTenantSlug);
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.code, error.message, error.status, fallbackSlug);
    }
    if (error instanceof PortalDomainError) {
      return apiError(error.code, error.message, error.status, fallbackSlug);
    }
    console.error("[api/portal] Unexpected error:", error);
    return apiError("INTERNAL_SERVER_ERROR", "Unable to process portal request.", 500, fallbackSlug);
  }
}

export async function loadPortalCustomerSummaryInTx(
  tx: DatabaseTransaction,
  ctx: PortalSessionContext
): Promise<PortalCustomerSummaryDto> {
  const [cust] = await tx
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.id, ctx.customerId),
        eq(customers.tenantId, ctx.session.activeTenantId)
      )
    )
    .limit(1);

  if (!cust) {
    throw new PortalDomainError("NOT_FOUND", "Linked customer profile not found.", 404);
  }

  const limitCents = toCents(cust.creditLimitAmount);
  const outCents = toCents(cust.currentOutstandingBalance);
  const availCents = limitCents > outCents ? limitCents - outCents : BigInt(0);

  return {
    id: cust.id,
    customerCode: cust.customerCode,
    shopOrBuyerName: cust.shopOrBuyerName,
    ownerContactName: cust.ownerContactName,
    phone: cust.phone,
    whatsappPhone: cust.whatsappPhone,
    address: cust.address,
    buyerTier: cust.buyerTier,
    isB2b: ctx.isB2b,
    allowCreditBilling: ctx.isB2b && cust.allowCreditBilling,
    creditLimitAmount: cust.creditLimitAmount,
    currentOutstandingBalance: cust.currentOutstandingBalance,
    availableCreditAmount: fromCents(availCents),
    hasChequeBounceLock: cust.hasChequeBounceLock,
  };
}

export async function pickPortalFulfillmentWarehouseInTx(
  tx: DatabaseTransaction,
  tenantId: string
): Promise<{ id: string; warehouseName: string }> {
  const list = await tx
    .select({
      id: warehouses.id,
      warehouseName: warehouses.warehouseName,
      warehouseType: warehouses.warehouseType,
    })
    .from(warehouses)
    .where(and(eq(warehouses.tenantId, tenantId), eq(warehouses.isActive, true)))
    .orderBy(asc(warehouses.createdAt));

  const mainGodown = list.find((w) => w.warehouseType === "MAIN_GODOWN");
  const posStore = list.find((w) => w.warehouseType === "RETAIL_POS_STORE");
  const chosen = mainGodown ?? posStore ?? list[0];
  if (!chosen) {
    throw new PortalDomainError(
      "NO_WAREHOUSE",
      "No active fulfillment warehouse configured for this store.",
      409
    );
  }
  return { id: chosen.id, warehouseName: chosen.warehouseName };
}
