import { pgClient } from "@/db/client";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import type {
  AnnouncementAudience,
  AnnouncementItemDto,
  NotificationCategoryFilter,
  NotificationInboxPageDto,
  NotificationInboxQueryOptions,
  NotificationItemDto,
  NotificationSeverity,
  NotificationSummaryDto,
} from "./types";

const CATEGORY_EVENT_TYPES: Record<
  Exclude<NotificationCategoryFilter, "ALL">,
  readonly string[]
> = {
  CHAT: ["CHAT_MESSAGE"],
  ORDERS: [
    "ORDER_PLACED",
    "ORDER_APPROVED",
    "ORDER_REJECTED",
    "ORDER_DISPATCHED",
    "ORDER_DELIVERED",
    "SOFT_LOCK_PREEMPTED",
    "FLOOR_OVERRIDE_REQUEST",
    "OVERRIDE_DECISION",
  ],
  CLAIMS: ["CLAIM_SUBMITTED", "CLAIM_APPROVED", "CLAIM_REJECTED"],
  FINANCE: ["CREDIT_HOLD", "PAYMENT_RECEIPT", "PDC_BOUNCED"],
  INVENTORY: ["LOW_STOCK_ALERT", "EXPIRY_WARNING"],
  SYSTEM: ["SYSTEM_BROADCAST"],
};

function getAllowedAudiencesForSession(
  session: HydratedSessionPayload
): AnnouncementAudience[] {
  const isCustomer =
    session.roleType === "B2B_RETAILER_BUYER" ||
    session.roleType === "B2C_END_USER_BUYER";
  return isCustomer
    ? ["ALL_USERS", "CUSTOMERS_ONLY"]
    : ["ALL_USERS", "COMPANY_STAFF_ONLY"];
}

export async function getNotificationsForSession(
  session: HydratedSessionPayload,
  limit = 20
): Promise<NotificationSummaryDto> {
  const clampedLimit = Math.min(Math.max(limit, 1), 50);

  const [items, countRows] = await Promise.all([
    pgClient<NotificationItemDto[]>`
      WITH _rls AS MATERIALIZED (
        SELECT
          set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS t_ok,
          set_config('app.current_user_id', ${session.userId}, true) AS u_ok
      )
      SELECT
        n.id,
        n.event_type AS "eventType",
        n.severity,
        n.title,
        n.message,
        n.entity_type AS "entityType",
        n.entity_id AS "entityId",
        n.action_url AS "actionUrl",
        n.group_key AS "groupKey",
        n.aggregate_count AS "aggregateCount",
        n.metadata,
        n.is_read AS "isRead",
        n.read_at AS "readAt",
        n.created_at AS "createdAt"
      FROM _rls
      CROSS JOIN in_app_notifications n
      WHERE _rls.t_ok IS NOT NULL
        AND _rls.u_ok IS NOT NULL
        AND n.tenant_id = ${session.activeTenantId}
        AND n.recipient_user_id = ${session.userId}
      ORDER BY n.is_read ASC, n.created_at DESC
      LIMIT ${clampedLimit}
    `,
    pgClient<Array<{ unreadTotal: number }>>`
      WITH _rls AS MATERIALIZED (
        SELECT
          set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS t_ok,
          set_config('app.current_user_id', ${session.userId}, true) AS u_ok
      )
      SELECT COALESCE(SUM(n.aggregate_count), 0)::int AS "unreadTotal"
      FROM _rls
      CROSS JOIN in_app_notifications n
      WHERE _rls.t_ok IS NOT NULL
        AND _rls.u_ok IS NOT NULL
        AND n.tenant_id = ${session.activeTenantId}
        AND n.recipient_user_id = ${session.userId}
        AND n.is_read = false
    `,
  ]);

  return {
    unreadTotal: countRows[0]?.unreadTotal ?? 0,
    items,
  };
}

export async function listNotificationsInboxPage(
  session: HydratedSessionPayload,
  options: NotificationInboxQueryOptions = {}
): Promise<NotificationInboxPageDto> {
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 50);
  const offset = Math.max(options.offset ?? 0, 0);
  const status = options.status ?? "all";
  const category = options.category ?? "ALL";
  const categoryEvents =
    category === "ALL" ? null : [...CATEGORY_EVENT_TYPES[category]];
  const trimmedSearch = options.search?.trim() ?? "";
  const searchPattern = trimmedSearch ? `%${trimmedSearch}%` : null;

  const [items, totals] = await Promise.all([
    pgClient<NotificationItemDto[]>`
      WITH _rls AS MATERIALIZED (
        SELECT
          set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS t_ok,
          set_config('app.current_user_id', ${session.userId}, true) AS u_ok
      )
      SELECT
        n.id,
        n.event_type AS "eventType",
        n.severity,
        n.title,
        n.message,
        n.entity_type AS "entityType",
        n.entity_id AS "entityId",
        n.action_url AS "actionUrl",
        n.group_key AS "groupKey",
        n.aggregate_count AS "aggregateCount",
        n.metadata,
        n.is_read AS "isRead",
        n.read_at AS "readAt",
        n.created_at AS "createdAt"
      FROM _rls
      CROSS JOIN in_app_notifications n
      WHERE _rls.t_ok IS NOT NULL
        AND _rls.u_ok IS NOT NULL
        AND n.tenant_id = ${session.activeTenantId}
        AND n.recipient_user_id = ${session.userId}
        AND (
          ${status === "all"}
          OR (${status === "unread"} AND n.is_read = false)
          OR (${status === "read"} AND n.is_read = true)
        )
        AND (${categoryEvents === null} OR n.event_type::text = ANY(${categoryEvents ?? []}::text[]))
        AND (
          ${searchPattern === null}
          OR n.title ILIKE ${searchPattern ?? ""}
          OR n.message ILIKE ${searchPattern ?? ""}
        )
      ORDER BY n.created_at DESC
      LIMIT ${limit}
      OFFSET ${offset}
    `,
    pgClient<Array<{ unreadTotal: number; totalMatched: number }>>`
      WITH _rls AS MATERIALIZED (
        SELECT
          set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS t_ok,
          set_config('app.current_user_id', ${session.userId}, true) AS u_ok
      )
      SELECT
        COALESCE(SUM(CASE WHEN n.is_read = false THEN n.aggregate_count ELSE 0 END), 0)::int AS "unreadTotal",
        COUNT(*) FILTER (
          WHERE (
            ${status === "all"}
            OR (${status === "unread"} AND n.is_read = false)
            OR (${status === "read"} AND n.is_read = true)
          )
          AND (${categoryEvents === null} OR n.event_type::text = ANY(${categoryEvents ?? []}::text[]))
          AND (
            ${searchPattern === null}
            OR n.title ILIKE ${searchPattern ?? ""}
            OR n.message ILIKE ${searchPattern ?? ""}
          )
        )::int AS "totalMatched"
      FROM _rls
      CROSS JOIN in_app_notifications n
      WHERE _rls.t_ok IS NOT NULL
        AND _rls.u_ok IS NOT NULL
        AND n.tenant_id = ${session.activeTenantId}
        AND n.recipient_user_id = ${session.userId}
    `,
  ]);

  const unreadTotal = totals[0]?.unreadTotal ?? 0;
  const totalMatched = totals[0]?.totalMatched ?? 0;

  return {
    unreadTotal,
    totalMatched,
    hasMore: offset + items.length < totalMatched,
    items,
  };
}

export async function markSingleNotificationRead(
  session: HydratedSessionPayload,
  notificationId: string
): Promise<boolean> {
  const rows = await pgClient<Array<{ id: string }>>`
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS t_ok,
        set_config('app.current_user_id', ${session.userId}, true) AS u_ok
    )
    UPDATE in_app_notifications n
    SET is_read = true, read_at = COALESCE(n.read_at, NOW())
    FROM _rls
    WHERE _rls.t_ok IS NOT NULL
      AND _rls.u_ok IS NOT NULL
      AND n.id = ${notificationId}::uuid
      AND n.tenant_id = ${session.activeTenantId}
      AND n.recipient_user_id = ${session.userId}
    RETURNING n.id
  `;
  return rows.length > 0;
}

export async function markAllNotificationsRead(
  session: HydratedSessionPayload
): Promise<void> {
  await pgClient`
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS t_ok,
        set_config('app.current_user_id', ${session.userId}, true) AS u_ok
    )
    UPDATE in_app_notifications n
    SET is_read = true, read_at = NOW()
    FROM _rls
    WHERE _rls.t_ok IS NOT NULL
      AND _rls.u_ok IS NOT NULL
      AND n.tenant_id = ${session.activeTenantId}
      AND n.recipient_user_id = ${session.userId}
      AND n.is_read = false
  `;
}

/**
 * Fetches currently scheduled active announcements for the signed-in user's audience
 * using pure PostgreSQL NOW() evaluation (`AGENTS.md §5.4`).
 */
export async function getActiveAnnouncementsForSession(
  session: HydratedSessionPayload
): Promise<AnnouncementItemDto[]> {
  const audiences = getAllowedAudiencesForSession(session);
  return pgClient<AnnouncementItemDto[]>`
    WITH _rls AS MATERIALIZED (
      SELECT set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS ok
    )
    SELECT
      sa.id,
      sa.tenant_id AS "tenantId",
      sa.title,
      sa.message,
      sa.severity,
      sa.audience,
      sa.is_active AS "isActive",
      sa.is_dismissible AS "isDismissible",
      sa.starts_at AS "startsAt",
      sa.ends_at AS "endsAt",
      sa.priority_order AS "priorityOrder",
      sa.created_at AS "createdAt"
    FROM _rls
    CROSS JOIN system_announcements sa
    WHERE _rls.ok IS NOT NULL
      AND (sa.tenant_id IS NULL OR sa.tenant_id = ${session.activeTenantId})
      AND sa.is_active = true
      AND sa.audience::text = ANY(${audiences}::text[])
      AND (sa.starts_at IS NULL OR sa.starts_at <= NOW())
      AND (sa.ends_at IS NULL OR sa.ends_at > NOW())
    ORDER BY
      CASE sa.severity
        WHEN 'CRITICAL' THEN 1
        WHEN 'URGENT' THEN 2
        WHEN 'WARNING' THEN 3
        ELSE 4
      END ASC,
      sa.priority_order ASC,
      sa.created_at DESC
    LIMIT 10
  `;
}

export async function listTenantAnnouncements(
  session: HydratedSessionPayload
): Promise<AnnouncementItemDto[]> {
  return pgClient<AnnouncementItemDto[]>`
    WITH _rls AS MATERIALIZED (
      SELECT set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS ok
    )
    SELECT
      sa.id,
      sa.tenant_id AS "tenantId",
      sa.title,
      sa.message,
      sa.severity,
      sa.audience,
      sa.is_active AS "isActive",
      sa.is_dismissible AS "isDismissible",
      sa.starts_at AS "startsAt",
      sa.ends_at AS "endsAt",
      sa.priority_order AS "priorityOrder",
      sa.created_at AS "createdAt"
    FROM _rls
    CROSS JOIN system_announcements sa
    WHERE _rls.ok IS NOT NULL
      AND sa.tenant_id = ${session.activeTenantId}
    ORDER BY sa.is_active DESC, sa.created_at DESC
    LIMIT 25
  `;
}

export async function createAnnouncementRecord(
  session: HydratedSessionPayload,
  input: {
    title: string;
    message: string;
    severity: NotificationSeverity;
    audience: AnnouncementAudience;
    isDismissible: boolean;
    startsAt?: string | null;
    endsAt?: string | null;
    isGlobalPlatform?: boolean;
  }
): Promise<AnnouncementItemDto> {
  const isGlobal = Boolean(input.isGlobalPlatform && session.isPlatformSuperAdmin);
  const targetTenantId = isGlobal ? null : session.activeTenantId;
  const startsIso = input.startsAt || null;
  const endsIso = input.endsAt || null;

  const [created] = await pgClient<AnnouncementItemDto[]>`
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS t_ok,
        set_config('app.is_platform_admin', ${String(isGlobal)}, true) AS p_ok
    )
    INSERT INTO system_announcements (
      tenant_id,
      created_by_user_id,
      title,
      message,
      severity,
      audience,
      is_active,
      is_dismissible,
      starts_at,
      ends_at
    )
    SELECT
      ${targetTenantId},
      ${session.userId},
      ${input.title},
      ${input.message},
      ${input.severity},
      ${input.audience},
      true,
      ${input.isDismissible},
      ${startsIso}::timestamptz,
      ${endsIso}::timestamptz
    FROM _rls
    WHERE _rls.t_ok IS NOT NULL AND _rls.p_ok IS NOT NULL
    RETURNING
      id,
      tenant_id AS "tenantId",
      title,
      message,
      severity,
      audience,
      is_active AS "isActive",
      is_dismissible AS "isDismissible",
      starts_at AS "startsAt",
      ends_at AS "endsAt",
      priority_order AS "priorityOrder",
      created_at AS "createdAt"
  `;

  return created;
}

export async function toggleAnnouncementActiveState(
  session: HydratedSessionPayload,
  announcementId: string,
  isActive: boolean
): Promise<boolean> {
  const isPlatform = session.isPlatformSuperAdmin;
  const rows = await pgClient<Array<{ id: string }>>`
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS t_ok,
        set_config('app.is_platform_admin', ${String(isPlatform)}, true) AS p_ok
    )
    UPDATE system_announcements sa
    SET is_active = ${isActive}, updated_at = NOW()
    FROM _rls
    WHERE _rls.t_ok IS NOT NULL
      AND _rls.p_ok IS NOT NULL
      AND sa.id = ${announcementId}::uuid
      AND (sa.tenant_id = ${session.activeTenantId} OR (${isPlatform}::boolean AND sa.tenant_id IS NULL))
    RETURNING sa.id
  `;
  return rows.length > 0;
}
