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

const AUDIT_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
p AS (
  SELECT
    NULLIF($2->>'module', '') AS mod_f,
    NULLIF($2->>'actorId', '')::uuid AS actor_f,
    NULLIF($2->>'entityId', '')::uuid AS entity_f,
    ($2->>'highRiskOnly')::boolean AS hr_only,
    NULLIF($2->>'rangeStartIso', '')::timestamptz AS start_ts,
    NULLIF($2->>'qPattern', '') AS q_pat,
    ($2->>'limit')::int AS lim,
    ($2->>'offset')::int AS off_n,
    ($2->>'incAudit')::boolean AS inc_audit,
    ($2->>'incSessions')::boolean AS inc_sess
),
members_cte AS (
  SELECT DISTINCT ON (gu.id)
    gu.id,
    gu.full_name AS "fullName",
    tm.role_type AS "roleType"
  FROM _rls CROSS JOIN tenant_memberships tm
  INNER JOIN global_users gu ON gu.id = tm.global_user_id
  WHERE _rls.ok IS NOT NULL AND tm.tenant_id = $1::uuid
  ORDER BY gu.id, gu.full_name ASC
),
filtered_logs AS (
  SELECT al.*
  FROM _rls CROSS JOIN p CROSS JOIN immutable_audit_logs al
  WHERE _rls.ok IS NOT NULL
    AND al.tenant_id = $1::uuid
    AND (p.mod_f IS NULL OR al.module_name = p.mod_f)
    AND (p.actor_f IS NULL OR al.actor_user_id = p.actor_f)
    AND (p.entity_f IS NULL OR al.entity_id = p.entity_f)
    AND (p.start_ts IS NULL OR al.created_at >= p.start_ts)
    AND (
      NOT p.hr_only
      OR lower(al.module_name) = 'rbac'
      OR al.action_type ~* '^(AUTH_LOGIN_FAILED|REVOKE_|DELETE_|PREEMPT_|APPROVE_|REJECT_|LIFT_|POST_MANUAL_JOURNAL|TOGGLE_STATUS|OVERRIDE_)|PIN_OVERRIDE|REJECT|DELETE'
    )
    AND (
      p.q_pat IS NULL
      OR al.action_type ILIKE p.q_pat
      OR al.entity_table ILIKE p.q_pat
      OR al.module_name ILIKE p.q_pat
      OR al.entity_id::text ILIKE p.q_pat
      OR COALESCE(al.ip_address, '') ILIKE p.q_pat
      OR COALESCE(al.reason, '') ILIKE p.q_pat
    )
),
paged_logs AS (
  SELECT
    fl.id,
    fl.actor_user_id AS "actorUserId",
    CASE
      WHEN fl.actor_user_id IS NULL THEN 'System'
      ELSE COALESCE(m."fullName", gu.full_name, 'System User')
    END AS "actorName",
    m."roleType" AS "actorRole",
    fl.module_name AS "moduleName",
    fl.action_type AS "actionType",
    fl.entity_table AS "entityTable",
    fl.entity_id::text AS "entityId",
    fl.reason,
    fl.ip_address AS "ipAddress",
    fl.device_info AS "deviceInfo",
    to_jsonb(fl.created_at)#>>'{}' AS "createdAt"
  FROM (
    SELECT f.* FROM filtered_logs f CROSS JOIN p
    WHERE p.inc_audit
    ORDER BY f.created_at DESC, f.id DESC
    LIMIT (SELECT lim FROM p) OFFSET (SELECT off_n FROM p)
  ) fl
  LEFT JOIN members_cte m ON m.id = fl.actor_user_id
  LEFT JOIN global_users gu ON gu.id = fl.actor_user_id
  ORDER BY fl.created_at DESC, fl.id DESC
),
sessions_cte AS (
  SELECT
    rt.id,
    rt.global_user_id AS "userId",
    gu.full_name AS "userName",
    COALESCE(gu.phone, '') AS "userPhone",
    m."roleType" AS "roleType",
    rt.device_name AS "deviceName",
    rt.ip_address AS "ipAddress",
    rt.is_revoked AS "isRevoked",
    to_jsonb(rt.expires_at)#>>'{}' AS "expiresAt",
    to_jsonb(rt.created_at)#>>'{}' AS "createdAt"
  FROM _rls CROSS JOIN p CROSS JOIN auth_refresh_tokens rt
  INNER JOIN global_users gu ON gu.id = rt.global_user_id
  LEFT JOIN members_cte m ON m.id = rt.global_user_id
  WHERE _rls.ok IS NOT NULL
    AND p.inc_sess
    AND rt.active_tenant_id = $1::uuid
    AND rt.expires_at > NOW()
  ORDER BY rt.created_at DESC
  LIMIT 100
)
SELECT jsonb_build_object(
  'total', COALESCE((SELECT COUNT(*)::int FROM filtered_logs), 0),
  'sensitive', COALESCE((SELECT COUNT(*) FILTER (WHERE lower(module_name) IN ('rbac','staff','settings','audit','finance'))::int FROM filtered_logs), 0),
  'highRisk', COALESCE((
    SELECT COUNT(*) FILTER (
      WHERE lower(module_name) = 'rbac'
      OR action_type ~* '^(AUTH_LOGIN_FAILED|REVOKE_|DELETE_|PREEMPT_|APPROVE_|REJECT_|LIFT_|POST_MANUAL_JOURNAL|TOGGLE_STATUS|OVERRIDE_)|PIN_OVERRIDE|REJECT|DELETE'
    )::int FROM filtered_logs
  ), 0),
  'activeSessionsCount', COALESCE((
    SELECT COUNT(*)::int FROM _rls CROSS JOIN auth_refresh_tokens rt
    WHERE _rls.ok IS NOT NULL AND rt.active_tenant_id = $1::uuid AND rt.is_revoked = false AND rt.expires_at > NOW()
  ), 0),
  'actors', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', m.id, 'fullName', m."fullName") ORDER BY m."fullName" ASC) FROM members_cte m), '[]'::jsonb),
  'logs', COALESCE((SELECT jsonb_agg(row_to_json(pl)) FROM paged_logs pl), '[]'::jsonb),
  'sessions', COALESCE((SELECT jsonb_agg(row_to_json(sc)) FROM sessions_cte sc), '[]'::jsonb)
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;

const AUDIT_DIFF_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
)
SELECT jsonb_build_object(
  'oldValues', al.old_values,
  'newValues', al.new_values
) AS payload
FROM _rls CROSS JOIN immutable_audit_logs al
WHERE _rls.ok IS NOT NULL
  AND al.tenant_id = $1::uuid
  AND al.id = ($2->>'logId')::uuid
LIMIT 1
`;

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

  const canExportLogs =
    session.permissions.includes("audit.export_logs") ||
    session.permissions.includes("audit.view_logs") ||
    session.permissions.includes("rbac.manage_users");

  return {
    permissions: { canRevokeAnySession: session.permissions.includes("rbac.manage_users"), canExportLogs },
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

  return withTenantContext(session.activeTenantId, async (tx) => {
    if (v.revokeAllForUserId) {
      if (v.revokeAllForUserId !== session.userId && !canRevokeAny) {
        throw new AdminDomainError("FORBIDDEN", "Only RBAC administrators can revoke another user's sessions.", 403);
      }
      const updated = await tx.update(authRefreshTokens).set({ isRevoked: true }).where(and(eq(authRefreshTokens.globalUserId, v.revokeAllForUserId), eq(authRefreshTokens.activeTenantId, session.activeTenantId), eq(authRefreshTokens.isRevoked, false))).returning({ id: authRefreshTokens.id });
      await writeAdminAudit(tx, { tenantId: session.activeTenantId, actorUserId: session.userId, moduleName: "audit", actionType: "REVOKE_ALL_USER_SESSIONS", entityTable: "auth_refresh_tokens", entityId: v.revokeAllForUserId, newValues: { targetUserId: v.revokeAllForUserId, revokedCount: updated.length }, meta });
      for (const row of updated) markSessionIdRevoked(row.id);
      evictSessionCache(v.revokeAllForUserId);
      return { revokedCount: updated.length };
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
    return { revokedCount: 1 };
  });
}
