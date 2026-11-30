import { pgClient } from "@/db/client";
import { pgInt, pgJson, pgText, pgUuid } from "@/db/single-rtt";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { getOrLoadTenantCache, invalidateTenantTags } from "@/lib/cache/tenant-cache";
import {
  createAnnouncementRecord,
  deleteAnnouncementRecord,
  getActiveAnnouncementsForSession,
  getAllowedAudiencesForSession,
  listAnnouncementRecipientCandidates,
  listTenantAnnouncements,
  toggleAnnouncementActiveState,
  validateTenantTargetUserIds,
} from "./announcement-queries";
import { listNotificationsInboxPage } from "./inbox-query";
import type {
  AnnouncementItemDto,
  NotificationItemDto,
  NotificationSummaryDto,
} from "./types";

export {
  createAnnouncementRecord,
  deleteAnnouncementRecord,
  getActiveAnnouncementsForSession,
  listAnnouncementRecipientCandidates,
  listNotificationsInboxPage,
  listTenantAnnouncements,
  toggleAnnouncementActiveState,
  validateTenantTargetUserIds,
};

const BELL_CACHE_TTL_MS = 15_000;

/**
 * Fetches BOTH notification bell summary AND active ticker announcements in ONE typed SQL round-trip,
 * backed by a 15s per-user L1 cache invalidated immediately on dispatch/read/announcement changes.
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

  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["notif-bootstrap", session.userId, clampedLimit, audiences.join(",")],
      tags: ["notifications", "announcements"],
      ttlMs: BELL_CACHE_TTL_MS,
    },
    async () => {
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
                sa.target_user_ids AS "targetUserIds",
                sa.action_url AS "actionUrl",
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
                AND (
                  sa.audience::text IN (SELECT jsonb_array_elements_text(${pgJson(audiences)}))
                  OR (
                    sa.audience = 'SELECTED_USERS'
                    AND sa.target_user_ids IS NOT NULL
                    AND ${pgUuid(session.userId)} = ANY(sa.target_user_ids)
                  )
                )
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
  );
}

export async function getNotificationsForSession(
  session: HydratedSessionPayload,
  limit = 20
): Promise<NotificationSummaryDto> {
  const clampedLimit = Math.min(Math.max(limit, 1), 50);

  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["notif-bell", session.userId, clampedLimit],
      tags: ["notifications"],
      ttlMs: BELL_CACHE_TTL_MS,
    },
    async () => {
      const [row] = await pgClient<
        Array<{ unreadTotal: number; items: NotificationItemDto[] | null }>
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
          ) AS items
      `;

      return {
        unreadTotal: row?.unreadTotal ?? 0,
        items: row?.items ?? [],
      };
    }
  );
}

export async function markSingleNotificationRead(
  session: HydratedSessionPayload,
  notificationId: string
): Promise<boolean> {
  const rows = await pgClient<Array<{ id: string }>>`
    /*typed_1rtt*/
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${pgText(session.activeTenantId)}, true) AS t_ok,
        set_config('app.current_user_id', ${pgText(session.userId)}, true) AS u_ok
    )
    UPDATE in_app_notifications n
    SET is_read = true, read_at = COALESCE(n.read_at, NOW())
    FROM _rls
    WHERE _rls.t_ok IS NOT NULL
      AND _rls.u_ok IS NOT NULL
      AND n.id = ${pgUuid(notificationId)}
      AND n.tenant_id = ${pgUuid(session.activeTenantId)}
      AND n.recipient_user_id = ${pgUuid(session.userId)}
    RETURNING n.id
  `;
  if (rows.length > 0) {
    await invalidateTenantTags(session.activeTenantId, ["notifications"]);
  }
  return rows.length > 0;
}

export async function markAllNotificationsRead(
  session: HydratedSessionPayload
): Promise<void> {
  await pgClient`
    /*typed_1rtt*/
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${pgText(session.activeTenantId)}, true) AS t_ok,
        set_config('app.current_user_id', ${pgText(session.userId)}, true) AS u_ok
    )
    UPDATE in_app_notifications n
    SET is_read = true, read_at = NOW()
    FROM _rls
    WHERE _rls.t_ok IS NOT NULL
      AND _rls.u_ok IS NOT NULL
      AND n.tenant_id = ${pgUuid(session.activeTenantId)}
      AND n.recipient_user_id = ${pgUuid(session.userId)}
      AND n.is_read = false
  `;
  await invalidateTenantTags(session.activeTenantId, ["notifications"]);
}
