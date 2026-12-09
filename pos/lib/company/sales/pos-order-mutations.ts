import { and, eq, gt, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { tenantBrandConfigs, tenants } from "@/db/schema/01-tenant-and-network";
import { customerSpecialRates, priceTierRules, products, productUomConversions } from "@/db/schema/03-catalog-uom-pricing";
import { stockReservations, warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { customers, salesInvoices, salesOrderLines, salesOrders } from "@/db/schema/06-customer-schemes-sales";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { allocateFefoBatches } from "@/lib/core-engine/fefo-allocator";
import { fromCents, fromScale4, multiplyScale4ByPriceCents, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import { convertToBaseQty } from "@/lib/core-engine/uom-engine";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import { emitSaleOrOrderNotifications, type PreemptedOrderSummary } from "@/lib/notifications/emit-sales-orders";
import {
  ensureWalkInCustomerInTx,
  finalizeImmediateInvoiceInTx,
  preemptLocksForProductInTx,
  recordOrderMakerCheckerInTx,
} from "./pos-invoice-helpers";
import { computeDiscountCents, resolveProductSellPricing } from "./pricing-resolver";
import {
  buildSalesPermissions,
  findAssignedVanWarehouseIdInTx,
  makeSalesCode,
  verifyManagerOverridePinInTx,
  writeSalesAudit,
} from "./sales-route-helpers";
import { createSaleOrOrderSchema, validateSalesSchema } from "./sales-schemas";
import { type CreditGateStatus, type SalesAuditMeta, SalesDomainError } from "./sales-types";
import {
  adjustStockBucketInTx,
  loadWarehouseFefoCandidatesBatchInTx,
  loadWarehouseFefoCandidatesInTx,
  sweepExpiredSoftLocksInTx,
} from "./stock-bucket-ops";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);
const BI_MILLION = BigInt(1000000);

export async function createSaleOrOrder(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: SalesAuditMeta
): Promise<{
  orderId: string;
  orderNumber: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  creditGateStatus: CreditGateStatus;
  netPayableAmount: string;
}> {
  const parsed = validateSalesSchema(createSaleOrOrderSchema, body);
  if (!parsed.ok) throw new SalesDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const lockedVanId = await findAssignedVanWarehouseIdInTx(tx, session.activeTenantId, session.userId);
    const perms = buildSalesPermissions(session, lockedVanId);

    if (v.mode === "DESK_SALE" && !perms.canDeskBill) {
      throw new AuthError("FORBIDDEN", 403, "Requires pos.counter_bill permission for Desk Counter sales.");
    }
    if (v.mode === "BOOK_ORDER" && !perms.canBookOrder) {
      throw new AuthError("FORBIDDEN", 403, "Requires orders.soft_lock permission to book orders.");
    }
    if (v.mode === "VAN_SALE" && (!perms.canDeskBill || !perms.canDispatchFleet)) {
      throw new AuthError("FORBIDDEN", 403, "Van spot sales require counter billing and dispatch permissions.");
    }
    if (perms.lockedVanWarehouseId && v.warehouseId !== perms.lockedVanWarehouseId) {
      throw new AuthError("FORBIDDEN", 403, "Van Salesman can only bill from their assigned vehicle warehouse.");
    }

    const [[tenantRow], [brandRow], [wh]] = await Promise.all([
      tx.select({ rules: tenants.workflowRulesConfig }).from(tenants).where(eq(tenants.id, session.activeTenantId)).limit(1),
      tx.select({ enablePosCounter: tenantBrandConfigs.enablePosCounter, enableOrderTakerSfa: tenantBrandConfigs.enableOrderTakerSfa }).from(tenantBrandConfigs).where(eq(tenantBrandConfigs.tenantId, session.activeTenantId)).limit(1),
      tx.select().from(warehouses).where(and(eq(warehouses.id, v.warehouseId), eq(warehouses.tenantId, session.activeTenantId))).limit(1),
    ]);
    if (v.mode === "DESK_SALE" && brandRow && !brandRow.enablePosCounter) {
      throw new SalesDomainError("CHANNEL_DISABLED", "Counter POS Terminal is disabled in Organization Settings.", 403);
    }
    if ((v.mode === "BOOK_ORDER" || v.mode === "VAN_SALE") && brandRow && !brandRow.enableOrderTakerSfa) {
      throw new SalesDomainError("CHANNEL_DISABLED", "Field Order Taker (SFA) is disabled in Organization Settings.", 403);
    }
    if (!wh) throw new SalesDomainError("NOT_FOUND", "Selected source warehouse not found.", 404);
    const rules = tenantRow?.rules;

    if (!v.isWalkIn && v.customerId) {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${session.activeTenantId}|CUST_CREDIT|${v.customerId}`}))`);
    }

    const cust = v.isWalkIn
      ? await ensureWalkInCustomerInTx(tx, session.activeTenantId)
      : v.customerId
        ? (await tx.select().from(customers).where(and(eq(customers.id, v.customerId), eq(customers.tenantId, session.activeTenantId))).limit(1))[0]
        : undefined;
    if (!cust) throw new SalesDomainError("NOT_FOUND", "Customer / Shop not found.", 404);

    const todayIso = new Date().toISOString().slice(0, 10);
    const productIds = [...new Set(v.lines.map((l) => l.productId))];
    const [prodRows, uomRows, tierRows, specialRows, openCustInvs] = await Promise.all([
      tx.select().from(products).where(and(eq(products.tenantId, session.activeTenantId), inArray(products.id, productIds))),
      tx.select().from(productUomConversions).where(and(eq(productUomConversions.tenantId, session.activeTenantId), inArray(productUomConversions.productId, productIds))),
      tx.select().from(priceTierRules).where(and(eq(priceTierRules.tenantId, session.activeTenantId), inArray(priceTierRules.productId, productIds), eq(priceTierRules.isActive, true))),
      !v.isWalkIn
        ? tx.select().from(customerSpecialRates).where(and(eq(customerSpecialRates.tenantId, session.activeTenantId), eq(customerSpecialRates.customerId, cust.id), inArray(customerSpecialRates.productId, productIds), eq(customerSpecialRates.isActive, true), lte(customerSpecialRates.effectiveFrom, todayIso), or(isNull(customerSpecialRates.effectiveTo), gte(customerSpecialRates.effectiveTo, todayIso))))
        : Promise.resolve([]),
      tx.select({ invoiceDate: salesInvoices.invoiceDate, balanceDueOnKhata: salesInvoices.balanceDueOnKhata }).from(salesInvoices).where(and(eq(salesInvoices.tenantId, session.activeTenantId), eq(salesInvoices.customerId, cust.id), gt(salesInvoices.balanceDueOnKhata, "0.00"))),
    ]);

    await sweepExpiredSoftLocksInTx(tx, session.activeTenantId, productIds);
    const candidatesByProd = await loadWarehouseFefoCandidatesBatchInTx(tx, session.activeTenantId, wh.id, wh.warehouseName, productIds);

    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const uomMap = new Map(uomRows.map((u) => [`${u.productId}|${u.uomName}`, u.conversionToBaseQty]));
    const tiersByProd = new Map<string, Array<{ buyerTier: typeof tierRows[number]["buyerTier"]; standardUnitPrice: string; minFloorPrice: string }>>();
    for (const tr of tierRows) {
      const arr = tiersByProd.get(tr.productId) ?? [];
      arr.push({ buyerTier: tr.buyerTier, standardUnitPrice: tr.standardTierUnitPrice, minFloorPrice: tr.minSellingFloorPrice });
      tiersByProd.set(tr.productId, arr);
    }
    const specialByProd = new Map(specialRows.map((s) => [s.productId, { agreedNetUnitPrice: s.agreedNetUnitPrice, minFloorPriceOverride: s.minFloorPriceOverride }]));
    const managerPinUserId = await verifyManagerOverridePinInTx(
      tx,
      session.activeTenantId,
      v.managerOverridePin,
      session.userId
    );

    let grossTotalCents = BI_ZERO;
    let itemDiscountTotalCents = BI_ZERO;
    let subtotalAfterLineDiscCents = BI_ZERO;
    let totalCogsCents = BI_ZERO;

    const draftLines = v.lines.map((line) => {
      const prod = prodMap.get(line.productId);
      if (!prod) throw new SalesDomainError("NOT_FOUND", "Product in cart not found.", 404);
      const factor = line.orderedUom === prod.baseUom ? "1.0000" : (uomMap.get(`${prod.id}|${line.orderedUom}`) ?? "1.0000");
      const baseQtyStr = convertToBaseQty(line.orderedQty, factor);
      const baseQtyScale4 = toScale4(baseQtyStr);

      const resolvedPrice = resolveProductSellPricing({
        buyerTier: cust.buyerTier,
        isWalkIn: v.isWalkIn,
        canViewWholesale: !v.isWalkIn,
        canViewFloor: true,
        tiers: tiersByProd.get(prod.id) ?? [],
        specialRate: specialByProd.get(prod.id) ?? null,
        activeBatches: candidatesByProd.get(prod.id) ?? [],
      });
      const stdPrice = toCents(resolvedPrice.effectiveUnitPrice) > BI_ZERO ? resolvedPrice.effectiveUnitPrice : (line.negotiatedUnitPrice ?? "0.00");
      const stdPriceCents = toCents(stdPrice);
      if (stdPriceCents <= BI_ZERO) throw new SalesDomainError("VALIDATION_ERROR", `${prod.productName} has no configured base price.`, 400);
      const floorPrice = resolvedPrice.floorPrice ?? "0.00";

      const lineGrossCents = roundDivHalfUp(stdPriceCents * baseQtyScale4, BI_SCALE4);
      let lineDiscountCents = computeDiscountCents(lineGrossCents, line.lineDiscountType, line.lineDiscountValue, `${prod.productName} discount`);
      if (line.lineDiscountType === "NONE" && !v.isWalkIn && line.negotiatedUnitPrice) {
        const legacyNetCents = roundDivHalfUp(toCents(line.negotiatedUnitPrice) * baseQtyScale4, BI_SCALE4);
        if (legacyNetCents < lineGrossCents) lineDiscountCents = lineGrossCents - legacyNetCents;
      }
      if (lineDiscountCents >= lineGrossCents) {
        throw new SalesDomainError("VALIDATION_ERROR", `${prod.productName} discount must be less than line gross amount.`, 400);
      }

      const lineNetCents = lineGrossCents - lineDiscountCents;
      grossTotalCents += lineGrossCents;
      itemDiscountTotalCents += lineDiscountCents;
      subtotalAfterLineDiscCents += lineNetCents;
      return { productId: prod.id, productName: prod.productName, orderedUom: line.orderedUom, orderedQty: line.orderedQty, baseQtyStr, baseQtyScale4, stdPrice, floorPrice, lineGrossCents, lineDiscountCents, lineNetCents };
    });

    const billDiscountCents = computeDiscountCents(subtotalAfterLineDiscCents, v.billDiscountType, v.billDiscountValue, "Bill discount");
    if (billDiscountCents >= subtotalAfterLineDiscCents) {
      throw new SalesDomainError("VALIDATION_ERROR", "Total bill discount must be less than bill subtotal.", 400);
    }
    const totalDiscountCents = itemDiscountTotalCents + billDiscountCents;
    const netTotalCents = grossTotalCents - totalDiscountCents;
    if (totalDiscountCents > BI_ZERO && !perms.canApplyDiscount && !managerPinUserId) {
      throw new SalesDomainError("DISCOUNT_FORBIDDEN", "Missing pos.apply_discount permission. Remove discount or enter Manager Override PIN.", 403);
    }

    let floorBreachedByPin = false;
    let floorBreachPending = false;
    let floorBreachRateStr: string | null = null;
    let floorBreachMinStr: string | null = null;
    const preparedLines = draftLines.map((line) => {
      const proRataBillDisc = subtotalAfterLineDiscCents > BI_ZERO ? roundDivHalfUp(billDiscountCents * line.lineNetCents, subtotalAfterLineDiscCents) : BI_ZERO;
      const effectiveLineNetCents = line.lineNetCents - proRataBillDisc;
      const floorLineCents = roundDivHalfUp(toCents(line.floorPrice) * line.baseQtyScale4, BI_SCALE4);
      const effectiveUnitScale4 = roundDivHalfUp(effectiveLineNetCents * BI_MILLION, line.baseQtyScale4);
      const effectiveUnitStr = fromScale4(effectiveUnitScale4);

      if (!v.isWalkIn && floorLineCents > BI_ZERO && effectiveLineNetCents < floorLineCents) {
        if (v.mode === "BOOK_ORDER" && v.requestFloorApproval && !perms.canOverrideFloor && !managerPinUserId) {
          floorBreachPending = true;
          floorBreachRateStr = Number(effectiveUnitStr).toFixed(2);
          floorBreachMinStr = line.floorPrice;
        } else if (!perms.canOverrideFloor && !managerPinUserId) {
          throw new SalesDomainError(
            "FLOOR_PRICE_BLOCKED",
            `${line.productName} net rate Rs. ${Number(effectiveUnitStr).toFixed(2)} is below Floor MSP Rs. ${line.floorPrice}. Reduce discount or enter Manager Override PIN.`,
            403
          );
        } else if (managerPinUserId) {
          floorBreachedByPin = true;
          floorBreachRateStr = Number(effectiveUnitStr).toFixed(2);
          floorBreachMinStr = line.floorPrice;
        }
      }
      return { ...line, effectiveUnitStr };
    });

    const cashCents = v.mode === "BOOK_ORDER" ? BI_ZERO : toCents(v.cashPaidAmount);
    const cardCents = v.mode === "BOOK_ORDER" ? BI_ZERO : toCents(v.cardOrQrPaidAmount);
    if (cashCents + cardCents > netTotalCents) throw new SalesDomainError("VALIDATION_ERROR", "Paid tender exceeds invoice net total.", 400);
    const creditDeltaCents = netTotalCents - cashCents - cardCents;
    if (v.isWalkIn && creditDeltaCents > BI_ZERO) throw new SalesDomainError("VALIDATION_ERROR", "Walk-In Cash Desk orders must be paid in full.", 400);

    let creditGateStatus: CreditGateStatus = "PASSED";
    if (creditDeltaCents > BI_ZERO) {
      const openBills = openCustInvs.filter((i) => toCents(i.balanceDueOnKhata) > BI_ZERO);
      const overdue = openBills.some((i) => Math.floor((Date.now() - new Date(`${i.invoiceDate}T00:00:00Z`).getTime()) / 86_400_000) > cust.creditAgingLimitDays);
      const nextBal = toCents(cust.currentOutstandingBalance) + creditDeltaCents;
      if (cust.hasChequeBounceLock) creditGateStatus = "HELD_CHEQUE_BOUNCE_LOCK";
      else if (!cust.allowCreditBilling || nextBal > toCents(cust.creditLimitAmount)) creditGateStatus = "HELD_LIMIT_EXCEEDED";
      else if (overdue) creditGateStatus = "HELD_OVERDUE_BILLS";
      else if (openBills.length >= cust.maxOpenUnpaidBills) creditGateStatus = "HELD_MAX_OPEN_BILLS";

      if (creditGateStatus !== "PASSED") {
        if (managerPinUserId) creditGateStatus = "MANAGER_OVERRIDDEN";
        else if (v.mode !== "BOOK_ORDER" || rules?.creditLimitHardBlock) {
          throw new SalesDomainError("CREDIT_GATE_BLOCKED", `Credit gate triggered (${creditGateStatus.replaceAll("_", " ")}). Collect cash or enter Manager PIN.`, 403);
        }
      }
    }

    const orderChannel = v.mode === "DESK_SALE" ? "POS_COUNTER" : v.mode === "VAN_SALE" ? "VAN_SALES" : "ORDER_TAKER_APP";
    const orderNumber = makeSalesCode(v.mode === "DESK_SALE" ? "POS" : v.mode === "VAN_SALE" ? "VAN" : "ORD");
    const [order] = await tx
      .insert(salesOrders)
      .values({
        tenantId: session.activeTenantId,
        warehouseId: wh.id,
        customerId: cust.id,
        orderNumber,
        orderChannel,
        appliedBuyerTier: cust.buyerTier,
        bookedByUserId: session.userId,
        creditGateStatus,
        creditOverrideByUserId: managerPinUserId,
        fulfillmentStatus: v.mode === "BOOK_ORDER" ? "SOFT_LOCKED_PENDING" : "DELIVERED_FULL",
        isFrozenByChequeBounce: cust.hasChequeBounceLock,
        grossTotalAmount: fromCents(grossTotalCents),
        bargainDiscountTotal: fromCents(totalDiscountCents),
        netPayableAmount: fromCents(netTotalCents),
      })
      .returning();

    await recordOrderMakerCheckerInTx(tx, {
      tenantId: session.activeTenantId,
      orderId: order.id,
      orderNumber,
      actorUserId: session.userId,
      managerPinUserId,
      creditGateStatus,
      netTotalStr: fromCents(netTotalCents),
      creditLimitAmount: cust.creditLimitAmount,
      overrideReason: v.overrideReason,
      floorBreachedByPin,
      floorBreachPending,
      floorBreachRateStr,
      floorBreachMinStr,
    });

    const lockExpiry = new Date(Date.now() + (rules?.softLockExpiryMinutes ?? 240) * 60_000);
    const preemptedByOrder = new Map<string, PreemptedOrderSummary>();
        for (const line of preparedLines) {
          let candidates = candidatesByProd.get(line.productId) ?? [];
          let alloc = allocateFefoBatches(candidates, line.baseQtyStr, rules?.strictFefoEnabled ?? true);

          if (toScale4(alloc.shortfallBaseQty) > BI_ZERO && v.mode === "DESK_SALE" && v.allowPosPreempt && perms.canPreemptSoftLock) {
            const pre = await preemptLocksForProductInTx(tx, { tenantId: session.activeTenantId, warehouseId: wh.id, productId: line.productId, neededScale4: toScale4(alloc.shortfallBaseQty), actorUserId: session.userId, reason: v.overrideReason });
            for (const o of pre.preemptedOrders) preemptedByOrder.set(o.orderId, o);
            candidates = await loadWarehouseFefoCandidatesInTx(tx, session.activeTenantId, wh.id, line.productId, wh.warehouseName);
            candidatesByProd.set(line.productId, candidates);
            alloc = allocateFefoBatches(candidates, line.baseQtyStr, rules?.strictFefoEnabled ?? true);
          }

            if (toScale4(alloc.shortfallBaseQty) > BI_ZERO) {
              throw new SalesDomainError("INSUFFICIENT_STOCK", `${line.productName}: only ${alloc.allocatedBaseQty} ready in ${wh.warehouseName}.`, 409);
            }

            const candMap = new Map(candidates.map((c) => [c.batchId, c]));
            let primaryBatchId: string | null = null;
            for (const slice of alloc.slices) {
              if (!primaryBatchId) primaryBatchId = slice.batchId;
              const takeScale4 = toScale4(slice.allocatedBaseQty);
              const matchedCand = candMap.get(slice.batchId);
              totalCogsCents += multiplyScale4ByPriceCents(takeScale4, toScale4(matchedCand?.landedUnitCost ?? "0.0000"));
              if (matchedCand) {
                const remAvail = toScale4(matchedCand.availableBaseQty) - takeScale4;
                matchedCand.availableBaseQty = fromScale4(remAvail > BI_ZERO ? remAvail : BI_ZERO);
              }
              await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: wh.id, productId: line.productId, batchId: slice.batchId, bucket: "SALEABLE", deltaScale4: -takeScale4 });
              if (v.mode === "BOOK_ORDER") {
                const reservedBalId = await adjustStockBucketInTx(tx, { tenantId: session.activeTenantId, warehouseId: wh.id, productId: line.productId, batchId: slice.batchId, bucket: "SOFT_LOCKED_RESERVED", deltaScale4: takeScale4 });
                await tx.insert(stockReservations).values({ tenantId: session.activeTenantId, stockBalanceId: reservedBalId, salesOrderId: order.id, productId: line.productId, batchId: slice.batchId, channelSource: orderChannel, reservedBaseQty: slice.allocatedBaseQty, softLockExpiresAt: lockExpiry, status: "ACTIVE_LOCK" });
              }
            }

            await tx.insert(salesOrderLines).values({
              tenantId: session.activeTenantId, salesOrderId: order.id, productId: line.productId, allocatedBatchId: primaryBatchId,
              orderedUom: line.orderedUom, orderedQty: line.orderedQty, orderedBaseQty: line.baseQtyStr,
              standardTierUnitPrice: line.stdPrice, negotiatedUnitPrice: line.stdPrice, minFloorPriceSnapshot: line.floorPrice,
              effectiveNetUnitPriceAfterScheme: line.effectiveUnitStr, distributorFundedDiscountAmount: fromCents(line.lineDiscountCents), lineNetTotal: fromCents(line.lineNetCents),
            });
          }

    const invOut =
      v.mode === "DESK_SALE" || v.mode === "VAN_SALE"
        ? await finalizeImmediateInvoiceInTx(tx, {
          tenantId: session.activeTenantId, actorUserId: session.userId, mode: v.mode, orderId: order.id,
          customerId: cust.id, customerName: cust.shopOrBuyerName, customerBalance: cust.currentOutstandingBalance,
          grossTotalCents, totalDiscountCents, netTotalCents, cashCents, cardCents, creditDeltaCents, totalCogsCents,
        })
        : null;

    const netStr = fromCents(netTotalCents);
    await writeSalesAudit(tx, {
      tenantId: session.activeTenantId, actorUserId: session.userId,
      actionType: v.mode === "BOOK_ORDER" ? "BOOK_SALES_ORDER" : v.mode === "VAN_SALE" ? "COMPLETE_VAN_SALE" : "COMPLETE_DESK_SALE",
      entityTable: "sales_orders", entityId: order.id,
      newValues: { orderNumber, invoiceNumber: invOut?.invoiceNumber ?? null, mode: v.mode, customerId: cust.id, warehouseId: wh.id, grossTotalAmount: fromCents(grossTotalCents), totalDiscountAmount: fromCents(totalDiscountCents), billDiscountType: v.billDiscountType, netPayableAmount: netStr, creditGateStatus, managerPinOverride: Boolean(managerPinUserId) },
      meta,
    });
    return {
      result: { orderId: order.id, orderNumber, invoiceId: invOut?.invoiceId ?? null, invoiceNumber: invOut?.invoiceNumber ?? null, creditGateStatus, netPayableAmount: netStr },
      notif: { tenantId: session.activeTenantId, actorUserId: session.userId, actorName: session.fullName, mode: v.mode, orderId: order.id, orderNumber, customerId: cust.id, customerName: cust.shopOrBuyerName, isWalkIn: v.isWalkIn, warehouseId: wh.id, warehouseName: wh.warehouseName, netPayableAmount: netStr, creditGateStatus, managerPinUserId, floorBreachedByPin, preemptedOrders: [...preemptedByOrder.values()], deductedProductIds: productIds },
    };
  });
  scheduleNotificationsAfter(() => emitSaleOrOrderNotifications(txOut.notif));
  return txOut.result;
}
