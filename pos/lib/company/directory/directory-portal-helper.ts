import { randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { DatabaseTransaction } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { authRefreshTokens, immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import { hashSecretAsync } from "@/lib/auth/password";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { evictSessionCache, markSessionIdRevoked } from "@/lib/auth/session-cache";
import {
  assertObjectKeyAccess,
  extractRawKeyFromInput,
  parseAndValidateObjectKey,
} from "@/lib/storage/media-presets";
import { deleteMediaObjectIfOwned } from "@/lib/storage/media-service";
import { DirectoryDomainError, type AuditMetaInput } from "./types";

export function makeDirectoryCode(prefix: "TRD" | "CON" | "BT"): string {
  return `${prefix}-${randomBytes(6).toString("hex").toUpperCase()}`;
}

export function mapDirectoryPgError(err: unknown, fallbackMessage: string): never {
  const errObj = err && typeof err === "object" ? (err as { code?: string; cause?: { code?: string } }) : null;
  if (errObj?.code === "23505" || errObj?.cause?.code === "23505") {
    throw new DirectoryDomainError("DUPLICATE_RECORD", fallbackMessage, 409);
  }
  throw err;
}

export function sanitizeCustomerMediaKey(
  session: HydratedSessionPayload,
  rawInput: unknown,
  expectedSegment: "customers" | "customer-docs" | "avatars",
  existingKey?: string | null
): string | null {
  if (rawInput === undefined || rawInput === null || rawInput === "") return null;
  if (typeof rawInput !== "string") {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Invalid media key format.", 400);
  }
  const key = extractRawKeyFromInput(rawInput);
  if (!key) return null;
  const parsed = parseAndValidateObjectKey(key);
  if (parsed.categorySegment !== expectedSegment) {
    throw new DirectoryDomainError("VALIDATION_ERROR", `Media key must belong to ${expectedSegment}.`, 400);
  }
  const unchangedAvatar =
    expectedSegment === "avatars" && Boolean(existingKey) && parsed.rawKey === existingKey?.toLowerCase();
  assertObjectKeyAccess(session, parsed, unchangedAvatar ? "READ" : "CONFIRM");
  return parsed.rawKey;
}

export async function cleanupReplacedKeys(
  session: HydratedSessionPayload,
  oldKeys: Array<string | null | undefined>,
  newKeys: Array<string | null | undefined>
): Promise<void> {
  const activeSet = new Set(newKeys.filter((k): k is string => Boolean(k)));
  await Promise.all(
    oldKeys
      .filter((oldKey): oldKey is string => Boolean(oldKey) && !activeSet.has(oldKey!))
      .map(async (oldKey) => {
        try {
          await deleteMediaObjectIfOwned(session, oldKey);
        } catch (err) {
          if (!oldKey.startsWith("public/global/avatars/")) throw err;
        }
      })
  );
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
    email?: string | null;
    avatarUrl?: string | null;
    rawPassword?: string;
    roleType: "B2B_RETAILER_BUYER" | "B2C_END_USER_BUYER";
  }
): Promise<{ userId: string; membershipId: string; previousAvatarUrl: string | null }> {
  const password = (params.rawPassword ?? "").trim();
  const normalizedEmail = params.email?.trim().toLowerCase() || null;

  let [userRow] = await tx
    .select()
    .from(globalUsers)
    .where(eq(globalUsers.phone, params.phone))
    .limit(1);

  let previousAvatarUrl: string | null = null;

  if (!userRow) {
    if (password.length < 6) {
      throw new DirectoryDomainError("VALIDATION_ERROR", "Initial portal password must be at least 6 characters.", 400);
    }
    const passwordHash = await hashSecretAsync(password);
    [userRow] = await tx
      .insert(globalUsers)
      .values({
        phone: params.phone,
        email: normalizedEmail,
        avatarUrl: params.avatarUrl ?? null,
        fullName: params.fullName,
        passwordHash,
        isActive: true,
      })
      .returning();
  } else {
    if (password && password.length < 6) {
      throw new DirectoryDomainError("VALIDATION_ERROR", "New portal password must be at least 6 characters.", 400);
    }
    await tx.execute(sql`SELECT set_config('app.current_user_id', ${userRow.id}, true)`);
    const allMems = await tx
      .select({
        tenantId: tenantMemberships.tenantId,
        roleType: tenantMemberships.roleType,
        linkedCustomerId: tenantMemberships.linkedCustomerId,
      })
      .from(tenantMemberships)
      .where(eq(tenantMemberships.globalUserId, userRow.id));

    const ownedExternallyOrStaff =
      userRow.isPlatformSuperAdmin ||
      allMems.some(
        (m) =>
          m.tenantId !== params.tenantId ||
          (m.roleType !== "B2B_RETAILER_BUYER" && m.roleType !== "B2C_END_USER_BUYER") ||
          (m.linkedCustomerId && m.linkedCustomerId !== params.customerId)
      );

    if (ownedExternallyOrStaff) {
      if (password.length >= 6) {
        throw new DirectoryDomainError(
          "ACCOUNT_OWNED_BY_EXISTING_USER",
          "This phone belongs to an existing staff or multi-store user; cannot overwrite their global password.",
          409
        );
      }
    } else {
      previousAvatarUrl = userRow.avatarUrl;
      const patch: Partial<typeof globalUsers.$inferInsert> = { fullName: params.fullName, isActive: true };
      if (normalizedEmail !== undefined && params.email !== undefined) patch.email = normalizedEmail;
      if (params.avatarUrl !== undefined) patch.avatarUrl = params.avatarUrl;
      if (password.length >= 6) {
        patch.passwordHash = await hashSecretAsync(password);
      }

      await tx.update(globalUsers).set(patch).where(eq(globalUsers.id, userRow.id));
      if (password.length >= 6) {
        const revoked = await tx
          .update(authRefreshTokens)
          .set({ isRevoked: true })
          .where(and(eq(authRefreshTokens.globalUserId, userRow.id), eq(authRefreshTokens.activeTenantId, params.tenantId)))
          .returning({ id: authRefreshTokens.id });
        for (const r of revoked) markSessionIdRevoked(r.id);
      }
      evictSessionCache(userRow.id);
    }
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
    .where(and(eq(tenantMemberships.tenantId, params.tenantId), eq(tenantMemberships.globalUserId, userRow.id)))
    .limit(1);

  if (existingMembership) {
    if (
      existingMembership.roleType !== "B2B_RETAILER_BUYER" &&
      existingMembership.roleType !== "B2C_END_USER_BUYER"
    ) {
      throw new DirectoryDomainError(
        "ACCOUNT_OWNED_BY_EXISTING_USER",
        "This phone belongs to a company staff member and cannot be converted into a customer portal account.",
        409
      );
    }
    const [updated] = await tx
      .update(tenantMemberships)
      .set({ linkedCustomerId: params.customerId, roleType: params.roleType, isActive: true })
      .where(eq(tenantMemberships.id, existingMembership.id))
      .returning({ id: tenantMemberships.id });
    evictSessionCache(userRow.id);
    return { userId: userRow.id, membershipId: updated.id, previousAvatarUrl };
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

  evictSessionCache(userRow.id);
  return { userId: userRow.id, membershipId: created.id, previousAvatarUrl };
}
