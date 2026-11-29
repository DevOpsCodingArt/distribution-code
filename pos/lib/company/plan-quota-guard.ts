import { and, eq, sql } from "drizzle-orm";
import type { DatabaseTransaction } from "@/db";
import {
  tenantBranches,
  tenantMemberships,
  tenants,
  type TenantPlanQuotas,
} from "@/db/schema/01-tenant-and-network";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";

export type PlanQuotaResource = "USERS" | "BRANCHES" | "WAREHOUSES";

const DEFAULT_QUOTAS: TenantPlanQuotas = {
  maxUsers: 25,
  maxBranches: 3,
  maxWarehouses: 5,
};

export class PlanQuotaExceededError extends Error {
  readonly code = "PLAN_QUOTA_EXCEEDED" as const;
  readonly status = 403 as const;

  constructor(message: string) {
    super(message);
  }
}

/**
 * Atomic, concurrency-safe SaaS plan quota guard run inside the active tenant transaction.
 * Acquires a per-tenant-resource advisory lock so concurrent creates cannot race past the cap.
 */
export async function assertTenantPlanQuotaInTx(
  tx: DatabaseTransaction,
  tenantId: string,
  resource: PlanQuotaResource
): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`${tenantId}|QUOTA|${resource}`}))`
  );

  const [tenantRow] = await tx
    .select({ planQuotas: tenants.planQuotas })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);

  const quotas: TenantPlanQuotas = tenantRow?.planQuotas ?? DEFAULT_QUOTAS;

  if (resource === "USERS") {
    const [row] = await tx
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.tenantId, tenantId),
          eq(tenantMemberships.isActive, true)
        )
      );
    const current = row?.cnt ?? 0;
    if (current >= quotas.maxUsers) {
      throw new PlanQuotaExceededError(
        `User seat limit reached for your current plan (${current}/${quotas.maxUsers}).`
      );
    }
    return;
  }

  if (resource === "BRANCHES") {
    const [row] = await tx
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(tenantBranches)
      .where(eq(tenantBranches.tenantId, tenantId));
    const current = row?.cnt ?? 0;
    if (current >= quotas.maxBranches) {
      throw new PlanQuotaExceededError(
        `Branch limit reached for your current plan (${current}/${quotas.maxBranches}).`
      );
    }
    return;
  }

  const [row] = await tx
    .select({ cnt: sql<number>`COUNT(*)::int` })
    .from(warehouses)
    .where(eq(warehouses.tenantId, tenantId));
  const current = row?.cnt ?? 0;
  if (current >= quotas.maxWarehouses) {
    throw new PlanQuotaExceededError(
      `Warehouse limit reached for your current plan (${current}/${quotas.maxWarehouses}).`
    );
  }
}
