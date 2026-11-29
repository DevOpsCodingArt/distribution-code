import { and, desc, eq, gt } from "drizzle-orm";
import type { DatabaseTransaction } from "@/db";
import { makerCheckerApprovals } from "@/db/schema/02-rbac-and-security";
import { stockBalances } from "@/db/schema/04-warehouse-fefo-depot";
import { fromCents, multiplyScale4ByPriceCents, toScale4 } from "@/lib/core-engine/money";
import { InventoryDomainError } from "./inventory-types";

export async function requestBatchWriteOffInTx(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    actorUserId: string;
    batchId: string;
    batchLotNumber: string;
    landedUnitCost: string;
    writeOffQty: string | null | undefined;
    reason: string | null | undefined;
  }
): Promise<string> {
  if (!params.writeOffQty) {
    throw new InventoryDomainError("VALIDATION_ERROR", "Specify writeOffQty > 0 for write-off approval request.", 400);
  }
  const reqScale4 = toScale4(params.writeOffQty);
  const [bal] = await tx
    .select({ id: stockBalances.id, qty: stockBalances.quantityInBaseUom, bucket: stockBalances.stockBucket })
    .from(stockBalances)
    .where(and(eq(stockBalances.tenantId, params.tenantId), eq(stockBalances.batchId, params.batchId), gt(stockBalances.quantityInBaseUom, "0")))
    .orderBy(desc(stockBalances.quantityInBaseUom))
    .limit(1);
  if (!bal || toScale4(bal.qty) < reqScale4) {
    throw new InventoryDomainError("INSUFFICIENT_STOCK", `Requested write-off qty (${params.writeOffQty}) exceeds available batch stock.`, 409);
  }
  const valueCents = multiplyScale4ByPriceCents(reqScale4, toScale4(params.landedUnitCost));
  const [created] = await tx
    .insert(makerCheckerApprovals)
    .values({
      tenantId: params.tenantId,
      actionType: "STOCK_VARIANCE_WRITE_OFF",
      referenceEntityTable: "stock_balances",
      referenceEntityId: bal.id,
      requestedByUserId: params.actorUserId,
      requestedAmountOrRate: fromCents(valueCents),
      thresholdFloorOrLimit: params.writeOffQty,
      requestReason: params.reason ?? `Stock write-off ${params.writeOffQty} units on Lot ${params.batchLotNumber} (${bal.bucket})`,
      approvalMethod: "REMOTE_QUEUE",
    })
    .returning({ id: makerCheckerApprovals.id });
  return created.id;
}
