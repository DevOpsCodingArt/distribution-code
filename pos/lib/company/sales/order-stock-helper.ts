import { and, eq, inArray, sql } from "drizzle-orm";
import type { DatabaseTransaction } from "@/db";
import { inventoryBatches, stockBalances, stockReservations } from "@/db/schema/04-warehouse-fefo-depot";
import { salesOrderLines } from "@/db/schema/06-customer-schemes-sales";
import { allocateFefoBatches } from "@/lib/core-engine/fefo-allocator";
import { fromScale4, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import { type OrderChannel, SalesDomainError } from "./sales-types";
import {
  adjustStockBucketInTx,
  loadWarehouseFefoCandidatesInTx,
  sweepExpiredSoftLocksInTx,
} from "./stock-bucket-ops";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

export async function consumeOrderStockAndComputeCogsInTx(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    orderId: string;
    warehouseId: string;
    orderChannel: OrderChannel;
    strictFefoEnabled: boolean;
    targetMode: "DIRECT_SALE" | "IN_TRANSIT_GIT";
  }
): Promise<{ cogsCents: bigint }> {
  await sweepExpiredSoftLocksInTx(tx, params.tenantId);

  const [activeRes, ordLines] = await Promise.all([
    tx
      .select({
        id: stockReservations.id,
        productId: stockReservations.productId,
        batchId: stockReservations.batchId,
        qty: stockReservations.reservedBaseQty,
        warehouseId: stockBalances.warehouseId,
      })
      .from(stockReservations)
      .innerJoin(stockBalances, eq(stockReservations.stockBalanceId, stockBalances.id))
      .where(
        and(
          eq(stockReservations.tenantId, params.tenantId),
          eq(stockReservations.salesOrderId, params.orderId),
          eq(stockReservations.status, "ACTIVE_LOCK"),
          sql`${stockReservations.softLockExpiresAt} > NOW()`
        )
      ),
    tx
      .select()
      .from(salesOrderLines)
      .where(and(eq(salesOrderLines.tenantId, params.tenantId), eq(salesOrderLines.salesOrderId, params.orderId))),
  ]);

  const activeBatchIds = [...new Set(activeRes.map((r) => r.batchId))];
  const batchCostRows = activeBatchIds.length
    ? await tx
        .select({ id: inventoryBatches.id, cost: inventoryBatches.landedUnitCost })
        .from(inventoryBatches)
        .where(and(eq(inventoryBatches.tenantId, params.tenantId), inArray(inventoryBatches.id, activeBatchIds)))
    : [];
  const costMap = new Map(batchCostRows.map((b) => [b.id, b.cost]));

  let cogsCents = BI_ZERO;
  const coveredByProd = new Map<string, bigint>();

  for (const r of activeRes) {
    const q = toScale4(r.qty);
    cogsCents += roundDivHalfUp(toCents(costMap.get(r.batchId) ?? "0.00") * q, BI_SCALE4);
    coveredByProd.set(r.productId, (coveredByProd.get(r.productId) ?? BI_ZERO) + q);

    await adjustStockBucketInTx(tx, {
      tenantId: params.tenantId,
      warehouseId: r.warehouseId,
      productId: r.productId,
      batchId: r.batchId,
      bucket: "SOFT_LOCKED_RESERVED",
      deltaScale4: -q,
    });

    if (params.targetMode === "IN_TRANSIT_GIT") {
      const gitBalId = await adjustStockBucketInTx(tx, {
        tenantId: params.tenantId,
        warehouseId: r.warehouseId,
        productId: r.productId,
        batchId: r.batchId,
        bucket: "IN_TRANSIT_GIT",
        deltaScale4: q,
      });
      await tx
        .update(stockReservations)
        .set({ status: "CONSUMED_BY_INVOICE", stockBalanceId: gitBalId })
        .where(eq(stockReservations.id, r.id));
    } else {
      await tx
        .update(stockReservations)
        .set({ status: "CONSUMED_BY_INVOICE" })
        .where(eq(stockReservations.id, r.id));
    }
  }

  for (const line of ordLines) {
    const orderedScale4 = toScale4(line.orderedBaseQty);
    const covered = coveredByProd.get(line.productId) ?? BI_ZERO;
    if (orderedScale4 <= covered) continue;

    const neededScale4 = orderedScale4 - covered;
    const candidates = await loadWarehouseFefoCandidatesInTx(
      tx,
      params.tenantId,
      params.warehouseId,
      line.productId
    );
    const alloc = allocateFefoBatches(candidates, fromScale4(neededScale4), params.strictFefoEnabled);
    if (toScale4(alloc.shortfallBaseQty) > BI_ZERO) {
      throw new SalesDomainError(
        "INSUFFICIENT_STOCK",
        `Insufficient saleable stock after soft-lock expiry (${alloc.allocatedBaseQty} available of ${fromScale4(neededScale4)} required).`,
        409
      );
    }

    const candMap = new Map(candidates.map((c) => [c.batchId, c]));
    for (const slice of alloc.slices) {
      const takeScale4 = toScale4(slice.allocatedBaseQty);
      const unitCost = candMap.get(slice.batchId)?.landedUnitCost ?? "0.00";
      cogsCents += roundDivHalfUp(toCents(unitCost) * takeScale4, BI_SCALE4);

      await adjustStockBucketInTx(tx, {
        tenantId: params.tenantId,
        warehouseId: params.warehouseId,
        productId: line.productId,
        batchId: slice.batchId,
        bucket: "SALEABLE",
        deltaScale4: -takeScale4,
      });

      if (params.targetMode === "IN_TRANSIT_GIT") {
        const gitBalId = await adjustStockBucketInTx(tx, {
          tenantId: params.tenantId,
          warehouseId: params.warehouseId,
          productId: line.productId,
          batchId: slice.batchId,
          bucket: "IN_TRANSIT_GIT",
          deltaScale4: takeScale4,
        });
        await tx.insert(stockReservations).values({
          tenantId: params.tenantId,
          stockBalanceId: gitBalId,
          salesOrderId: params.orderId,
          productId: line.productId,
          batchId: slice.batchId,
          channelSource: params.orderChannel,
          reservedBaseQty: slice.allocatedBaseQty,
          softLockExpiresAt: new Date(),
          status: "CONSUMED_BY_INVOICE",
        });
      }
    }
  }

  return { cogsCents };
}
