import { randomBytes } from "node:crypto";
import type { DatabaseTransaction } from "@/db";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import {
  assertObjectKeyAccess,
  extractRawKeyFromInput,
  parseAndValidateObjectKey,
} from "@/lib/storage/media-presets";
import { deleteMediaObjectIfOwned } from "@/lib/storage/media-service";
import { type AuditMetaInput, InventoryDomainError } from "./types";

export function makeInventoryCode(prefix: "SKU" | "WH" | "SUP" | "PO" | "GRN" | "CLM" | "CC"): string {
  return `${prefix}-${randomBytes(6).toString("hex").toUpperCase()}`;
}

export function mapInventoryPgError(err: unknown, duplicateMessage: string): never {
  const errObj = err && typeof err === "object" ? (err as { code?: string; cause?: { code?: string } }) : null;
  if (errObj?.code === "23505" || errObj?.cause?.code === "23505") {
    throw new InventoryDomainError("DUPLICATE_RECORD", duplicateMessage, 409);
  }
  throw err;
}

export function sanitizeInventoryMediaKey(
  session: HydratedSessionPayload,
  rawInput: unknown,
  expectedSegment: "products" | "grn"
): string | null {
  if (rawInput === undefined || rawInput === null || rawInput === "") return null;
  if (typeof rawInput !== "string") {
    throw new InventoryDomainError("VALIDATION_ERROR", "Invalid media key format.", 400);
  }
  const key = extractRawKeyFromInput(rawInput);
  if (!key) return null;
  const parsed = parseAndValidateObjectKey(key);
  if (parsed.categorySegment !== expectedSegment) {
    throw new InventoryDomainError("VALIDATION_ERROR", `Media key must belong to ${expectedSegment}.`, 400);
  }
  assertObjectKeyAccess(session, parsed, "CONFIRM");
  return parsed.rawKey;
}

export function sanitizeInventoryMediaArray(
  session: HydratedSessionPayload,
  rawInput: unknown,
  expectedSegment: "grn"
): string[] {
  if (!Array.isArray(rawInput)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawInput) {
    const clean = sanitizeInventoryMediaKey(session, item, expectedSegment);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export async function cleanupReplacedInventoryKeys(
  session: HydratedSessionPayload,
  oldKeys: Array<string | null | undefined>,
  newKeys: Array<string | null | undefined>
): Promise<void> {
  const activeSet = new Set(newKeys.filter((k): k is string => Boolean(k)));
  await Promise.all(
    oldKeys
      .filter((oldKey): oldKey is string => Boolean(oldKey) && !activeSet.has(oldKey!))
      .map((oldKey) => deleteMediaObjectIfOwned(session, oldKey))
  );
}

export async function writeInventoryAuditLog(
  tx: DatabaseTransaction,
  params: {
    tenantId: string;
    actorUserId: string;
    actionType: string;
    entityTable: string;
    entityId: string;
    oldValues?: Record<string, unknown> | null;
    newValues: Record<string, unknown>;
    meta: AuditMetaInput;
  }
): Promise<void> {
  await tx.insert(immutableAuditLogs).values({
    tenantId: params.tenantId,
    actorUserId: params.actorUserId,
    moduleName: "inventory",
    actionType: params.actionType,
    entityTable: params.entityTable,
    entityId: params.entityId,
    oldValues: params.oldValues ?? null,
    newValues: params.newValues,
    ipAddress: params.meta.ipAddress,
    deviceInfo: params.meta.deviceInfo,
  });
}
