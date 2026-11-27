import { and, eq, gte, ilike, or, sql, type SQL } from "drizzle-orm";
import { immutableAuditLogs } from "@/db/schema/02-rbac-and-security";
import type { AuditLogsQueryFilters, AuditRiskLevel } from "./admin-types";

const HIGH_RISK_ACTION_RE =
  /^(AUTH_LOGIN_FAILED|REVOKE_|DELETE_|PREEMPT_|APPROVE_|REJECT_|LIFT_|POST_MANUAL_JOURNAL|TOGGLE_STATUS|OVERRIDE_)|PIN_OVERRIDE|REJECT|DELETE/i;
const INFO_ACTION_RE = /^(AUTH_LOGIN_SUCCESS|AUTH_LOGOUT|AUTH_SWITCH_TENANT|VIEW_|EXPORT_)/i;

export function classifyAuditRisk(moduleName: string, actionType: string): AuditRiskLevel {
  if (moduleName.toLowerCase() === "rbac" || HIGH_RISK_ACTION_RE.test(actionType)) return "HIGH";
  if (INFO_ACTION_RE.test(actionType)) return "INFO";
  return "MEDIUM";
}

export function highRiskSqlCondition(): SQL {
  return sql`(
    lower(${immutableAuditLogs.moduleName}) = 'rbac'
    OR ${immutableAuditLogs.actionType} ~* '^(AUTH_LOGIN_FAILED|REVOKE_|DELETE_|PREEMPT_|APPROVE_|REJECT_|LIFT_|POST_MANUAL_JOURNAL|TOGGLE_STATUS|OVERRIDE_)|PIN_OVERRIDE|REJECT|DELETE'
  )`;
}

function resolveRangeStart(range?: AuditLogsQueryFilters["range"]): Date | null {
  if (!range || range === "ALL") return null;
  const now = new Date();
  if (range === "TODAY") {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }
  const days = range === "7D" ? 7 : 30;
  return new Date(now.getTime() - days * 86_400_000);
}

export function buildAuditWhere(tenantId: string, filters: AuditLogsQueryFilters): SQL {
  const parts: SQL[] = [eq(immutableAuditLogs.tenantId, tenantId)];
  if (filters.module && filters.module !== "ALL") {
    parts.push(eq(immutableAuditLogs.moduleName, filters.module));
  }
  if (filters.actorId && filters.actorId !== "ALL") {
    parts.push(eq(immutableAuditLogs.actorUserId, filters.actorId));
  }
  const entityId = filters.entityId?.trim();
  if (entityId) {
    parts.push(eq(immutableAuditLogs.entityId, entityId));
  }
  const start = resolveRangeStart(filters.range);
  if (start) {
    parts.push(gte(immutableAuditLogs.createdAt, start));
  }
  if (filters.risk === "HIGH") {
    parts.push(highRiskSqlCondition());
  }
  const q = filters.q?.trim();
  if (q) {
    const pat = `%${q}%`;
    const searchCond = or(
      ilike(immutableAuditLogs.actionType, pat),
      ilike(immutableAuditLogs.entityTable, pat),
      ilike(immutableAuditLogs.moduleName, pat),
      ilike(immutableAuditLogs.entityId, pat),
      ilike(immutableAuditLogs.ipAddress, pat),
      ilike(immutableAuditLogs.reason, pat)
    );
    if (searchCond) parts.push(searchCond);
  }
  return and(...parts) as SQL;
}

export function parseAuditFiltersFromSearchParams(
  sp: URLSearchParams | Record<string, string | string[] | undefined>
): AuditLogsQueryFilters {
  const read = (k: string): string | undefined => {
    if (sp instanceof URLSearchParams) return sp.get(k) ?? undefined;
    const raw = sp[k];
    return Array.isArray(raw) ? raw[0] : raw;
  };
  const rawRange = read("range");
  const range: AuditLogsQueryFilters["range"] =
    rawRange === "TODAY" || rawRange === "7D" || rawRange === "30D" || rawRange === "ALL" ? rawRange : "ALL";
  const rawRisk = read("risk");
  const risk: AuditLogsQueryFilters["risk"] = rawRisk === "HIGH" ? "HIGH" : "ALL";
  const pageNum = Number(read("page") ?? "1");
  const pageSizeNum = Number(read("pageSize") ?? "50");
  return {
    module: read("module") || undefined,
    actorId: read("actorId") || undefined,
    entityId: read("entityId") || undefined,
    risk,
    range,
    q: read("q") || undefined,
    page: Number.isFinite(pageNum) && pageNum >= 1 ? Math.floor(pageNum) : 1,
    pageSize: Number.isFinite(pageSizeNum) ? Math.min(100, Math.max(10, Math.floor(pageSizeNum))) : 50,
  };
}

export function csvCell(value: string | null | undefined): string {
  const raw = value ?? "";
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
