import { and, eq, gt, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { tenants } from "@/db/schema/01-tenant-and-network";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import {
  customerSpecialRates,
  priceTierRules,
  products,
  productUomConversions,
} from "@/db/schema/03-catalog-uom-pricing";
import { stockReservations } from "@/db/schema/04-warehouse-fefo-depot";
import {
  customers,
  salesInvoices,
  salesOrderLines,
  salesOrders,
} from "@/db/schema/06-customer-schemes-sales";
import { portalCartItems } from "@/db/schema/11-portal-cart";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import { resolveProductSellPricing } from "@/lib/company/sales/pricing-resolver";
import { makeSalesCode } from "@/lib/company/sales/sales-route-helpers";
import type { CreditGateStatus } from "@/lib/company/sales/sales-types";
import {
  adjustStockBucketInTx,
  loadWarehouseFefoCandidatesBatchInTx,
  sweepExpiredSoftLocksInTx,
} from "@/lib/company/sales/stock-bucket-ops";
import { allocateFefoBatches } from "@/lib/core-engine/fefo-allocator";
import { fromCents, fromScale4, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import { dispatchNotificationSafe, scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import { evaluatePortalCreditGate } from "./portal-checkout-helpers";
import { pickPortalFulfillmentWarehouseInTx, type PortalSessionContext } from "./portal-guard";
import { PortalDomainError, type PortalAuditMeta, type PortalPaymentMode } from "./portal-types";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

export interface PortalCheckoutResult {
  orderId: string;
  orderNumber: string;
  creditGateStatus: CreditGateStatus;
  fulfillmentStatus: "SOFT_LOCKED_PENDING";
  netPayableAmount: string;
  softLockExpiresAt: string;
  paymentMode: PortalPaymentMode;
}

export async function checkoutPortalCart(
  ctx: PortalSessionContext,
  body: Record<string, unknown>,
  meta: PortalAuditMeta
): Promise<PortalCheckoutResult> {
  const rawPaymentMode = typeof body.paymentMode === "string" ? body.paymentMode.trim().toUpperCase() : "COD";
  const paymentMode: PortalPaymentMode = rawPaymentMode === "KHATA_CREDIT" ? "KHATA_CREDIT" : "COD";
  const deliveryAddress =
    typeof body.deliveryAddress === "string" ? body.deliveryAddress.trim().slice(0, 400) : "";
  const deliveryNotes =
    typeof body.deliveryNotes === "string" ? body.deliveryNotes.trim().slice(0, 300) : "";

  const tenantId = ctx.session.activeTenantId;
  const todayIso = new Date().toISOString().slice(0, 10);

  const txOut = await withTenantContext(tenantId, async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`${tenantId}|CUST_CREDIT|${ctx.customerId}`}))`
    );

    const [custRows, tenantRows, wh, cartRows] = await Promise.all([
      tx.select().from(customers).where(and(eq(customers.id, ctx.customerId), eq(customers.tenantId, tenantId))).limit(1),
      tx.select({ rules: tenants.workflowRulesConfig }).from(tenants).where(eq(tenants.id, tenantId)).limit(1),
      pickPortalFulfillmentWarehouseInTx(tx, tenantId),
      tx.select().from(portalCartItems).where(
        and(
          eq(portalCartItems.tenantId, tenantId),
          eq(portalCartItems.globalUserId, ctx.session.userId),
          eq(portalCartItems.customerId, ctx.customerId)
        )
      ),
    ]);

    const cust = custRows[0];
    if (!cust) throw new PortalDomainError("NOT_FOUND", "Linked customer profile not found.", 404);
    if (!cust.isVerifiedActive) {
      throw new PortalDomainError("ACCOUNT_INACTIVE", "Your buyer account is currently suspended.", 403);
    }
    if (cartRows.length === 0) throw new PortalDomainError("EMPTY_CART", "Your cart is empty.", 400);
    if (paymentMode === "KHATA_CREDIT" && (!ctx.isB2b || !cust.allowCreditBilling)) {
      throw new PortalDomainError("PAYMENT_MODE_FORBIDDEN", "Khata Credit checkout requires an approved B2B credit account.", 403);
    }

    const productIds = [...new Set(cartRows.map((c) => c.productId))];
    const [prodRows, uomRows, tierRows, specialRows, openInvoices] = await Promise.all([
      tx.select().from(products).where(and(eq(products.tenantId, tenantId), inArray(products.id, productIds))),
      tx.select().from(productUomConversions).where(and(eq(productUomConversions.tenantId, tenantId), inArray(productUomConversions.productId, productIds))),
      tx.select().from(priceTierRules).where(and(eq(priceTierRules.tenantId, tenantId), inArray(priceTierRules.productId, productIds), eq(priceTierRules.isActive, true))),
      ctx.isB2b
        ? tx.select().from(customerSpecialRates).where(
            and(
              eq(customerSpecialRates.tenantId, tenantId),
              eq(customerSpecialRates.customerId, cust.id),
              inArray(customerSpecialRates.productId, productIds),
              eq(customerSpecialRates.isActive, true),
              lte(customerSpecialRates.effectiveFrom, todayIso),
              or(isNull(customerSpecialRates.effectiveTo), gte(customerSpecialRates.effectiveTo, todayIso))
            )
          )
        : Promise.resolve([]),
      tx.select({ invoiceDate: salesInvoices.invoiceDate, balanceDueOnKhata: salesInvoices.balanceDueOnKhata })
        .from(salesInvoices)
        .where(
          and(
            eq(salesInvoices.tenantId, tenantId),
            eq(salesInvoices.customerId, cust.id),
            gt(salesInvoices.balanceDueOnKhata, "0.00")
          )
        ),
    ]);

    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const uomMap = new Map(uomRows.map((u) => [`${u.productId}|${u.uomName}`, u.conversionToBaseQty]));
    const tiersByProd = new Map<string, Array<{ buyerTier: (typeof tierRows)[number]["buyerTier"]; standardUnitPrice: string; minFloorPrice: string }>>();
    for (const tr of tierRows) {
      const arr = tiersByProd.get(tr.productId) ?? [];
      arr.push({ buyerTier: tr.buyerTier, standardUnitPrice: tr.standardTierUnitPrice, minFloorPrice: tr.minSellingFloorPrice });
      tiersByProd.set(tr.productId, arr);
    }
    const specialByProd = new Map(
      specialRows.map((s) => [s.productId, { agreedNetUnitPrice: s.agreedNetUnitPrice, minFloorPriceOverride: s.minFloorPriceOverride }])
    );

    const strictFefo = tenantRows[0]?.rules?.strictFefoEnabled ?? true;
    const softLockMinutes = tenantRows[0]?.rules?.softLockExpiryMinutes ?? 240;
    const softLockExpiresAt = new Date(Date.now() + softLockMinutes * 60_000);
    let grossTotalCents = BI_ZERO;
    const preparedLines: Array<{
      productId: string;
      orderedUom: (typeof cartRows)[number]["uomLevel"];
      orderedQty: string;
      orderedBaseQty: string;
      standardTierUnitPrice: string;
      negotiatedUnitPrice: string;
      minFloorPriceSnapshot: string;
      lineNetTotal: string;
      slices: ReturnType<typeof allocateFefoBatches>["slices"];
    }> = [];

    await sweepExpiredSoftLocksInTx(tx, tenantId, productIds);
    const candidatesByProd = await loadWarehouseFefoCandidatesBatchInTx(
      tx,
      tenantId,
      wh.id,
      wh.warehouseName,
      productIds
    );

    for (const item of cartRows) {
      const prod = prodMap.get(item.productId);
      if (!prod || !prod.isActive) {
        throw new PortalDomainError("PRODUCT_UNAVAILABLE", "One or more products in cart are no longer active.", 409);
      }
      const candidates = candidatesByProd.get(prod.id) ?? [];
      const convStr = item.uomLevel === prod.baseUom ? "1.0000" : (uomMap.get(`${prod.id}|${item.uomLevel}`) ?? "1.0000");
      const qtyScale4 = toScale4(item.qty);
      const convScale4 = toScale4(convStr);
      const baseScale4 = roundDivHalfUp(qtyScale4 * convScale4, BI_SCALE4);
      if (baseScale4 <= BI_ZERO) continue;

      const alloc = allocateFefoBatches(candidates, fromScale4(baseScale4), strictFefo);
      if (toScale4(alloc.shortfallBaseQty) > BI_ZERO) {
        throw new PortalDomainError("INSUFFICIENT_STOCK", `Only ${alloc.allocatedBaseQty} ${prod.baseUom} of "${prod.productName}" currently available.`, 409);
      }

      const resolved = resolveProductSellPricing({
        buyerTier: ctx.isB2b ? cust.buyerTier : "END_USER_MRP",
        isWalkIn: !ctx.isB2b,
        canViewWholesale: ctx.isB2b,
        canViewFloor: true,
        tiers: tiersByProd.get(prod.id) ?? [],
        specialRate: ctx.isB2b ? (specialByProd.get(prod.id) ?? null) : null,
        activeBatches: candidates,
      });

      const candByBatch = new Map(candidates.map((c) => [c.batchId, c]));
      for (const slice of alloc.slices) {
        const matched = candByBatch.get(slice.batchId);
        if (matched) {
          const remAvail = toScale4(matched.availableBaseQty) - toScale4(slice.allocatedBaseQty);
          matched.availableBaseQty = fromScale4(remAvail > BI_ZERO ? remAvail : BI_ZERO);
        }
      }

      const uomUnitCents = roundDivHalfUp(toCents(resolved.effectiveUnitPrice) * convScale4, BI_SCALE4);
      const lineNetCents = roundDivHalfUp(uomUnitCents * qtyScale4, BI_SCALE4);
      grossTotalCents += lineNetCents;

      preparedLines.push({
        productId: prod.id,
        orderedUom: item.uomLevel,
        orderedQty: item.qty,
        orderedBaseQty: fromScale4(baseScale4),
        standardTierUnitPrice: resolved.baseTierUnitPrice,
        negotiatedUnitPrice: resolved.effectiveUnitPrice,
        minFloorPriceSnapshot: resolved.floorPrice ?? resolved.effectiveUnitPrice,
        lineNetTotal: fromCents(lineNetCents),
        slices: alloc.slices,
      });
    }

    if (preparedLines.length === 0) throw new PortalDomainError("EMPTY_CART", "No billable items in cart.", 400);

    const creditGateStatus = evaluatePortalCreditGate({
      paymentMode,
      hasChequeBounceLock: cust.hasChequeBounceLock,
      creditAgingLimitDays: cust.creditAgingLimitDays,
      maxOpenUnpaidBills: cust.maxOpenUnpaidBills,
      currentOutstandingBalance: cust.currentOutstandingBalance,
      creditLimitAmount: cust.creditLimitAmount,
      orderGrossCents: grossTotalCents,
      openInvoices,
    });

    const orderChannel = ctx.isB2b ? "B2B_RETAILER_PORTAL" : "B2C_END_USER_APP";
    const [orderRow] = await tx
      .insert(salesOrders)
      .values({
        tenantId,
        warehouseId: wh.id,
        customerId: cust.id,
        orderNumber: makeSalesCode(ctx.isB2b ? "B2B" : "B2C"),
        orderChannel,
        appliedBuyerTier: ctx.isB2b ? cust.buyerTier : "END_USER_MRP",
        bookedByUserId: ctx.session.userId,
        creditGateStatus,
        fulfillmentStatus: "SOFT_LOCKED_PENDING",
        isFrozenByChequeBounce: cust.hasChequeBounceLock,
        grossTotalAmount: fromCents(grossTotalCents),
        schemeDiscountTotal: "0.00",
        bargainDiscountTotal: "0.00",
        taxTotalAmount: "0.00",
        netPayableAmount: fromCents(grossTotalCents),
      })
      .returning({ id: salesOrders.id, orderNumber: salesOrders.orderNumber });

    for (const line of preparedLines) {
      await tx.insert(salesOrderLines).values({
        tenantId,
        salesOrderId: orderRow.id,
        productId: line.productId,
        allocatedBatchId: line.slices[0]?.batchId ?? null,
        orderedUom: line.orderedUom,
        orderedQty: line.orderedQty,
        orderedBaseQty: line.orderedBaseQty,
        standardTierUnitPrice: line.standardTierUnitPrice,
        negotiatedUnitPrice: line.negotiatedUnitPrice,
        minFloorPriceSnapshot: line.minFloorPriceSnapshot,
        effectiveNetUnitPriceAfterScheme: line.negotiatedUnitPrice,
        lineNetTotal: line.lineNetTotal,
      });

      for (const slice of line.slices) {
        const moveScale4 = toScale4(slice.allocatedBaseQty);
        await adjustStockBucketInTx(tx, {
          tenantId, warehouseId: wh.id, productId: line.productId, batchId: slice.batchId,
          bucket: "SALEABLE", deltaScale4: -moveScale4,
        });
        const lockBalId = await adjustStockBucketInTx(tx, {
          tenantId, warehouseId: wh.id, productId: line.productId, batchId: slice.batchId,
          bucket: "SOFT_LOCKED_RESERVED", deltaScale4: moveScale4,
        });
        await tx.insert(stockReservations).values({
          tenantId,
          salesOrderId: orderRow.id,
          stockBalanceId: lockBalId,
          productId: line.productId,
          batchId: slice.batchId,
          channelSource: orderChannel,
          reservedBaseQty: slice.allocatedBaseQty,
          softLockExpiresAt,
          status: "ACTIVE_LOCK",
        });
      }
    }

    if (deliveryAddress && deliveryAddress !== (cust.address ?? "")) {
      await tx.update(customers).set({ address: deliveryAddress }).where(and(eq(customers.id, cust.id), eq(customers.tenantId, tenantId)));
    }
    await tx.delete(portalCartItems).where(
      and(eq(portalCartItems.tenantId, tenantId), eq(portalCartItems.globalUserId, ctx.session.userId), eq(portalCartItems.customerId, cust.id))
    );
    await tx.insert(immutableAuditLogs).values({
      tenantId,
      actorUserId: ctx.session.userId,
      moduleName: "portal",
      actionType: "PORTAL_ORDER_CHECKOUT",
      entityTable: "sales_orders",
      entityId: orderRow.id,
      newValues: {
        orderNumber: orderRow.orderNumber, paymentMode, creditGateStatus,
        netPayableAmount: fromCents(grossTotalCents), lineCount: preparedLines.length,
        deliveryAddress: deliveryAddress || cust.address, deliveryNotes: deliveryNotes || null,
      },
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });

    return {
      result: {
        orderId: orderRow.id,
        orderNumber: orderRow.orderNumber,
        creditGateStatus,
        fulfillmentStatus: "SOFT_LOCKED_PENDING" as const,
        netPayableAmount: fromCents(grossTotalCents),
        softLockExpiresAt: softLockExpiresAt.toISOString(),
        paymentMode,
      },
      customerName: cust.shopOrBuyerName,
    };
  });

  await invalidateTenantTags(tenantId, ["sales", "inventory", "dashboard"]);
  scheduleNotificationsAfter(async () => {
    const isHeld = txOut.result.creditGateStatus !== "PASSED";
    await dispatchNotificationSafe({
      tenantId,
      eventType: isHeld ? "CREDIT_HOLD" : "ORDER_PLACED",
      severity: isHeld ? "WARNING" : "INFO",
      title: isHeld ? `Portal Order on Credit Hold: ${txOut.result.orderNumber}` : `New Self-Service Order: ${txOut.result.orderNumber}`,
      message: `${txOut.customerName} placed ${ctx.isB2b ? "B2B" : "B2C"} order ${txOut.result.orderNumber} for Rs. ${txOut.result.netPayableAmount} (${paymentMode === "KHATA_CREDIT" ? "Khata Credit" : "COD"}).`,
      targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER", "BILLING_OPERATOR_POS", "WAREHOUSE_MANAGER"],
      entityType: "sales_order",
      entityId: txOut.result.orderId,
      actionUrl: "/company/sales?view=orders",
    });
  });

  return txOut.result;
}
