import { withTenantContext } from "@/db";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";

export interface StandaloneAuditInput {
  tenantId: string;
  actorUserId: string | null;
  moduleName: "auth" | "rbac" | "notifications" | "sales" | "audit";
  actionType: string;
  entityTable: string;
  entityId: string;
  oldValues?: Record<string, unknown>;
  newValues: Record<string, unknown>;
  reason?: string | null;
  ipAddress?: string | null;
  deviceInfo?: string | null;
}

export async function writeStandaloneAuditSafe(input: StandaloneAuditInput): Promise<void> {
  try {
    await withTenantContext(input.tenantId, async (tx) => {
      await tx.insert(immutableAuditLogs).values({
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        moduleName: input.moduleName,
        actionType: input.actionType,
        entityTable: input.entityTable,
        entityId: input.entityId,
        oldValues: input.oldValues ?? {},
        newValues: input.newValues,
        reason: input.reason ?? null,
        ipAddress: input.ipAddress ?? null,
        deviceInfo: input.deviceInfo ? input.deviceInfo.slice(0, 250) : null,
      });
    });
  } catch (err) {
    console.error(`[audit:${input.moduleName}] Failed to write ${input.actionType}:`, err);
  }
}
