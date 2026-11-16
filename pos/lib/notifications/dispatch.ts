import { pgClient } from "@/db/client";
import type { PersonaRoleType } from "@/lib/auth/permissions-catalog";
import type {
  NotificationEventType,
  NotificationSeverity,
} from "./types";

export interface DispatchNotificationInput {
  tenantId: string;
  eventType: NotificationEventType;
  severity?: NotificationSeverity;
  title: string;
  message: string;
  recipientUserIds?: readonly string[];
  targetRoles?: readonly PersonaRoleType[];
  linkedCustomerId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  actionUrl?: string | null;
  groupKey?: string | null;
  senderLabel?: string | null;
  metadata?: Record<string, unknown> | null;
}

async function resolveRecipientUserIds(
  input: DispatchNotificationInput
): Promise<Array<{ userId: string; roleType: PersonaRoleType | null }>> {
  const byUser = new Map<string, PersonaRoleType | null>();

  for (const id of input.recipientUserIds ?? []) {
    if (id) {
      byUser.set(id, null);
    }
  }

  const hasRoleTargets = Boolean(input.targetRoles && input.targetRoles.length > 0);
  const hasCustomerTarget = Boolean(input.linkedCustomerId);

  if (hasRoleTargets || hasCustomerTarget) {
    const rolesFilter = input.targetRoles ? [...input.targetRoles] : [];
    const rows = await pgClient<
      Array<{ globalUserId: string; roleType: PersonaRoleType }>
    >`
      WITH _rls AS MATERIALIZED (
        SELECT set_config('app.current_tenant_id', ${input.tenantId}, true) AS ok
      )
      SELECT
        tm.global_user_id AS "globalUserId",
        tm.role_type AS "roleType"
      FROM _rls
      CROSS JOIN tenant_memberships tm
      WHERE tm.tenant_id = ${input.tenantId}
        AND tm.is_active = true
        AND _rls.ok IS NOT NULL
        AND (
          (${hasRoleTargets}::boolean AND tm.role_type::text = ANY(${rolesFilter}::text[]))
          OR (${hasCustomerTarget}::boolean AND tm.linked_customer_id = ${input.linkedCustomerId ?? null}::uuid)
        )
    `;

    for (const row of rows) {
      if (!byUser.has(row.globalUserId)) {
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
 * Dispatches per-recipient in-app notifications inside the tenant RLS context.
 * When `groupKey` is provided (e.g. `CHAT:<threadId>`), coalesces unread alerts
 * atomically into `"N new messages..."` via PostgreSQL partial unique ON CONFLICT.
 */
export async function dispatchNotification(
  input: DispatchNotificationInput
): Promise<number> {
  const recipients = await resolveRecipientUserIds(input);
  if (recipients.length === 0) {
    return 0;
  }

  const severity = input.severity ?? "INFO";
  const metadataJson = input.metadata ? JSON.stringify(input.metadata) : null;
  const senderSuffix = input.senderLabel ? ` from ${input.senderLabel}` : "";

  await Promise.all(
    recipients.map((recipient) => {
      if (input.groupKey) {
        return pgClient`
        WITH _rls AS MATERIALIZED (
          SELECT set_config('app.current_tenant_id', ${input.tenantId}, true) AS ok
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
          ${input.tenantId},
          ${recipient.userId},
          ${recipient.roleType},
          ${input.linkedCustomerId ?? null},
          ${input.eventType},
          ${severity},
          ${input.title},
          ${input.message},
          ${input.entityType ?? null},
          ${input.entityId ?? null},
          ${input.actionUrl ?? null},
          ${input.groupKey},
          1,
          ${metadataJson}::jsonb
        FROM _rls
        WHERE _rls.ok IS NOT NULL
        ON CONFLICT (tenant_id, recipient_user_id, group_key)
        WHERE is_read = false AND group_key IS NOT NULL
        DO UPDATE SET
          aggregate_count = in_app_notifications.aggregate_count + 1,
          title = CASE
            WHEN in_app_notifications.event_type = 'CHAT_MESSAGE'
              THEN (in_app_notifications.aggregate_count + 1)::text || ' new messages' || ${senderSuffix}
            ELSE ${input.title} || ' (' || (in_app_notifications.aggregate_count + 1)::text || ')'
          END,
          message = ${input.message},
          severity = ${severity},
          metadata = COALESCE(${metadataJson}::jsonb, in_app_notifications.metadata),
          created_at = NOW()
      `;
      }

      return pgClient`
        WITH _rls AS MATERIALIZED (
          SELECT set_config('app.current_tenant_id', ${input.tenantId}, true) AS ok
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
          ${input.tenantId},
          ${recipient.userId},
          ${recipient.roleType},
          ${input.linkedCustomerId ?? null},
          ${input.eventType},
          ${severity},
          ${input.title},
          ${input.message},
          ${input.entityType ?? null},
          ${input.entityId ?? null},
          ${input.actionUrl ?? null},
          ${metadataJson}::jsonb
        FROM _rls
        WHERE _rls.ok IS NOT NULL
      `;
    })
  );

  return recipients.length;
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
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${params.tenantId}, true) AS t_ok,
        set_config('app.current_user_id', ${params.userId}, true) AS u_ok
    )
    UPDATE in_app_notifications n
    SET is_read = true, read_at = NOW()
    FROM _rls
    WHERE _rls.t_ok IS NOT NULL
      AND _rls.u_ok IS NOT NULL
      AND n.tenant_id = ${params.tenantId}
      AND n.recipient_user_id = ${params.userId}
      AND n.group_key = ${params.groupKey}
      AND n.is_read = false
  `;
}
