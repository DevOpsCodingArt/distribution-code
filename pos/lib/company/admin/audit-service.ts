import { and, desc, eq } from "drizzle-orm";
import { withTenantContext, withTenantRead } from "@/db";
import { queryTenantSingleRtt } from "@/db/single-rtt";
import { globalUsers, tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { authRefreshTokens, immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import {
  AuthError,
  evictSessionCache,
  markSessionIdRevoked,
  type HydratedSessionPayload,
} from "@/lib/auth/session";
import { getOrLoadTenantCache } from "@/lib/cache/tenant-cache";
import { assertAuditAccess, assertCompanyStaffSession, writeAdminAudit } from "./admin-route-helpers";
import { revokeSessionSchema, validateAdminSchema } from "./admin-schemas";
import {
  type ActiveSessionRowDto,
  type AdminAuditMeta,
  AdminDomainError,
  type AuditLogRowDto,
  type AuditLogsQueryFilters,
  type AuditLogsWorkspacePayload,
} from "./admin-types";
import {
  buildAuditWhere,
  classifyAuditRisk,
  csvCell,
  parseAuditFiltersFromSearchParams,
} from "./audit-filters";
import { AUDIT_DIFF_SINGLE_RTT_SQL, AUDIT_SINGLE_RTT_SQL } from "./audit-sql";

export { classifyAuditRisk, parseAuditFiltersFromSearchParams };

export type AuditTabScope = "AUDIT" | "SESSIONS" | "ALL";

const KNOWN_AUDIT_MODULES = ["audit", "auth", "directory", "finance", "inventory", "rbac", "sales", "settings", "staff", "storage"];

interface RawAuditCtePayload {
  total: number;
  sensitive: number;
  highRisk: number;
  activeSessionsCount: number;
  actors: Array<{ id: string; fullName: string }>;
  logs: Array<{
    id: string;
    actorUserId: string | null;
    actorName: string;
    actorRole: string | null;
    moduleName: string;
    actionType: string;
    entityTable: string;
    entityId: string;
    reason: string | null;
    ipAddress: string | null;
    deviceInfo: string | null;
    createdAt: string;
  }>;
  sessions: Array<Omit<ActiveSessionRowDto, "isCurrentUser">>;
}

function resolveRangeStartIso(range?: AuditLogsQueryFilters["range"]): string {
  if (!range || range === "ALL") return "";
  const now = new Date();
  if (range === "TODAY") {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  }
  const days = range === "7D" ? 7 : 30;
  return new Date(now.getTime() - days * 86_400_000).toISOString();
}

function isUuidLike(v: string | undefined): boolean {
  return Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.trim()));
}

export async function getAuditLogDiffById(
  session: HydratedSessionPayload,
  logId: string
): Promise<{ oldValues: Record<string, unknown> | null; newValues: Record<string, unknown> | null }> {
  assertAuditAccess(session);
  if (!isUuidLike(logId)) return { oldValues: null, newValues: null };
  return queryTenantSingleRtt(session.activeTenantId, AUDIT_DIFF_SINGLE_RTT_SQL, { logId: logId.trim() });
}

export async function getAuditLogsWorkspaceData(
  session: HydratedSessionPayload,
  filters: AuditLogsQueryFilters = {},
  options: { tab?: AuditTabScope } = {}
): Promise<AuditLogsWorkspacePayload> {
  assertAuditAccess(session);
  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const pageSize = Math.min(100, Math.max(10, Math.floor(filters.pageSize ?? 50)));
  const tab = options.tab ?? "ALL";
  const qTrim = filters.q?.trim() ?? "";
  const entityTrim = filters.entityId?.trim() ?? "";
  const canExportLogs =
    session.permissions.includes("audit.export_logs") ||
    session.permissions.includes("audit.view_logs") ||
    session.permissions.includes("rbac.manage_users");
  const canRevokeAnySession = session.permissions.includes("rbac.manage_users");

  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: [
        "audit-logs",
        tab,
        page,
        pageSize,
        filters.module ?? "",
        filters.actorId ?? "",
        filters.risk ?? "",
        filters.range ?? "",
        qTrim,
        entityTrim,
        canExportLogs,
        canRevokeAnySession,
        session.userId,
      ],
      tags: ["logs"],
      ttlMs: 15_000,
    },
    async () => {
      const raw = await queryTenantSingleRtt<RawAuditCtePayload>(
        session.activeTenantId,
        AUDIT_SINGLE_RTT_SQL,
        {
          module: filters.module && filters.module !== "ALL" ? filters.module : "",
          actorId: filters.actorId && filters.actorId !== "ALL" && isUuidLike(filters.actorId) ? filters.actorId : "",
          entityId: isUuidLike(entityTrim) ? entityTrim : "",
          highRiskOnly: filters.risk === "HIGH",
          rangeStartIso: resolveRangeStartIso(filters.range),
          qPattern: qTrim ? `%${qTrim}%` : (!isUuidLike(entityTrim) && entityTrim ? `%${entityTrim}%` : ""),
          limit: pageSize,
          offset: (page - 1) * pageSize,
          incAudit: tab === "AUDIT" || tab === "ALL",
          incSessions: tab === "SESSIONS" || tab === "ALL",
        }
      );

      const logs: AuditLogRowDto[] = raw.logs.map((l) => ({
        ...l,
        riskLevel: classifyAuditRisk(l.moduleName, l.actionType),
        oldValues: null,
        newValues: null,
      }));

      return {
        permissions: { canRevokeAnySession, canExportLogs },
        kpis: {
          totalEventsCount: raw.total,
          sensitiveEventsCount: raw.sensitive,
          highRiskCount: raw.highRisk,
          activeSessionsCount: raw.activeSessionsCount,
        },
        pagination: {
          page,
          pageSize,
          totalMatchedCount: raw.total,
          totalPages: Math.max(1, Math.ceil(raw.total / pageSize)),
        },
        modules: KNOWN_AUDIT_MODULES,
        actors: raw.actors,
        logs,
        sessions: raw.sessions.map((s) => ({ ...s, isCurrentUser: s.userId === session.userId })),
      };
    }
  );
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
  if (!canExport) throw new AuthError("FORBIDDEN", 403, "Requires audit.export_logs or audit.view_logs permission.");

  const whereClause = buildAuditWhere(session.activeTenantId, filters);
  return withTenantRead(session.activeTenantId, async (tx) => {
    const [rows, members] = await Promise.all([
      tx.select().from(immutableAuditLogs).where(whereClause).orderBy(desc(immutableAuditLogs.createdAt)).limit(1000),
      tx.select({ userId: globalUsers.id, fullName: globalUsers.fullName, roleType: tenantMemberships.roleType }).from(tenantMemberships).innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id)).where(eq(tenantMemberships.tenantId, session.activeTenantId)),
    ]);
    const memberMap = new Map(members.map((m) => [m.userId, m]));
    const header = ["Timestamp", "Risk", "Actor", "Role", "Module", "Action", "Entity Table", "Entity ID", "IP", "Reason"].join(",");
    const lines = rows.map((l) => {
      const m = l.actorUserId ? memberMap.get(l.actorUserId) : undefined;
      return [csvCell(l.createdAt.toISOString()), csvCell(classifyAuditRisk(l.moduleName, l.actionType)), csvCell(m?.fullName ?? (l.actorUserId ? "System User" : "System")), csvCell(m?.roleType ?? ""), csvCell(l.moduleName), csvCell(l.actionType), csvCell(l.entityTable), csvCell(l.entityId), csvCell(l.ipAddress ?? ""), csvCell(l.reason ?? "")].join(",");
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

  const txOut = await withTenantContext(session.activeTenantId, async (tx) => {
    if (v.revokeAllForUserId) {
      if (v.revokeAllForUserId !== session.userId && !canRevokeAny) {
        throw new AdminDomainError("FORBIDDEN", "Only RBAC administrators can revoke another user's sessions.", 403);
      }
      const updated = await tx.update(authRefreshTokens).set({ isRevoked: true }).where(and(eq(authRefreshTokens.globalUserId, v.revokeAllForUserId), eq(authRefreshTokens.activeTenantId, session.activeTenantId), eq(authRefreshTokens.isRevoked, false))).returning({ id: authRefreshTokens.id });
      await writeAdminAudit(tx, { tenantId: session.activeTenantId, actorUserId: session.userId, moduleName: "audit", actionType: "REVOKE_ALL_USER_SESSIONS", entityTable: "auth_refresh_tokens", entityId: v.revokeAllForUserId, newValues: { targetUserId: v.revokeAllForUserId, revokedCount: updated.length }, meta });
      for (const row of updated) markSessionIdRevoked(row.id);
      evictSessionCache(v.revokeAllForUserId);
      return { revokedCount: updated.length, targetUserId: v.revokeAllForUserId };
    }

    const [tokenRow] = await tx.select().from(authRefreshTokens).where(and(eq(authRefreshTokens.id, v.sessionId!), eq(authRefreshTokens.activeTenantId, session.activeTenantId))).limit(1);
    if (!tokenRow) throw new AdminDomainError("NOT_FOUND", "Session not found.", 404);
    if (tokenRow.globalUserId !== session.userId && !canRevokeAny) {
      throw new AdminDomainError("FORBIDDEN", "You can only revoke your own sessions.", 403);
    }
    await tx.update(authRefreshTokens).set({ isRevoked: true }).where(eq(authRefreshTokens.id, tokenRow.id));
    await writeAdminAudit(tx, { tenantId: session.activeTenantId, actorUserId: session.userId, moduleName: "audit", actionType: "REVOKE_USER_SESSION", entityTable: "auth_refresh_tokens", entityId: tokenRow.id, oldValues: { isRevoked: tokenRow.isRevoked, deviceName: tokenRow.deviceName, ipAddress: tokenRow.ipAddress }, newValues: { isRevoked: true, targetUserId: tokenRow.globalUserId }, meta });
    markSessionIdRevoked(tokenRow.id);
    evictSessionCache(tokenRow.globalUserId);
    return { revokedCount: 1, targetUserId: tokenRow.globalUserId };
  });

  if (txOut.revokedCount > 0 && txOut.targetUserId !== session.userId) {
    const { scheduleNotificationsAfter } = await import("@/lib/notifications/dispatch");
    const { emitSecurityAlertNotification } = await import("@/lib/notifications/emit-admin-security");
    scheduleNotificationsAfter(() =>
      emitSecurityAlertNotification({
        kind: "SESSION_REVOKED",
        tenantId: session.activeTenantId,
        actorUserId: session.userId,
        actorName: session.fullName,
        targetUserId: txOut.targetUserId,
        revokedCount: txOut.revokedCount,
      })
    );
  }
  return { revokedCount: txOut.revokedCount };
}
