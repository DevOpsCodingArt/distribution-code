import { and, eq, isNull, sql } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { tenantBranches } from "@/db/schema/01-tenant-and-network";
import { products, productUomConversions } from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches, stockBalances, warehouseBins, warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { suppliers } from "@/db/schema/05-supplier-procurement-grn";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { postBalancedJournalEntryInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { computeWeightedAvgScale4, fromScale4, multiplyScale4ByPriceCents, toScale4 } from "@/lib/core-engine/money";
import { convertToBaseQty } from "@/lib/core-engine/uom-engine";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import {
  emitBatchExpiryActionNotification,
  emitBatchReceivedNotification,
} from "@/lib/notifications/emit-inventory-finance";
import { diffDaysFromToday, getTodayUtcYmd } from "./expiry-helpers";
import { batchActionSchema, batchReceiveSchema, quickWarehouseSchema, validateSchema } from "./inventory-schemas";
import { type AuditMetaInput, InventoryDomainError } from "./inventory-types";
import { assertInventoryManage, makeSecureCode, writeInventoryAudit } from "./route-helpers";

const BI_ZERO = BigInt(0);

export async function createQuickWarehouse(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string; warehouseCode: string }> {
  assertInventoryManage(session);
  const parsed = validateSchema(quickWarehouseSchema, body);
  if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);

  return withTenantContext(session.activeTenantId, async (tx) => {
    let branchId = session.activeBranchId ?? "";
    if (!branchId) {
      const [br] = await tx.select({ id: tenantBranches.id }).from(tenantBranches).where(eq(tenantBranches.tenantId, session.activeTenantId)).limit(1);
      if (!br) throw new InventoryDomainError("NOT_FOUND", "Create a branch first before adding warehouses.", 404);
      branchId = br.id;
    }

    const warehouseCode = makeSecureCode("WH");
    const [created] = await tx
      .insert(warehouses)
      .values({
        tenantId: session.activeTenantId,
        branchId,
        warehouseCode,
        warehouseName: parsed.data.warehouseName,
        warehouseType: "MAIN_GODOWN",
        isActive: true,
      })
      .returning({ id: warehouses.id, warehouseCode: warehouses.warehouseCode });

    await writeInventoryAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "CREATE_WAREHOUSE",
      entityTable: "warehouses",
      entityId: created.id,
      newValues: { warehouseCode, warehouseName: parsed.data.warehouseName },
      meta,
    });
    return created;
  });
}

export async function receiveSupplyBatch(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ batchId: string; stockBalanceId: string; addedBaseQty: string; expiryStatus: string }> {
  assertInventoryManage(session);
  const parsed = validateSchema(batchReceiveSchema, body);
  if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;
  const canViewCost = session.permissions.includes("pricing.view_cost");
  const canSetClearance = session.permissions.includes("pricing.view_floor") || session.permissions.includes("rbac.manage_users");

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const [[wh], [prod], uoms] = await Promise.all([
      tx.select().from(warehouses).where(and(eq(warehouses.id, v.warehouseId), eq(warehouses.tenantId, session.activeTenantId))).limit(1),
      tx.select().from(products).where(and(eq(products.id, v.productId), eq(products.tenantId, session.activeTenantId))).limit(1),
      tx.select().from(productUomConversions).where(and(eq(productUomConversions.tenantId, session.activeTenantId), eq(productUomConversions.productId, v.productId))),
    ]);
    if (!wh || !wh.isActive) throw new InventoryDomainError("NOT_FOUND", "Active warehouse not found.", 404);
    if (!prod) throw new InventoryDomainError("NOT_FOUND", "Product not found.", 404);

    if (v.binId) {
      const [bin] = await tx.select({ id: warehouseBins.id }).from(warehouseBins).where(and(eq(warehouseBins.id, v.binId), eq(warehouseBins.warehouseId, wh.id), eq(warehouseBins.tenantId, session.activeTenantId))).limit(1);
      if (!bin) throw new InventoryDomainError("NOT_FOUND", "Selected bin does not belong to warehouse.", 404);
    }
    if (v.ownerSupplierId) {
      const [supp] = await tx.select({ id: suppliers.id }).from(suppliers).where(and(eq(suppliers.id, v.ownerSupplierId), eq(suppliers.tenantId, session.activeTenantId))).limit(1);
      if (!supp) throw new InventoryDomainError("NOT_FOUND", "Selected supplier not found.", 404);
    }

    if (prod.trackBatchAndExpiry && !v.expiryDate) {
      throw new InventoryDomainError("VALIDATION_ERROR", `Expiry Date is required for "${prod.productName}".`, 400);
    }

    const todayUtc = getTodayUtcYmd();
    const daysLeft = diffDaysFromToday(v.expiryDate, todayUtc);
    const isExpired = daysLeft !== null && daysLeft <= 0;
    const isShort = daysLeft !== null && daysLeft > 0 && prod.trackBatchAndExpiry && daysLeft < prod.minRemainingShelfLifeDaysAtGrn;

    if (isExpired && v.stockBucket === "SALEABLE" && v.shortExpiryDecision !== "HOLD_QUARANTINE") {
      throw new InventoryDomainError("VALIDATION_ERROR", "Expired batches cannot enter Saleable stock. Receive into Quarantine instead.", 400);
    }
    if (isShort && v.shortExpiryDecision === "NORMAL" && v.stockBucket === "SALEABLE") {
      throw new InventoryDomainError("VALIDATION_ERROR", `Short-expiry batch (${daysLeft}d left < ${prod.minRemainingShelfLifeDaysAtGrn}d policy) requires Accept Saleable or Hold Quarantine decision.`, 400);
    }

    const targetBucket =
      v.shortExpiryDecision === "HOLD_QUARANTINE" || isExpired ? "QUARANTINE_INSPECTION" : v.stockBucket;

    const uomRow = uoms.find((u) => u.uomName === v.uomName) ?? uoms.find((u) => u.uomName === prod.baseUom);
    if (!uomRow) throw new InventoryDomainError("VALIDATION_ERROR", `Unit ${v.uomName} is not configured.`, 400);

    const addedBaseQty = convertToBaseQty(v.enteredQty, uomRow.conversionToBaseQty);
    const addedScale4 = toScale4(addedBaseQty);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${session.activeTenantId}|${prod.id}|${wh.id}`}))`);

    const purchaseCost = canViewCost ? v.purchaseUnitCost : "0.0000";
    const landedCost = canViewCost ? (Number(v.landedUnitCost) > 0 ? v.landedUnitCost : v.purchaseUnitCost) : "0.0000";
    const clearance = canSetClearance ? v.clearanceRate : null;

    const [existingBatch] = await tx
      .select()
      .from(inventoryBatches)
      .where(and(eq(inventoryBatches.tenantId, session.activeTenantId), eq(inventoryBatches.productId, prod.id), eq(inventoryBatches.batchLotNumber, v.batchLotNumber)))
      .limit(1);

    let batchId: string;
    if (existingBatch) {
      if ((existingBatch.expiryDate ?? null) !== (v.expiryDate ?? null)) {
        throw new InventoryDomainError("DUPLICATE_RECORD", `Lot "${v.batchLotNumber}" already exists with Expiry ${existingBatch.expiryDate ?? "None"}. Use a new Lot # for different expiry.`, 409);
      }
      const existingBals = await tx.select({ qty: stockBalances.quantityInBaseUom }).from(stockBalances).where(and(eq(stockBalances.tenantId, session.activeTenantId), eq(stockBalances.batchId, existingBatch.id)));
      const prevQtyScale4 = existingBals.reduce((acc, r) => acc + toScale4(r.qty), BI_ZERO);
      const nextAvgCost = canViewCost
        ? fromScale4(computeWeightedAvgScale4(prevQtyScale4, toScale4(existingBatch.landedUnitCost), addedScale4, toScale4(landedCost)))
        : existingBatch.landedUnitCost;

      await tx
        .update(inventoryBatches)
        .set({
          landedUnitCost: nextAvgCost,
          printedMrpPrice: Number(v.printedMrpPrice) > 0 ? v.printedMrpPrice : existingBatch.printedMrpPrice,
          batchRetailerPriceOverride: clearance ?? existingBatch.batchRetailerPriceOverride,
          isExpiredBlocked: isExpired ? true : existingBatch.isExpiredBlocked,
        })
        .where(eq(inventoryBatches.id, existingBatch.id));
      batchId = existingBatch.id;
    } else {
      const [insertedBatch] = await tx
        .insert(inventoryBatches)
        .values({
          tenantId: session.activeTenantId,
          productId: prod.id,
          supplierId: v.ownerSupplierId,
          batchLotNumber: v.batchLotNumber,
          manufacturingDate: v.manufacturingDate,
          expiryDate: v.expiryDate,
          purchaseUnitCost: purchaseCost,
          landedUnitCost: landedCost,
          printedMrpPrice: v.printedMrpPrice,
          batchRetailerPriceOverride: clearance,
          isExpiredBlocked: isExpired,
          isRecalledByPrincipal: false,
        })
        .returning({ id: inventoryBatches.id });
      batchId = insertedBatch.id;
    }

    const [existingBal] = await tx
      .select()
      .from(stockBalances)
      .where(
        and(
          eq(stockBalances.tenantId, session.activeTenantId),
          eq(stockBalances.warehouseId, wh.id),
          v.binId ? eq(stockBalances.binId, v.binId) : isNull(stockBalances.binId),
          eq(stockBalances.productId, prod.id),
          eq(stockBalances.batchId, batchId),
          eq(stockBalances.ownershipType, v.ownershipType),
          v.ownerSupplierId ? eq(stockBalances.ownerSupplierId, v.ownerSupplierId) : isNull(stockBalances.ownerSupplierId),
          eq(stockBalances.stockBucket, targetBucket)
        )
      )
      .limit(1);

    const stockBalanceId = existingBal
      ? (await tx.update(stockBalances).set({ quantityInBaseUom: fromScale4(toScale4(existingBal.quantityInBaseUom) + addedScale4), updatedAt: new Date() }).where(eq(stockBalances.id, existingBal.id)).returning({ id: stockBalances.id }))[0].id
      : (await tx.insert(stockBalances).values({ tenantId: session.activeTenantId, warehouseId: wh.id, binId: v.binId, productId: prod.id, batchId, ownershipType: v.ownershipType, ownerSupplierId: v.ownerSupplierId, stockBucket: targetBucket, quantityInBaseUom: addedBaseQty }).returning({ id: stockBalances.id }))[0].id;

    const totalValueCents = multiplyScale4ByPriceCents(addedScale4, toScale4(landedCost));
    if (v.ownershipType === "DISTRIBUTOR_OWN" && totalValueCents > BI_ZERO) {
      await postBalancedJournalEntryInTx(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        entryDate: todayUtc,
        sourceType: "MANUAL_ADJUSTMENT_VOUCHER",
        sourceDocumentId: stockBalanceId,
        narration: `Batch stock ${prod.skuCode} (${v.batchLotNumber}) +${addedBaseQty} ${prod.baseUom}`,
        lines: [
          { accountCode: SYSTEM_GL_CODES.INVENTORY_OWN, debitCents: totalValueCents },
          { accountCode: SYSTEM_GL_CODES.OPENING_EQUITY, creditCents: totalValueCents },
        ],
      });
    }

    await writeInventoryAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "RECEIVE_BATCH_STOCK",
      entityTable: "stock_balances",
      entityId: stockBalanceId,
      newValues: { productId: prod.id, batchLotNumber: v.batchLotNumber, expiryDate: v.expiryDate, addedBaseQty, targetBucket, shortExpiryDecision: v.shortExpiryDecision },
      meta,
    });

    const expiryStatus = isExpired ? "EXPIRED" : isShort ? "SHORT" : v.expiryDate ? "LONG" : "NONE";
    return {
      result: { batchId, stockBalanceId, addedBaseQty, expiryStatus },
      notif: {
        tenantId: session.activeTenantId,
        batchId,
        productName: prod.productName,
        batchLotNumber: v.batchLotNumber,
        expiryStatus,
        daysLeft,
        targetBucket,
      },
    };
  });

  scheduleNotificationsAfter(() => emitBatchReceivedNotification(txOut.notif));
  return txOut.result;
}

export async function performBatchExpiryAction(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ batchId: string }> {
  assertInventoryManage(session);
  const parsed = validateSchema(batchActionSchema, body);
  if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  if (v.action === "UPDATE_CLEARANCE_RATE") {
    const ok = session.permissions.includes("pricing.view_floor") || session.permissions.includes("rbac.manage_users");
    if (!ok) throw new AuthError("FORBIDDEN", 403, "Requires pricing floor permission to set batch clearance rate.");
  }

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const [row] = await tx
      .select({ batch: inventoryBatches, productName: products.productName })
      .from(inventoryBatches)
      .innerJoin(products, eq(inventoryBatches.productId, products.id))
      .where(and(eq(inventoryBatches.id, v.batchId), eq(inventoryBatches.tenantId, session.activeTenantId)))
      .limit(1);
    if (!row) throw new InventoryDomainError("NOT_FOUND", "Batch not found.", 404);
    const { batch, productName } = row;
    if (v.action === "UNBLOCK_EXPIRED" && batch.expiryDate && batch.expiryDate <= getTodayUtcYmd()) {
      throw new InventoryDomainError("VALIDATION_ERROR", `Batch expired on ${batch.expiryDate} and cannot be unblocked.`, 400);
    }

    await tx
      .update(inventoryBatches)
      .set({
        isExpiredBlocked: v.action === "BLOCK_EXPIRED" ? true : v.action === "UNBLOCK_EXPIRED" ? false : batch.isExpiredBlocked,
        batchRetailerPriceOverride: v.action === "UPDATE_CLEARANCE_RATE" ? (v.clearanceRate ?? null) : batch.batchRetailerPriceOverride,
      })
      .where(eq(inventoryBatches.id, batch.id));

    if (v.action === "BLOCK_EXPIRED") {
      await tx.update(stockBalances).set({ stockBucket: "QUARANTINE_INSPECTION", updatedAt: new Date() }).where(and(eq(stockBalances.tenantId, session.activeTenantId), eq(stockBalances.batchId, batch.id), eq(stockBalances.stockBucket, "SALEABLE")));
    }

    await writeInventoryAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: `BATCH_${v.action}`,
      entityTable: "inventory_batches",
      entityId: batch.id,
      oldValues: { isExpiredBlocked: batch.isExpiredBlocked, batchRetailerPriceOverride: batch.batchRetailerPriceOverride },
      newValues: { action: v.action, clearanceRate: v.clearanceRate ?? null },
      meta,
    });
    return { batchId: batch.id, batchLotNumber: batch.batchLotNumber, productName };
  });

  scheduleNotificationsAfter(() =>
    emitBatchExpiryActionNotification({
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actorName: session.fullName,
      batchId: txOut.batchId,
      productName: txOut.productName,
      batchLotNumber: txOut.batchLotNumber,
      action: v.action,
      clearanceRate: v.clearanceRate ?? null,
    })
  );
  return { batchId: txOut.batchId };
}
