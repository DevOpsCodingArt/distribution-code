import { pgClient } from "@/db/client";
import { pgBool, pgInt, pgJson, pgText, pgUuid } from "@/db/single-rtt";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import type {
  NotificationCategoryFilter,
  NotificationInboxPageDto,
  NotificationInboxQueryOptions,
  NotificationItemDto,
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

export async function listNotificationsInboxPage(
  session: HydratedSessionPayload,
  options: NotificationInboxQueryOptions = {}
): Promise<NotificationInboxPageDto> {
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 50);
  const offset = Math.max(options.offset ?? 0, 0);
  const status = options.status ?? "all";
  const category = options.category ?? "ALL";
  const hasCategory = category !== "ALL";
  const categoryEvents = hasCategory ? [...CATEGORY_EVENT_TYPES[category]] : [];
  const trimmedSearch = options.search?.trim() ?? "";
  const hasSearch = Boolean(trimmedSearch);
  const searchPattern = hasSearch ? `%${trimmedSearch}%` : "";

  const [row] = await pgClient<
    Array<{
      unreadTotal: number;
      totalMatched: number;
      items: NotificationItemDto[] | null;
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
        SELECT COALESCE(SUM(CASE WHEN n.is_read = false THEN n.aggregate_count ELSE 0 END), 0)::int
        FROM _rls CROSS JOIN in_app_notifications n
        WHERE _rls.t_ok IS NOT NULL AND _rls.u_ok IS NOT NULL
          AND n.tenant_id = ${pgUuid(session.activeTenantId)}
          AND n.recipient_user_id = ${pgUuid(session.userId)}
      ) AS "unreadTotal",
      (
        SELECT COUNT(*)::int
        FROM _rls CROSS JOIN in_app_notifications n
        WHERE _rls.t_ok IS NOT NULL AND _rls.u_ok IS NOT NULL
          AND n.tenant_id = ${pgUuid(session.activeTenantId)}
          AND n.recipient_user_id = ${pgUuid(session.userId)}
          AND (
            ${pgBool(status === "all")}
            OR (${pgBool(status === "unread")} AND n.is_read = false)
            OR (${pgBool(status === "read")} AND n.is_read = true)
          )
          AND (${pgBool(!hasCategory)} OR n.event_type::text IN (SELECT jsonb_array_elements_text(${pgJson(categoryEvents)})))
          AND (
            ${pgBool(!hasSearch)}
            OR n.title ILIKE ${pgText(searchPattern)}
            OR n.message ILIKE ${pgText(searchPattern)}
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
            AND n.tenant_id = ${pgUuid(session.activeTenantId)}
            AND n.recipient_user_id = ${pgUuid(session.userId)}
            AND (
              ${pgBool(status === "all")}
              OR (${pgBool(status === "unread")} AND n.is_read = false)
              OR (${pgBool(status === "read")} AND n.is_read = true)
            )
            AND (${pgBool(!hasCategory)} OR n.event_type::text IN (SELECT jsonb_array_elements_text(${pgJson(categoryEvents)})))
            AND (
              ${pgBool(!hasSearch)}
              OR n.title ILIKE ${pgText(searchPattern)}
              OR n.message ILIKE ${pgText(searchPattern)}
            )
          ORDER BY n.created_at DESC
          LIMIT ${pgInt(limit)}
          OFFSET ${pgInt(offset)}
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
