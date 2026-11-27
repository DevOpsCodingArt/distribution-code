import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { withTenantContext, withTenantRead } from "@/db";
import { globalUsers, tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { authRefreshTokens, immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import {
  AuthError,
  evictSessionCache,
  markSessionIdRevoked,
  type HydratedSessionPayload,
} from "@/lib/auth/session";
import { assertAuditAccess, assertCompanyStaffSession, writeAdminAudit } from "./admin-route-helpers";
import { revokeSessionSchema, validateAdminSchema } from "./admin-schemas";
import {
  type ActiveSessionRowDto,
  type AdminAuditMeta,
  AdminDomainError,
  type AuditLogsQueryFilters,
  type AuditLogsWorkspacePayload,
} from "./admin-types";
import {
  buildAuditWhere,
  classifyAuditRisk,
  csvCell,
  highRiskSqlCondition,
  parseAuditFiltersFromSearchParams,
} from "./audit-filters";

export { classifyAuditRisk, parseAuditFiltersFromSearchParams };

function asRecordOrNull(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export async function getAuditLogsWorkspaceData(
  session: HydratedSessionPayload,
  filters: AuditLogsQueryFilters = {}
): Promise<AuditLogsWorkspacePayload> {
  assertAuditAccess(session);

  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const pageSize = Math.min(100, Math.max(10, Math.floor(filters.pageSize ?? 50)));
  const whereClause = buildAuditWhere(session.activeTenantId, filters);

  return withTenantRead(session.activeTenantId, async (tx) => {
    const now = new Date();
    const [logRows, aggRows, moduleRows, memberRows, tokenRows] = await Promise.all([
      tx
        .select()
        .from(immutableAuditLogs)
        .where(whereClause)
        .orderBy(desc(immutableAuditLogs.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      tx
        .select({
          total: sql<number>`count(*)::int`,
          sensitive: sql<number>`count(*) filter (where lower(${immutableAuditLogs.moduleName}) in ('rbac','staff','settings','audit','finance'))::int`,
          highRisk: sql<number>`count(*) filter (where ${highRiskSqlCondition()})::int`,
        })
        .from(immutableAuditLogs)
        .where(whereClause),
      tx
        .selectDistinct({ moduleName: immutableAuditLogs.moduleName })
        .from(immutableAuditLogs)
        .where(eq(immutableAuditLogs.tenantId, session.activeTenantId)),
      tx
        .select({
          userId: globalUsers.id,
          fullName: globalUsers.fullName,
          phone: globalUsers.phone,
          roleType: tenantMemberships.roleType,
        })
        .from(tenantMemberships)
        .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
        .where(eq(tenantMemberships.tenantId, session.activeTenantId)),
      tx
        .select({
          id: authRefreshTokens.id,
          userId: authRefreshTokens.globalUserId,
          deviceName: authRefreshTokens.deviceName,
          ipAddress: authRefreshTokens.ipAddress,
          isRevoked: authRefreshTokens.isRevoked,
          expiresAt: authRefreshTokens.expiresAt,
          createdAt: authRefreshTokens.createdAt,
          userName: globalUsers.fullName,
          userPhone: globalUsers.phone,
        })
        .from(authRefreshTokens)
        .innerJoin(globalUsers, eq(authRefreshTokens.globalUserId, globalUsers.id))
        .where(
          and(
            eq(authRefreshTokens.activeTenantId, session.activeTenantId),
            gt(authRefreshTokens.expiresAt, now)
          )
        )
        .orderBy(desc(authRefreshTokens.createdAt))
        .limit(100),
    ]);

    const memberByUserId = new Map(memberRows.map((m) => [m.userId, m]));
    const missingActorIds = [
      ...new Set(
        logRows
          .map((l) => l.actorUserId)
          .filter((id): id is string => typeof id === "string" && !memberByUserId.has(id))
      ),
    ];
    const extraActors = missingActorIds.length
      ? await tx.select({ id: globalUsers.id, fullName: globalUsers.fullName }).from(globalUsers).where(inArray(globalUsers.id, missingActorIds))
      : [];
    const extraActorMap = new Map(extraActors.map((a) => [a.id, a.fullName]));

    const logs = logRows.map((l) => {
      const m = l.actorUserId ? memberByUserId.get(l.actorUserId) : undefined;
      return {
        id: l.id,
        actorUserId: l.actorUserId,
        actorName: m?.fullName ?? (l.actorUserId ? (extraActorMap.get(l.actorUserId) ?? "System User") : "System"),
        actorRole: m?.roleType ?? null,
        moduleName: l.moduleName,
        actionType: l.actionType,
        riskLevel: classifyAuditRisk(l.moduleName, l.actionType),
        entityTable: l.entityTable,
        entityId: l.entityId,
        oldValues: asRecordOrNull(l.oldValues),
        newValues: asRecordOrNull(l.newValues),
        reason: l.reason,
        ipAddress: l.ipAddress,
        deviceInfo: l.deviceInfo,
        createdAt: l.createdAt.toISOString(),
      };
    });

    const sessions: ActiveSessionRowDto[] = tokenRows.map((t) => ({
      id: t.id,
      userId: t.userId,
      userName: t.userName,
      userPhone: t.userPhone,
      roleType: memberByUserId.get(t.userId)?.roleType ?? null,
      deviceName: t.deviceName,
      ipAddress: t.ipAddress,
      isRevoked: t.isRevoked,
      expiresAt: t.expiresAt.toISOString(),
      createdAt: t.createdAt.toISOString(),
      isCurrentUser: t.userId === session.userId,
    }));

    const agg = aggRows[0] ?? { total: 0, sensitive: 0, highRisk: 0 };
    const totalMatchedCount = agg.total;
    const totalPages = Math.max(1, Math.ceil(totalMatchedCount / pageSize));
    const modules = moduleRows.map((m) => m.moduleName).sort();
    const actors = [...new Map(memberRows.map((m) => [m.userId, { id: m.userId, fullName: m.fullName }])).values()].sort((a, b) =>
      a.fullName.localeCompare(b.fullName)
    );

    const canExportLogs =
      session.permissions.includes("audit.export_logs") ||
      session.permissions.includes("audit.view_logs") ||
      session.permissions.includes("rbac.manage_users");

    return {
      permissions: {
        canRevokeAnySession: session.permissions.includes("rbac.manage_users"),
        canExportLogs,
      },
      kpis: {
        totalEventsCount: totalMatchedCount,
        sensitiveEventsCount: agg.sensitive,
        highRiskCount: agg.highRisk,
        activeSessionsCount: sessions.filter((s) => !s.isRevoked).length,
      },
      pagination: { page, pageSize, totalMatchedCount, totalPages },
      modules,
      actors,
      logs,
      sessions,
    };
  });
}

export async function exportAuditLogsCsv(
  session: HydratedSessionPayload,
  filters: AuditLogsQueryFilters = {}
): Promise<string> {
  assertCompanyStaffSession(session);
  const canExport =
    session.permissions.includes("audit.export_logs") ||
    session.permissions.includes("audit.view_logs") ||
    session.permissions.includes("rbac.manage_users");
  if (!canExport) {
    throw new AuthError("FORBIDDEN", 403, "Requires audit.export_logs or audit.view_logs permission.");
  }

  const whereClause = buildAuditWhere(session.activeTenantId, filters);
  return withTenantRead(session.activeTenantId, async (tx) => {
    const [rows, members] = await Promise.all([
      tx.select().from(immutableAuditLogs).where(whereClause).orderBy(desc(immutableAuditLogs.createdAt)).limit(1000),
      tx
        .select({ userId: globalUsers.id, fullName: globalUsers.fullName, roleType: tenantMemberships.roleType })
        .from(tenantMemberships)
        .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
        .where(eq(tenantMemberships.tenantId, session.activeTenantId)),
    ]);

    const memberMap = new Map(members.map((m) => [m.userId, m]));
    const header = ["Timestamp", "Risk", "Actor", "Role", "Module", "Action", "Entity Table", "Entity ID", "IP", "Reason"].join(",");
    const lines = rows.map((l) => {
      const m = l.actorUserId ? memberMap.get(l.actorUserId) : undefined;
      return [
        csvCell(l.createdAt.toISOString()),
        csvCell(classifyAuditRisk(l.moduleName, l.actionType)),
        csvCell(m?.fullName ?? (l.actorUserId ? "System User" : "System")),
        csvCell(m?.roleType ?? ""),
        csvCell(l.moduleName),
        csvCell(l.actionType),
        csvCell(l.entityTable),
        csvCell(l.entityId),
        csvCell(l.ipAddress ?? ""),
        csvCell(l.reason ?? ""),
      ].join(",");
    });
    return [header, ...lines].join("\r\n");
  });
}

export async function revokeRefreshSession(
  session: HydratedSessionPayload,
  body: Record<string, unknown>,
  meta: AdminAuditMeta
): Promise<{ revokedCount: number }> {
  assertCompanyStaffSession(session);
  const parsed = validateAdminSchema(revokeSessionSchema, body);
  if (!parsed.ok) throw new AdminDomainError("VALIDATION_ERROR", parsed.firstError, 400);
  const v = parsed.data;
  const canRevokeAny = session.permissions.includes("rbac.manage_users");

  return withTenantContext(session.activeTenantId, async (tx) => {
    if (v.revokeAllForUserId) {
      if (v.revokeAllForUserId !== session.userId && !canRevokeAny) {
        throw new AdminDomainError("FORBIDDEN", "Only RBAC administrators can revoke another user's sessions.", 403);
      }
      const updated = await tx
        .update(authRefreshTokens)
        .set({ isRevoked: true })
        .where(
          and(
            eq(authRefreshTokens.globalUserId, v.revokeAllForUserId),
            eq(authRefreshTokens.activeTenantId, session.activeTenantId),
            eq(authRefreshTokens.isRevoked, false)
          )
        )
        .returning({ id: authRefreshTokens.id });

      await writeAdminAudit(tx, {
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        moduleName: "audit",
        actionType: "REVOKE_ALL_USER_SESSIONS",
        entityTable: "auth_refresh_tokens",
        entityId: v.revokeAllForUserId,
        newValues: { targetUserId: v.revokeAllForUserId, revokedCount: updated.length },
        meta,
      });

      for (const row of updated) {
        markSessionIdRevoked(row.id);
      }
      evictSessionCache(v.revokeAllForUserId);
      return { revokedCount: updated.length };
    }

    const [tokenRow] = await tx
      .select()
      .from(authRefreshTokens)
      .where(and(eq(authRefreshTokens.id, v.sessionId!), eq(authRefreshTokens.activeTenantId, session.activeTenantId)))
      .limit(1);
    if (!tokenRow) throw new AdminDomainError("NOT_FOUND", "Session not found.", 404);
    if (tokenRow.globalUserId !== session.userId && !canRevokeAny) {
      throw new AdminDomainError("FORBIDDEN", "You can only revoke your own sessions.", 403);
    }

    await tx.update(authRefreshTokens).set({ isRevoked: true }).where(eq(authRefreshTokens.id, tokenRow.id));
    await writeAdminAudit(tx, {
      tenantId: session.activeTenantId,
      actorUserId: session.userId,
      moduleName: "audit",
      actionType: "REVOKE_USER_SESSION",
      entityTable: "auth_refresh_tokens",
      entityId: tokenRow.id,
      oldValues: { isRevoked: tokenRow.isRevoked, deviceName: tokenRow.deviceName, ipAddress: tokenRow.ipAddress },
      newValues: { isRevoked: true, targetUserId: tokenRow.globalUserId },
      meta,
    });

    markSessionIdRevoked(tokenRow.id);
    evictSessionCache(tokenRow.globalUserId);
    return { revokedCount: 1 };
  });
}
