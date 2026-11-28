import { after } from "next/server";
import { pgClient } from "@/db/client";
import { pgBool, pgJson, pgText, pgUuid } from "@/db/single-rtt";
import type { PersonaRoleType } from "@/lib/auth/permissions-catalog";
import { invalidateTenantTags } from "@/lib/cache/tenant-cache";
import type { NotificationEventType, NotificationSeverity } from "./types";

export interface DispatchNotificationInput {
  tenantId: string;
  eventType: NotificationEventType;
  severity?: NotificationSeverity;
  title: string;
  message: string;
  recipientUserIds?: readonly (string | null | undefined)[];
  targetRoles?: readonly PersonaRoleType[];
  excludeUserIds?: readonly (string | null | undefined)[];
  linkedCustomerId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  actionUrl?: string | null;
  groupKey?: string | null;
  senderLabel?: string | null;
  metadata?: Record<string, unknown> | null;
}

interface ResolvedRecipient {
  userId: string;
  roleType: PersonaRoleType | null;
}

async function resolveRecipientUsers(
  input: DispatchNotificationInput
): Promise<ResolvedRecipient[]> {
  const excluded = new Set(
    (input.excludeUserIds ?? []).filter((id): id is string => Boolean(id))
  );
  const byUser = new Map<string, PersonaRoleType | null>();

  for (const id of input.recipientUserIds ?? []) {
    if (id && !excluded.has(id)) {
      byUser.set(id, null);
    }
  }

  const rolesFilter = [...(input.targetRoles ?? [])];
  const hasRoleTargets = rolesFilter.length > 0;
  const hasCustomerTarget = Boolean(input.linkedCustomerId);

  if (hasRoleTargets || hasCustomerTarget) {
    const rows = await pgClient<
      Array<{ globalUserId: string; roleType: PersonaRoleType }>
    >`
      /*typed_1rtt*/
      WITH _rls AS MATERIALIZED (
        SELECT set_config('app.current_tenant_id', ${pgText(input.tenantId)}, true) AS ok
      )
      SELECT
        tm.global_user_id AS "globalUserId",
        tm.role_type AS "roleType"
      FROM _rls
      CROSS JOIN tenant_memberships tm
      WHERE tm.tenant_id = ${pgUuid(input.tenantId)}
        AND tm.is_active = true
        AND _rls.ok IS NOT NULL
        AND (
          (${pgBool(hasRoleTargets)} AND tm.role_type::text IN (SELECT jsonb_array_elements_text(${pgJson(rolesFilter)})))
          OR (${pgBool(hasCustomerTarget)} AND tm.linked_customer_id = ${pgUuid(input.linkedCustomerId ?? null)})
        )
    `;

    for (const row of rows) {
      if (!excluded.has(row.globalUserId) && !byUser.has(row.globalUserId)) {
        byUser.set(row.globalUserId, row.roleType);
      }
    }
  }

  return Array.from(byUser.entries()).map(([userId, roleType]) => ({
    userId,
    roleType,
  }));
}

/**
 * Bulk-dispatches per-recipient in-app notifications in a single typed 1-RTT SQL statement
 * under tenant RLS + transaction-local dispatcher context so `groupKey` coalescing never violates RLS.
 */
export async function dispatchNotification(
  input: DispatchNotificationInput
): Promise<number> {
  const recipients = await resolveRecipientUsers(input);
  if (recipients.length === 0) {
    return 0;
  }

  const severity = input.severity ?? "INFO";
  const safeTitle = input.title.slice(0, 160);
  const safeGroupKey = input.groupKey ? input.groupKey.slice(0, 120) : null;
  const senderSuffix = input.senderLabel ? ` from ${input.senderLabel}` : "";
  const hasMeta = Boolean(input.metadata);
  const metaValue = input.metadata ?? {};

  if (safeGroupKey) {
    await pgClient`
      /*typed_1rtt*/
      WITH _rls AS MATERIALIZED (
        SELECT
          set_config('app.current_tenant_id', ${pgText(input.tenantId)}, true) AS t_ok,
          set_config('app.is_notification_dispatcher', 'true', true) AS d_ok
      ),
      _targets AS (
        SELECT "userId", "roleType"
        FROM jsonb_to_recordset(${pgJson(recipients)}) AS r("userId" uuid, "roleType" text)
      )
      INSERT INTO in_app_notifications (
        tenant_id,
        recipient_user_id,
        recipient_role_type,
        linked_customer_id,
        event_type,
        severity,
        title,
        message,
        entity_type,
        entity_id,
        action_url,
        group_key,
        aggregate_count,
        metadata
      )
      SELECT
        ${pgUuid(input.tenantId)},
        t."userId",
        t."roleType"::persona_role_type,
        ${pgUuid(input.linkedCustomerId ?? null)},
        ${pgText(input.eventType)}::notification_event_type,
        ${pgText(severity)}::notification_severity,
        ${pgText(safeTitle)},
        ${pgText(input.message)},
        ${pgText(input.entityType ?? null)},
        ${pgUuid(input.entityId ?? null)},
        ${pgText(input.actionUrl ?? null)},
        ${pgText(safeGroupKey)},
        1,
        CASE WHEN ${pgBool(hasMeta)} THEN ${pgJson(metaValue)} ELSE NULL END
      FROM _rls
      CROSS JOIN _targets t
      WHERE _rls.t_ok IS NOT NULL AND _rls.d_ok IS NOT NULL
      ON CONFLICT (tenant_id, recipient_user_id, group_key)
      WHERE is_read = false AND group_key IS NOT NULL
      DO UPDATE SET
        aggregate_count = in_app_notifications.aggregate_count + 1,
        title = CASE
          WHEN in_app_notifications.event_type = 'CHAT_MESSAGE'
            THEN LEFT((in_app_notifications.aggregate_count + 1)::text || ' new messages' || ${pgText(senderSuffix)}, 160)
          ELSE LEFT(${pgText(safeTitle)} || ' (' || (in_app_notifications.aggregate_count + 1)::text || ')', 160)
        END,
        message = ${pgText(input.message)},
        severity = ${pgText(severity)}::notification_severity,
        action_url = COALESCE(${pgText(input.actionUrl ?? null)}, in_app_notifications.action_url),
        metadata = CASE
          WHEN ${pgBool(hasMeta)} THEN ${pgJson(metaValue)}
          ELSE in_app_notifications.metadata
        END,
        created_at = NOW()
    `;
  } else {
    await pgClient`
      /*typed_1rtt*/
      WITH _rls AS MATERIALIZED (
        SELECT
          set_config('app.current_tenant_id', ${pgText(input.tenantId)}, true) AS t_ok,
          set_config('app.is_notification_dispatcher', 'true', true) AS d_ok
      ),
      _targets AS (
        SELECT "userId", "roleType"
        FROM jsonb_to_recordset(${pgJson(recipients)}) AS r("userId" uuid, "roleType" text)
      )
      INSERT INTO in_app_notifications (
        tenant_id,
        recipient_user_id,
        recipient_role_type,
        linked_customer_id,
        event_type,
        severity,
        title,
        message,
        entity_type,
        entity_id,
        action_url,
        metadata
      )
      SELECT
        ${pgUuid(input.tenantId)},
        t."userId",
        t."roleType"::persona_role_type,
        ${pgUuid(input.linkedCustomerId ?? null)},
        ${pgText(input.eventType)}::notification_event_type,
        ${pgText(severity)}::notification_severity,
        ${pgText(safeTitle)},
        ${pgText(input.message)},
        ${pgText(input.entityType ?? null)},
        ${pgUuid(input.entityId ?? null)},
        ${pgText(input.actionUrl ?? null)},
        CASE WHEN ${pgBool(hasMeta)} THEN ${pgJson(metaValue)} ELSE NULL END
      FROM _rls
      CROSS JOIN _targets t
      WHERE _rls.t_ok IS NOT NULL AND _rls.d_ok IS NOT NULL
    `;
  }

  await invalidateTenantTags(input.tenantId, ["notifications"]);
  return recipients.length;
}

/**
 * Error-isolated dispatcher helper that never throws back into business mutations.
 */
export async function dispatchNotificationSafe(
  input: DispatchNotificationInput
): Promise<number> {
  try {
    return await dispatchNotification(input);
  } catch (err) {
    console.error(`[notifications] dispatch failed (${input.eventType}):`, err);
    return 0;
  }
}

/**
 * Runs notification emission after HTTP response via Next.js `after()` (0ms API latency).
 * Falls back safely if invoked outside a Next.js request scope (CLI tests/seeds).
 */
export function scheduleNotificationsAfter(task: () => Promise<void>): void {
  const safeRun = async (): Promise<void> => {
    try {
      await task();
    } catch (err) {
      console.error("[notifications] background emit error:", err);
    }
  };
  try {
    after(safeRun);
  } catch {
    void safeRun();
  }
}

/**
 * Marks all unread notifications sharing a `groupKey` (e.g. `CHAT:<threadId>`) as read.
 */
export async function markNotificationGroupRead(params: {
  tenantId: string;
  userId: string;
  groupKey: string;
}): Promise<void> {
  await pgClient`
    /*typed_1rtt*/
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${pgText(params.tenantId)}, true) AS t_ok,
        set_config('app.current_user_id', ${pgText(params.userId)}, true) AS u_ok
    )
    UPDATE in_app_notifications n
    SET is_read = true, read_at = NOW()
    FROM _rls
    WHERE _rls.t_ok IS NOT NULL
      AND _rls.u_ok IS NOT NULL
      AND n.tenant_id = ${pgUuid(params.tenantId)}
      AND n.recipient_user_id = ${pgUuid(params.userId)}
      AND n.group_key = ${pgText(params.groupKey)}
      AND n.is_read = false
  `;
  await invalidateTenantTags(params.tenantId, ["notifications"]);
}
