import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { DatabaseTransaction } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { hashSecret } from "@/lib/auth/password";
import { DirectoryDomainError, type AuditMetaInput } from "./types";

export function makeDirectoryCode(prefix: "TRD" | "CON" | "BT"): string {
  return `${prefix}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export function mapDirectoryPgError(err: unknown, fallbackMessage: string): never {
  const errObj = err && typeof err === "object" ? (err as { code?: string; cause?: { code?: string } }) : null;
  if (errObj?.code === "23505" || errObj?.cause?.code === "23505") {
    throw new DirectoryDomainError("DUPLICATE_RECORD", fallbackMessage, 409);
  }
  throw err;
}

export async function writeDirectoryAuditLog(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    actorUserId: string;
    actionType: string;
    entityTable: "customers" | "route_beats" | "tenant_memberships";
    entityId: string;
    oldValues?: Record<string, unknown> | null;
    newValues: Record<string, unknown>;
    meta: AuditMetaInput;
  }
): Promise<void> {
  await tx.insert(immutableAuditLogs).values({
    tenantId: params.tenantId,
    actorUserId: params.actorUserId,
    moduleName: "directory",
    actionType: params.actionType,
    entityTable: params.entityTable,
    entityId: params.entityId,
    oldValues: params.oldValues ?? null,
    newValues: params.newValues,
    ipAddress: params.meta.ipAddress,
    deviceInfo: params.meta.deviceInfo,
  });
}

export async function provisionCustomerPortalLoginInTx(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    branchId: string | null;
    customerId: string;
    fullName: string;
    phone: string;
    rawPassword: string;
    roleType: "B2B_RETAILER_BUYER" | "B2C_END_USER_BUYER";
  }
): Promise<{ userId: string; membershipId: string }> {
  const password = params.rawPassword.trim();
  if (password.length < 6) {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Portal password must be at least 6 characters.", 400);
  }

  let [userRow] = await tx
    .select()
    .from(globalUsers)
    .where(eq(globalUsers.phone, params.phone))
    .limit(1);

  if (!userRow) {
    [userRow] = await tx
      .insert(globalUsers)
      .values({
        phone: params.phone,
        fullName: params.fullName,
        passwordHash: hashSecret(password),
        isActive: true,
      })
      .returning();
  }

  let targetBranchId = params.branchId;
  if (!targetBranchId) {
    const [headBranch] = await tx
      .select({ id: tenantBranches.id })
      .from(tenantBranches)
      .where(and(eq(tenantBranches.tenantId, params.tenantId), eq(tenantBranches.isActive, true)))
      .limit(1);
    targetBranchId = headBranch?.id ?? null;
  }

  const [existingMembership] = await tx
    .select()
    .from(tenantMemberships)
    .where(
      and(
        eq(tenantMemberships.tenantId, params.tenantId),
        eq(tenantMemberships.globalUserId, userRow.id)
      )
    )
    .limit(1);

  if (existingMembership) {
    const [updated] = await tx
      .update(tenantMemberships)
      .set({
        linkedCustomerId: params.customerId,
        roleType: params.roleType,
        isActive: true,
      })
      .where(eq(tenantMemberships.id, existingMembership.id))
      .returning({ id: tenantMemberships.id });
    return { userId: userRow.id, membershipId: updated.id };
  }

  const [created] = await tx
    .insert(tenantMemberships)
    .values({
      tenantId: params.tenantId,
      globalUserId: userRow.id,
      branchId: targetBranchId,
      roleType: params.roleType,
      linkedCustomerId: params.customerId,
      isActive: true,
    })
    .returning({ id: tenantMemberships.id });

  return { userId: userRow.id, membershipId: created.id };
}
