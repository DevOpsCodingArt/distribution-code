import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { type DatabaseTransaction, withTenantContext } from "@/db";
import { products } from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches, stockBalances, stockReservations, warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { allocateFefoBatches, type FefoBatchCandidate } from "@/lib/core-engine/fefo-allocator";
import { fromScale4, toScale4 } from "@/lib/core-engine/money";
import { scheduleNotificationsAfter } from "@/lib/notifications/dispatch";
import { emitVanStockTransferNotification } from "@/lib/notifications/emit-inventory-finance";
import { buildSalesPermissions, writeSalesAudit } from "./sales-route-helpers";
import { stockTransferSchema, validateSalesSchema } from "./sales-schemas";
import { type SalesAuditMeta, SalesDomainError } from "./sales-types";

const BI_ZERO = BigInt(0);

export interface EnrichedFefoCandidate extends FefoBatchCandidate {
  landedUnitCost: string;
  batchRetailerPriceOverride: string | null;
}

export async function loadWarehouseFefoCandidatesBatchInTx(
  tx: DatabaseTransaction,
  tenantId: string,
  warehouseId: string,
  warehouseName: string,
  productIds: readonly string[]
): Promise<Map<string, EnrichedFefoCandidate[]>> {
  const byProd = new Map<string, EnrichedFefoCandidate[]>();
  if (productIds.length === 0) return byProd;

  const rows = await tx
    .select({
      productId: stockBalances.productId,
      stockBalanceId: stockBalances.id,
      warehouseId: stockBalances.warehouseId,
      batchId: stockBalances.batchId,
      qty: stockBalances.quantityInBaseUom,
      batchLotNumber: inventoryBatches.batchLotNumber,
      expiryDate: inventoryBatches.expiryDate,
      printedMrpPrice: inventoryBatches.printedMrpPrice,
      landedUnitCost: inventoryBatches.landedUnitCost,
      batchRetailerPriceOverride: inventoryBatches.batchRetailerPriceOverride,
      isExpiredBlocked: inventoryBatches.isExpiredBlocked,
      isRecalledByPrincipal: inventoryBatches.isRecalledByPrincipal,
      createdAt: inventoryBatches.createdAt,
    })
    .from(stockBalances)
    .innerJoin(inventoryBatches, eq(stockBalances.batchId, inventoryBatches.id))
    .where(and(eq(stockBalances.tenantId, tenantId), eq(stockBalances.warehouseId, warehouseId), inArray(stockBalances.productId, [...productIds]), eq(stockBalances.ownershipType, "DISTRIBUTOR_OWN"), eq(stockBalances.stockBucket, "SALEABLE")))
    .orderBy(asc(inventoryBatches.expiryDate), asc(inventoryBatches.createdAt));

  for (const r of rows) {
    const list = byProd.get(r.productId) ?? [];
    list.push({
      stockBalanceId: r.stockBalanceId,
      warehouseId: r.warehouseId,
      warehouseName,
      binCode: null,
      batchId: r.batchId,
      batchLotNumber: r.batchLotNumber,
      expiryDate: r.expiryDate,
      printedMrpPrice: r.printedMrpPrice,
      landedUnitCost: r.landedUnitCost,
      batchRetailerPriceOverride: r.batchRetailerPriceOverride,
      availableBaseQty: r.qty,
      isExpiredBlocked: r.isExpiredBlocked,
      isRecalledByPrincipal: r.isRecalledByPrincipal,
      createdAtIso: r.createdAt.toISOString(),
    });
    byProd.set(r.productId, list);
  }
  return byProd;
}

export async function loadWarehouseFefoCandidatesInTx(
  tx: DatabaseTransaction,
  tenantId: string,
  warehouseId: string,
  productId: string,
  knownWarehouseName?: string
): Promise<EnrichedFefoCandidate[]> {
  let whName = knownWarehouseName;
  if (!whName) {
    const [whRow] = await tx
      .select({ warehouseName: warehouses.warehouseName })
      .from(warehouses)
      .where(and(eq(warehouses.id, warehouseId), eq(warehouses.tenantId, tenantId)))
      .limit(1);
    whName = whRow?.warehouseName ?? "Warehouse";
  }
  const byProd = await loadWarehouseFefoCandidatesBatchInTx(tx, tenantId, warehouseId, whName, [productId]);
  return byProd.get(productId) ?? [];
}

export async function adjustStockBucketInTx(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    warehouseId: string;
    productId: string;
    batchId: string;
    bucket: "SALEABLE" | "SOFT_LOCKED_RESERVED" | "IN_TRANSIT_GIT" | "QUARANTINE_INSPECTION";
    deltaScale4: bigint;
  }
): Promise<string> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`${params.tenantId}|STK|${params.warehouseId}|${params.productId}|${params.batchId}|${params.bucket}`}))`
  );

  const baseFilters = and(
    eq(stockBalances.tenantId, params.tenantId),
    eq(stockBalances.warehouseId, params.warehouseId),
    eq(stockBalances.productId, params.productId),
    eq(stockBalances.batchId, params.batchId),
    eq(stockBalances.ownershipType, "DISTRIBUTOR_OWN"),
    eq(stockBalances.stockBucket, params.bucket)
  );

  // Deductions match any row in the bucket (including binned or supplier-tagged rows); additions coalesce on default pool row
  const [existing] = await tx
    .select({ id: stockBalances.id, qty: stockBalances.quantityInBaseUom })
    .from(stockBalances)
    .where(
      params.deltaScale4 < BI_ZERO
        ? baseFilters
        : and(baseFilters, isNull(stockBalances.binId), isNull(stockBalances.ownerSupplierId))
    )
    .orderBy(desc(stockBalances.quantityInBaseUom))
    .limit(1);

  if (existing) {
    const next = toScale4(existing.qty) + params.deltaScale4;
    if (next < BI_ZERO) {
      throw new SalesDomainError("INSUFFICIENT_STOCK", "Insufficient stock in selected warehouse bucket.", 409);
    }
    await tx
      .update(stockBalances)
      .set({ quantityInBaseUom: fromScale4(next), updatedAt: new Date() })
      .where(eq(stockBalances.id, existing.id));
    return existing.id;
  }

  if (params.deltaScale4 < BI_ZERO) {
    throw new SalesDomainError("INSUFFICIENT_STOCK", "No stock balance row available to deduct.", 409);
  }

  const [inserted] = await tx
    .insert(stockBalances)
    .values({
      tenantId: params.tenantId,
      warehouseId: params.warehouseId,
      productId: params.productId,
      batchId: params.batchId,
      ownershipType: "DISTRIBUTOR_OWN",
      stockBucket: params.bucket,
      quantityInBaseUom: fromScale4(params.deltaScale4),
    })
    .returning({ id: stockBalances.id });
  return inserted.id;
}

export async function sweepExpiredSoftLocksInTx(
  tx: DatabaseTransaction,
  tenantId: string,
  productIdOrIds?: string | readonly string[]
): Promise<number> {
  const productFilter =
    typeof productIdOrIds === "string"
      ? [eq(stockReservations.productId, productIdOrIds)]
      : Array.isArray(productIdOrIds) && productIdOrIds.length > 0
        ? [inArray(stockReservations.productId, [...productIdOrIds])]
        : [];

  const expiredRows = await tx
    .select({
      id: stockReservations.id,
      stockBalanceId: stockReservations.stockBalanceId,
      productId: stockReservations.productId,
      batchId: stockReservations.batchId,
      reservedBaseQty: stockReservations.reservedBaseQty,
      warehouseId: stockBalances.warehouseId,
    })
    .from(stockReservations)
    .innerJoin(stockBalances, eq(stockReservations.stockBalanceId, stockBalances.id))
    .where(and(eq(stockReservations.tenantId, tenantId), eq(stockReservations.status, "ACTIVE_LOCK"), sql`${stockReservations.softLockExpiresAt} <= NOW()`, ...productFilter));

  if (expiredRows.length === 0) return 0;

  let releasedCount = 0;
  for (const row of expiredRows) {
    // Atomic claim prevents concurrent sweepers from double-releasing the same reservation
    const [claimed] = await tx
      .update(stockReservations)
      .set({ status: "EXPIRED" })
      .where(and(eq(stockReservations.id, row.id), eq(stockReservations.status, "ACTIVE_LOCK")))
      .returning({ id: stockReservations.id });
    if (!claimed) continue;

    releasedCount += 1;
    const qtyScale4 = toScale4(row.reservedBaseQty);
    await adjustStockBucketInTx(tx, {
      tenantId,
      warehouseId: row.warehouseId,
      productId: row.productId,
      batchId: row.batchId,
      bucket: "SOFT_LOCKED_RESERVED",
      deltaScale4: -qtyScale4,
    });
    await adjustStockBucketInTx(tx, {
      tenantId,
      warehouseId: row.warehouseId,
      productId: row.productId,
      batchId: row.batchId,
      bucket: "SALEABLE",
      deltaScale4: qtyScale4,
    });
  }
  return releasedCount;
}

export async function transferStockBetweenWarehouses(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: SalesAuditMeta
): Promise<{ transferredQty: string; batchCount: number }> {
  const perms = buildSalesPermissions(session);
  if (!perms.canTransferStock) {
    throw new AuthError("FORBIDDEN", 403, "Requires inventory or fleet manager permission to transfer stock.");
  }
  const parsed = validateSalesSchema(stockTransferSchema, body);
  if (!parsed.ok) throw new SalesDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    const whRows = await tx
      .select({ id: warehouses.id, warehouseName: warehouses.warehouseName, assignedVehicleUserId: warehouses.assignedVehicleUserId })
      .from(warehouses)
      .where(
        and(
          eq(warehouses.tenantId, session.activeTenantId),
          sql`${warehouses.id} IN (${v.fromWarehouseId}, ${v.toWarehouseId})`
        )
      );
    const [prodRow] = await tx
      .select({ productName: products.productName })
      .from(products)
      .where(and(eq(products.id, v.productId), eq(products.tenantId, session.activeTenantId)))
      .limit(1);
    if (whRows.length < 2) throw new SalesDomainError("NOT_FOUND", "Both warehouses must exist in this tenant.", 404);
    const toWh = whRows.find((w) => w.id === v.toWarehouseId);

    await sweepExpiredSoftLocksInTx(tx, session.activeTenantId, v.productId);
    const candidates = await loadWarehouseFefoCandidatesInTx(tx, session.activeTenantId, v.fromWarehouseId, v.productId);
    const alloc = allocateFefoBatches(candidates, v.qtyBase, true);
    if (toScale4(alloc.shortfallBaseQty) > BI_ZERO) {
      throw new SalesDomainError(
        "INSUFFICIENT_STOCK",
        `Only ${alloc.allocatedBaseQty} units available in source warehouse to transfer.`,
        409
      );
    }

    for (const slice of alloc.slices) {
      const moveScale4 = toScale4(slice.allocatedBaseQty);
      await adjustStockBucketInTx(tx, {
        tenantId: session.activeTenantId,
        warehouseId: v.fromWarehouseId,
        productId: v.productId,
        batchId: slice.batchId,
        bucket: "SALEABLE",
        deltaScale4: -moveScale4,
      });
      await adjustStockBucketInTx(tx, {
        tenantId: session.activeTenantId,
        warehouseId: v.toWarehouseId,
        productId: v.productId,
        batchId: slice.batchId,
        bucket: "SALEABLE",
        deltaScale4: moveScale4,
      });
    }

    await writeSalesAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "INTERNAL_STOCK_TRANSFER",
      entityTable: "stock_balances",
      entityId: v.productId,
      newValues: {
        fromWarehouseId: v.fromWarehouseId,
        toWarehouseId: v.toWarehouseId,
        qtyBase: v.qtyBase,
        batchesMoved: alloc.slices.map((s) => ({ batchLot: s.batchLotNumber, qty: s.allocatedBaseQty })),
      },
      reason: v.notes,
      meta,
    });

    return {
      result: { transferredQty: alloc.allocatedBaseQty, batchCount: alloc.slices.length },
      toWhName: toWh?.warehouseName ?? "Van",
      assignedVehicleUserId: toWh?.assignedVehicleUserId ?? null,
      productName: prodRow?.productName ?? "SKU",
    };
  });

  if (txOut.assignedVehicleUserId) {
    scheduleNotificationsAfter(() =>
      emitVanStockTransferNotification({
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        toWarehouseId: v.toWarehouseId,
        toWarehouseName: txOut.toWhName,
        assignedVehicleUserId: txOut.assignedVehicleUserId,
        productName: txOut.productName,
        transferredQty: txOut.result.transferredQty,
      })
    );
  }
  return txOut.result;
}

export async function getActiveReservationsSumInTx(
  tx: DatabaseTransaction,
  tenantId: string
): Promise<Map<string, bigint>> {
  const rows = await tx
    .select({ productId: stockReservations.productId, qty: stockReservations.reservedBaseQty })
    .from(stockReservations)
    .where(
      and(
        eq(stockReservations.tenantId, tenantId),
        eq(stockReservations.status, "ACTIVE_LOCK"),
        sql`${stockReservations.softLockExpiresAt} > NOW()`
      )
    );
  const byProd = new Map<string, bigint>();
  for (const r of rows) {
    byProd.set(r.productId, (byProd.get(r.productId) ?? BI_ZERO) + toScale4(r.qty));
  }
  return byProd;
}
