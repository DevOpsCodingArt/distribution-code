import { pgClient } from "@/db/client";
import { pgInt, pgJson, pgText, pgUuid } from "@/db/single-rtt";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import {
  createAnnouncementRecord,
  getActiveAnnouncementsForSession,
  getAllowedAudiencesForSession,
  listTenantAnnouncements,
  toggleAnnouncementActiveState,
} from "./announcement-queries";
import type {
  AnnouncementItemDto,
  NotificationCategoryFilter,
  NotificationInboxPageDto,
  NotificationInboxQueryOptions,
  NotificationItemDto,
  NotificationSummaryDto,
} from "./types";

export {
  createAnnouncementRecord,
  getActiveAnnouncementsForSession,
  listTenantAnnouncements,
  toggleAnnouncementActiveState,
};

const CATEGORY_EVENT_TYPES: Record<Exclude<NotificationCategoryFilter, "ALL">, readonly string[]> = {
  CHAT: ["CHAT_MESSAGE"],
  ORDERS: ["ORDER_PLACED", "ORDER_APPROVED", "ORDER_REJECTED", "ORDER_DISPATCHED", "ORDER_DELIVERED", "SOFT_LOCK_PREEMPTED", "FLOOR_OVERRIDE_REQUEST", "OVERRIDE_DECISION"],
  CLAIMS: ["CLAIM_SUBMITTED", "CLAIM_APPROVED", "CLAIM_REJECTED"],
  FINANCE: ["CREDIT_HOLD", "PAYMENT_RECEIPT", "PDC_BOUNCED"],
  INVENTORY: ["LOW_STOCK_ALERT", "EXPIRY_WARNING"],
  SYSTEM: ["SYSTEM_BROADCAST"],
};

/**
 * Fetches BOTH notification bell summary AND active ticker announcements in ONE single SQL round-trip.
 */
export async function getShellBootstrapAlerts(
  session: HydratedSessionPayload,
  limit = 20
): Promise<{
  initialNotifications: NotificationSummaryDto;
  initialAnnouncements: AnnouncementItemDto[];
}> {
  const clampedLimit = Math.min(Math.max(limit, 1), 50);
  const audiences = getAllowedAudiencesForSession(session);

  const [row] = await pgClient<
    Array<{
      unreadTotal: number;
      items: NotificationItemDto[] | null;
      announcements: AnnouncementItemDto[] | null;
    }>
  >`
    /*typed_1rtt*/
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${pgText(session.activeTenantId)}, true) AS t_ok,
        set_config('app.current_user_id', ${pgText(session.userId)}, true) AS u_ok
    )
    SELECT
      (
        SELECT COALESCE(SUM(n.aggregate_count), 0)::int
        FROM _rls CROSS JOIN in_app_notifications n
        WHERE _rls.t_ok IS NOT NULL AND _rls.u_ok IS NOT NULL
          AND n.tenant_id = ${pgUuid(session.activeTenantId)}
          AND n.recipient_user_id = ${pgUuid(session.userId)}
          AND n.is_read = false
      ) AS "unreadTotal",
      (
        SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)
        FROM (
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
          FROM _rls CROSS JOIN in_app_notifications n
          WHERE _rls.t_ok IS NOT NULL AND _rls.u_ok IS NOT NULL
            AND n.tenant_id = ${pgUuid(session.activeTenantId)}
            AND n.recipient_user_id = ${pgUuid(session.userId)}
          ORDER BY n.is_read ASC, n.created_at DESC
          LIMIT ${pgInt(clampedLimit)}
        ) t
      ) AS items,
      (
        SELECT COALESCE(json_agg(row_to_json(a)), '[]'::json)
        FROM (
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
          FROM _rls CROSS JOIN system_announcements sa
          WHERE _rls.t_ok IS NOT NULL
            AND (sa.tenant_id IS NULL OR sa.tenant_id = ${pgUuid(session.activeTenantId)})
            AND sa.is_active = true
            AND sa.audience::text IN (SELECT jsonb_array_elements_text(${pgJson(audiences)}))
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
        ) a
      ) AS announcements
  `;

  return {
    initialNotifications: {
      unreadTotal: row?.unreadTotal ?? 0,
      items: row?.items ?? [],
    },
    initialAnnouncements: row?.announcements ?? [],
  };
}

export async function getNotificationsForSession(
  session: HydratedSessionPayload,
  limit = 20
): Promise<NotificationSummaryDto> {
  const clampedLimit = Math.min(Math.max(limit, 1), 50);

  const [row] = await pgClient<
    Array<{ unreadTotal: number; items: NotificationItemDto[] | null }>
  >`
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS t_ok,
        set_config('app.current_user_id', ${session.userId}, true) AS u_ok
    )
    SELECT
      (
        SELECT COALESCE(SUM(n.aggregate_count), 0)::int
        FROM _rls CROSS JOIN in_app_notifications n
        WHERE _rls.t_ok IS NOT NULL AND _rls.u_ok IS NOT NULL
          AND n.tenant_id = ${session.activeTenantId}
          AND n.recipient_user_id = ${session.userId}
          AND n.is_read = false
      ) AS "unreadTotal",
      (
        SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)
        FROM (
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
          FROM _rls CROSS JOIN in_app_notifications n
          WHERE _rls.t_ok IS NOT NULL AND _rls.u_ok IS NOT NULL
            AND n.tenant_id = ${session.activeTenantId}
            AND n.recipient_user_id = ${session.userId}
          ORDER BY n.is_read ASC, n.created_at DESC
          LIMIT ${clampedLimit}
        ) t
      ) AS items
  `;

  return {
    unreadTotal: row?.unreadTotal ?? 0,
    items: row?.items ?? [],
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

  const [row] = await pgClient<
    Array<{
      unreadTotal: number;
      totalMatched: number;
      items: NotificationItemDto[] | null;
    }>
  >`
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS t_ok,
        set_config('app.current_user_id', ${session.userId}, true) AS u_ok
    )
    SELECT
      (
        SELECT COALESCE(SUM(CASE WHEN n.is_read = false THEN n.aggregate_count ELSE 0 END), 0)::int
        FROM _rls CROSS JOIN in_app_notifications n
        WHERE _rls.t_ok IS NOT NULL AND _rls.u_ok IS NOT NULL
          AND n.tenant_id = ${session.activeTenantId}
          AND n.recipient_user_id = ${session.userId}
      ) AS "unreadTotal",
      (
        SELECT COUNT(*)::int
        FROM _rls CROSS JOIN in_app_notifications n
        WHERE _rls.t_ok IS NOT NULL AND _rls.u_ok IS NOT NULL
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
      ) AS "totalMatched",
      (
        SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)
        FROM (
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
          FROM _rls CROSS JOIN in_app_notifications n
          WHERE _rls.t_ok IS NOT NULL AND _rls.u_ok IS NOT NULL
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
        ) t
      ) AS items
  `;

  const items = row?.items ?? [];
  const unreadTotal = row?.unreadTotal ?? 0;
  const totalMatched = row?.totalMatched ?? 0;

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
