import { and, eq } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { tenantBranches } from "@/db/schema/01-tenant-and-network";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { quickWarehouseSchema, validateSchema } from "./inventory-schemas";
import { type AuditMetaInput, InventoryDomainError } from "./inventory-types";
import { assertInventoryManage, makeSecureCode, writeInventoryAudit } from "./route-helpers";
import { assertTenantPlanQuotaInTx } from "../plan-quota-guard";

export async function createQuickWarehouse(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AuditMetaInput
): Promise<{ id: string; warehouseCode: string; warehouseName: string; warehouseType: string }> {
  assertInventoryManage(session);
  const parsed = validateSchema(quickWarehouseSchema, body);
  if (!parsed.ok) throw new InventoryDomainError("VALIDATION_ERROR", parsed.firstError, 400);

  return withTenantContext(session.activeTenantId, async (tx) => {
    await assertTenantPlanQuotaInTx(tx, session.activeTenantId, "WAREHOUSES");

    let branchId = parsed.data.branchId ?? session.activeBranchId ?? "";
    if (parsed.data.branchId) {
      const [br] = await tx
        .select({ id: tenantBranches.id })
        .from(tenantBranches)
        .where(and(eq(tenantBranches.tenantId, session.activeTenantId), eq(tenantBranches.id, parsed.data.branchId)))
        .limit(1);
      if (!br) throw new InventoryDomainError("NOT_FOUND", "Selected branch does not belong to this workspace.", 404);
    } else if (!branchId) {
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
        warehouseType: parsed.data.warehouseType,
        vehiclePlateNumber: parsed.data.vehiclePlateNumber,
        assignedVehicleUserId: parsed.data.assignedVehicleUserId,
        isActive: true,
      })
      .returning({
        id: warehouses.id,
        warehouseCode: warehouses.warehouseCode,
        warehouseName: warehouses.warehouseName,
        warehouseType: warehouses.warehouseType,
      });

    await writeInventoryAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      actionType: "CREATE_WAREHOUSE",
      entityTable: "warehouses",
      entityId: created.id,
      newValues: {
        warehouseCode,
        warehouseName: parsed.data.warehouseName,
        warehouseType: parsed.data.warehouseType,
        vehiclePlateNumber: parsed.data.vehiclePlateNumber,
      },
      meta,
    });
    return created;
  });
}
