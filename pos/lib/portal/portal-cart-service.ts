import { and, asc, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { portalCartItems } from "@/db/schema/11-portal-cart";
import { fromCents, fromScale4, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import { loadPortalCatalogInTx } from "./portal-catalog-query";
import type { PortalSessionContext } from "./portal-guard";
import {
  PortalDomainError,
  type PortalCartItemDto,
  type PortalCartPayload,
  type PortalUomLevel,
} from "./portal-types";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);
const VALID_UOMS = new Set<PortalUomLevel>([
  "PIECE",
  "DOZEN",
  "INNER_BOX",
  "MASTER_CARTON",
  "PALLET",
  "KG",
  "LITER",
  "METER",
]);

export async function getPortalCart(ctx: PortalSessionContext): Promise<PortalCartPayload> {
  return withTenantContext(ctx.session.activeTenantId, async (tx) => {
    const [catalog, rows] = await Promise.all([
      loadPortalCatalogInTx(tx, ctx),
      tx
        .select()
        .from(portalCartItems)
        .where(
          and(
            eq(portalCartItems.tenantId, ctx.session.activeTenantId),
            eq(portalCartItems.globalUserId, ctx.session.userId),
            eq(portalCartItems.customerId, ctx.customerId)
          )
        )
        .orderBy(asc(portalCartItems.createdAt)),
    ]);

    const prodMap = new Map(catalog.products.map((p) => [p.id, p]));
    const items: PortalCartItemDto[] = [];
    let subtotalCents = BI_ZERO;

    for (const r of rows) {
      const prod = prodMap.get(r.productId);
      if (!prod) continue;
      const uomOpt =
        prod.uomOptions.find((u) => u.uomLevel === r.uomLevel) ?? prod.uomOptions[0];
      const qtyScale4 = toScale4(r.qty);
      const convScale4 = toScale4(uomOpt.conversionToBaseQty);
      const orderedBaseScale4 = roundDivHalfUp(qtyScale4 * convScale4, BI_SCALE4);
      const unitCents = toCents(uomOpt.unitPrice);
      const lineCents = roundDivHalfUp(unitCents * qtyScale4, BI_SCALE4);
      subtotalCents += lineCents;

      const availScale4 = toScale4(prod.saleableBaseQty);
      items.push({
        id: r.id,
        productId: prod.id,
        skuCode: prod.skuCode,
        productName: prod.productName,
        imageUrl: prod.imageUrl,
        uomLevel: uomOpt.uomLevel,
        qty: r.qty,
        conversionToBaseQty: uomOpt.conversionToBaseQty,
        orderedBaseQty: fromScale4(orderedBaseScale4),
        unitPrice: uomOpt.unitPrice,
        lineTotal: fromCents(lineCents),
        availableBaseQty: prod.saleableBaseQty,
        inStock: availScale4 >= orderedBaseScale4 && orderedBaseScale4 > BI_ZERO,
        uomOptions: prod.uomOptions,
      });
    }

    const canUseKhataCredit = catalog.customer.isB2b && catalog.customer.allowCreditBilling;
    let willTriggerCreditHold = false;
    let creditHoldReason: string | null = null;

    if (canUseKhataCredit && subtotalCents > BI_ZERO) {
      const limitCents = toCents(catalog.customer.creditLimitAmount);
      const outCents = toCents(catalog.customer.currentOutstandingBalance);
      if (catalog.customer.hasChequeBounceLock) {
        willTriggerCreditHold = true;
        creditHoldReason = "Account has an active dishonored cheque freeze (will require manager approval).";
      } else if (outCents + subtotalCents > limitCents) {
        willTriggerCreditHold = true;
        creditHoldReason = `Order exceeds available credit limit (Available: Rs. ${catalog.customer.availableCreditAmount}). Order will be placed on Credit Hold for review.`;
      }
    }

    return {
      customer: catalog.customer,
      items,
      subtotalAmount: fromCents(subtotalCents),
      netPayableAmount: fromCents(subtotalCents),
      itemCount: items.length,
      canUseKhataCredit,
      willTriggerCreditHold,
      creditHoldReason,
    };
  });
}

export async function upsertPortalCartItem(
  ctx: PortalSessionContext,
  body: Record<string, unknown>
): Promise<PortalCartPayload> {
  const productId = typeof body.productId === "string" ? body.productId.trim() : "";
  const rawUom = typeof body.uomLevel === "string" ? body.uomLevel.trim().toUpperCase() : "PIECE";
  const uomLevel = VALID_UOMS.has(rawUom as PortalUomLevel) ? (rawUom as PortalUomLevel) : null;
  const qtyNum = Number(body.qty);
  const mode = body.mode === "INCREMENT" ? "INCREMENT" : "SET";

  if (!productId || !uomLevel) {
    throw new PortalDomainError("VALIDATION_ERROR", "Valid productId and uomLevel are required.", 400);
  }
  if (!Number.isFinite(qtyNum) || qtyNum < 0 || qtyNum > 999999) {
    throw new PortalDomainError("VALIDATION_ERROR", "Quantity must be a valid non-negative number.", 400);
  }

  await withTenantContext(ctx.session.activeTenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(portalCartItems)
      .where(
        and(
          eq(portalCartItems.tenantId, ctx.session.activeTenantId),
          eq(portalCartItems.globalUserId, ctx.session.userId),
          eq(portalCartItems.customerId, ctx.customerId),
          eq(portalCartItems.productId, productId),
          eq(portalCartItems.uomLevel, uomLevel)
        )
      )
      .limit(1);

    const deltaScale4 = toScale4(qtyNum.toFixed(4));
    const nextScale4 =
      mode === "INCREMENT" && existing
        ? toScale4(existing.qty) + deltaScale4
        : deltaScale4;

    if (nextScale4 <= BI_ZERO) {
      if (existing) {
        await tx.delete(portalCartItems).where(eq(portalCartItems.id, existing.id));
      }
      return;
    }

    if (existing) {
      await tx
        .update(portalCartItems)
        .set({ qty: fromScale4(nextScale4), updatedAt: new Date() })
        .where(eq(portalCartItems.id, existing.id));
    } else {
      await tx.insert(portalCartItems).values({
        tenantId: ctx.session.activeTenantId,
        globalUserId: ctx.session.userId,
        customerId: ctx.customerId,
        productId,
        uomLevel,
        qty: fromScale4(nextScale4),
      });
    }
  });

  return getPortalCart(ctx);
}

export async function removePortalCartItem(
  ctx: PortalSessionContext,
  itemId?: string | null
): Promise<PortalCartPayload> {
  await withTenantContext(ctx.session.activeTenantId, async (tx) => {
    const baseFilter = and(
      eq(portalCartItems.tenantId, ctx.session.activeTenantId),
      eq(portalCartItems.globalUserId, ctx.session.userId),
      eq(portalCartItems.customerId, ctx.customerId)
    );
    if (itemId) {
      await tx
        .delete(portalCartItems)
        .where(and(baseFilter, eq(portalCartItems.id, itemId)));
    } else {
      await tx.delete(portalCartItems).where(baseFilter);
    }
  });

  return getPortalCart(ctx);
}
