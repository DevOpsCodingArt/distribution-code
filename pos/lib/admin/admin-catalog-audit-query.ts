import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { pgClient } from "@/db/client";
import { authRefreshTokens, permissions } from "@/db/schema/02-rbac-and-security";
import { ROLE_DEFAULT_PERMISSIONS } from "@/lib/auth/permissions-catalog";
import { evictSessionCache, markSessionIdRevoked } from "@/lib/auth/session";
import {
  AdminDomainError,
  type AdminAuditPayload,
  type AdminPermissionsPayload,
} from "./admin-types";

export async function getAdminPermissionsCatalog(): Promise<AdminPermissionsPayload> {
  const permRows = await db
    .select({
      id: permissions.id,
      slug: permissions.slug,
      moduleName: permissions.moduleName,
      description: permissions.description,
      isSensitiveFinancialOrCost: permissions.isSensitiveFinancialOrCost,
    })
    .from(permissions)
    .orderBy(asc(permissions.moduleName), asc(permissions.slug));

  const roleTemplates = Object.entries(ROLE_DEFAULT_PERMISSIONS).map(([roleType, perms]) => ({
    roleType,
    permissions: perms,
  }));

  return { permissions: permRows, roleTemplates };
}

export async function getAdminAuditWorkspace(): Promise<AdminAuditPayload> {
  const [sessions, outbox, logs] = await Promise.all([
    pgClient<
      Array<{
        id: string;
        globalUserId: string;
        userFullName: string;
        userEmail: string | null;
        tenantSlug: string | null;
        deviceName: string | null;
        ipAddress: string | null;
        createdAt: Date;
        expiresAt: Date;
      }>
    >`
      SELECT
        rt.id,
        rt.global_user_id AS "globalUserId",
        gu.full_name AS "userFullName",
        gu.email AS "userEmail",
        t.slug AS "tenantSlug",
        rt.device_name AS "deviceName",
        rt.ip_address AS "ipAddress",
        rt.created_at AS "createdAt",
        rt.expires_at AS "expiresAt"
      FROM auth_refresh_tokens rt
      JOIN global_users gu ON gu.id = rt.global_user_id
      LEFT JOIN tenants t ON t.id = rt.active_tenant_id
      WHERE rt.is_revoked = false AND rt.expires_at > NOW()
      ORDER BY rt.created_at DESC
      LIMIT 80
    `,
    pgClient<
      Array<{
        id: string;
        tenantSlug: string;
        entityTable: string;
        syncStatus: string;
        retryCount: number;
        errorMessage: string | null;
        createdAt: Date;
      }>
    >`
      SELECT
        s.id,
        t.slug AS "tenantSlug",
        s.mutation_type AS "entityTable",
        CASE WHEN s.conflict_resolution_note IS NULL THEN 'PROCESSED' ELSE 'CONFLICT' END AS "syncStatus",
        0::int AS "retryCount",
        s.conflict_resolution_note AS "errorMessage",
        s.processed_at AS "createdAt"
      FROM sync_outbox_logs s
      JOIN tenants t ON t.id = s.tenant_id
      ORDER BY s.processed_at DESC
      LIMIT 60
    `,
    pgClient<
      Array<{
        id: string;
        tenantSlug: string;
        actorName: string | null;
        moduleName: string;
        actionType: string;
        entityTable: string;
        ipAddress: string | null;
        createdAt: Date;
      }>
    >`
      SELECT
        al.id,
        t.slug AS "tenantSlug",
        gu.full_name AS "actorName",
        al.module_name AS "moduleName",
        al.action_type AS "actionType",
        al.entity_table AS "entityTable",
        al.ip_address AS "ipAddress",
        al.created_at AS "createdAt"
      FROM immutable_audit_logs al
      JOIN tenants t ON t.id = al.tenant_id
      LEFT JOIN global_users gu ON gu.id = al.actor_user_id
      ORDER BY al.created_at DESC
      LIMIT 80
    `,
  ]);

  return {
    activeSessions: sessions.map((s) => ({
      ...s,
      createdAt: s.createdAt instanceof Date ? s.createdAt.toISOString() : String(s.createdAt),
      expiresAt: s.expiresAt instanceof Date ? s.expiresAt.toISOString() : String(s.expiresAt),
    })),
    syncOutbox: outbox.map((o) => ({
      ...o,
      createdAt: o.createdAt instanceof Date ? o.createdAt.toISOString() : String(o.createdAt),
    })),
    recentAuditLogs: logs.map((l) => ({
      ...l,
      createdAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : String(l.createdAt),
    })),
  };
}

export async function revokePlatformSession(sessionId: string): Promise<{ revoked: boolean }> {
  if (!sessionId.trim()) {
    throw new AdminDomainError("VALIDATION_ERROR", "sessionId is required.", 400);
  }
  const [updated] = await db
    .update(authRefreshTokens)
    .set({ isRevoked: true })
    .where(eq(authRefreshTokens.id, sessionId))
    .returning({
      id: authRefreshTokens.id,
      globalUserId: authRefreshTokens.globalUserId,
      activeTenantId: authRefreshTokens.activeTenantId,
    });

  if (!updated) {
    throw new AdminDomainError("NOT_FOUND", "Session token not found.", 404);
  }

  markSessionIdRevoked(updated.id);
  evictSessionCache(updated.globalUserId);
  return { revoked: true };
}
