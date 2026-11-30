import { pgClient } from "@/db/client";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { getOrLoadTenantCache } from "@/lib/cache/tenant-cache";
import type {
  AnnouncementAudience,
  AnnouncementItemDto,
  AnnouncementRecipientOptionDto,
  NotificationSeverity,
} from "./types";

export function getAllowedAudiencesForSession(
  session: HydratedSessionPayload
): AnnouncementAudience[] {
  const isCustomer =
    session.roleType === "B2B_RETAILER_BUYER" ||
    session.roleType === "B2C_END_USER_BUYER";
  return isCustomer
    ? ["ALL_USERS", "CUSTOMERS_ONLY"]
    : ["ALL_USERS", "COMPANY_STAFF_ONLY"];
}

export async function getActiveAnnouncementsForSession(
  session: HydratedSessionPayload
): Promise<AnnouncementItemDto[]> {
  const audiences = getAllowedAudiencesForSession(session);
  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["announcements-active", session.userId, audiences.join(",")],
      tags: ["announcements"],
      ttlMs: 30_000,
    },
    () => pgClient<AnnouncementItemDto[]>`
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
      sa.target_user_ids AS "targetUserIds",
      sa.action_url AS "actionUrl",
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
      AND (
        sa.audience::text = ANY(${audiences}::text[])
        OR (
          sa.audience = 'SELECTED_USERS'
          AND sa.target_user_ids IS NOT NULL
          AND ${session.userId}::uuid = ANY(sa.target_user_ids)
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
  `
  );
}

export async function listTenantAnnouncements(
  session: HydratedSessionPayload
): Promise<AnnouncementItemDto[]> {
  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["announcements-list"],
      tags: ["announcements"],
      ttlMs: 30_000,
    },
    () => pgClient<AnnouncementItemDto[]>`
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
      COALESCE(sa.target_user_ids, ARRAY[]::uuid[]) AS "targetUserIds",
      COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'userId', gu.id,
            'label', COALESCE(c.shop_or_buyer_name, gu.full_name),
            'sublabel', CASE
              WHEN tm.role_type IN ('B2B_RETAILER_BUYER', 'B2C_END_USER_BUYER')
                THEN CASE WHEN tm.role_type = 'B2B_RETAILER_BUYER' THEN 'B2B Portal' ELSE 'B2C Buyer' END
              ELSE REPLACE(tm.role_type::text, '_', ' ')
            END,
            'kind', CASE
              WHEN tm.role_type IN ('B2B_RETAILER_BUYER', 'B2C_END_USER_BUYER') THEN 'CUSTOMER'
              ELSE 'STAFF'
            END
          )
        )
        FROM unnest(COALESCE(sa.target_user_ids, ARRAY[]::uuid[])) AS target_uid
        INNER JOIN global_users gu ON gu.id = target_uid
        LEFT JOIN LATERAL (
          SELECT tm2.role_type, tm2.linked_customer_id
          FROM tenant_memberships tm2
          WHERE tm2.tenant_id = ${session.activeTenantId}::uuid
            AND tm2.global_user_id = gu.id
          ORDER BY tm2.is_active DESC
          LIMIT 1
        ) tm ON true
        LEFT JOIN customers c ON c.id = tm.linked_customer_id AND c.tenant_id = ${session.activeTenantId}::uuid
      ), '[]'::jsonb) AS "targetRecipients",
      sa.action_url AS "actionUrl",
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
    LIMIT 30
  `
  );
}

export async function listAnnouncementRecipientCandidates(
  session: HydratedSessionPayload
): Promise<AnnouncementRecipientOptionDto[]> {
  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["announcements-recipients"],
      tags: ["announcements", "staff"],
      ttlMs: 45_000,
    },
    () => pgClient<AnnouncementRecipientOptionDto[]>`
    WITH _rls AS MATERIALIZED (
      SELECT set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS ok
    )
    SELECT DISTINCT ON (gu.id)
      gu.id AS "userId",
      COALESCE(c.shop_or_buyer_name, gu.full_name) AS label,
      CASE
        WHEN tm.role_type = 'B2B_RETAILER_BUYER' THEN CONCAT('B2B Retailer · ', gu.phone)
        WHEN tm.role_type = 'B2C_END_USER_BUYER' THEN CONCAT('B2C Buyer · ', gu.phone)
        ELSE CONCAT(REPLACE(tm.role_type::text, '_', ' '), ' · ', gu.phone)
      END AS sublabel,
      CASE
        WHEN tm.role_type IN ('B2B_RETAILER_BUYER', 'B2C_END_USER_BUYER') THEN 'CUSTOMER'
        ELSE 'STAFF'
      END AS kind
    FROM _rls
    CROSS JOIN tenant_memberships tm
    INNER JOIN global_users gu ON gu.id = tm.global_user_id
    LEFT JOIN customers c ON c.id = tm.linked_customer_id AND c.tenant_id = ${session.activeTenantId}::uuid
    WHERE _rls.ok IS NOT NULL
      AND tm.tenant_id = ${session.activeTenantId}::uuid
      AND tm.is_active = true
      AND gu.is_active = true
    ORDER BY gu.id, (tm.role_type IN ('B2B_RETAILER_BUYER', 'B2C_END_USER_BUYER')) ASC
  `
  );
}

export async function validateTenantTargetUserIds(
  tenantId: string,
  candidateIds: readonly string[]
): Promise<string[]> {
  const uniqueIds = [...new Set(candidateIds)];
  if (uniqueIds.length === 0) return [];
  const rows = await pgClient<Array<{ userId: string }>>`
    WITH _rls AS MATERIALIZED (
      SELECT set_config('app.current_tenant_id', ${tenantId}, true) AS ok
    )
    SELECT DISTINCT tm.global_user_id AS "userId"
    FROM _rls
    CROSS JOIN tenant_memberships tm
    WHERE _rls.ok IS NOT NULL
      AND tm.tenant_id = ${tenantId}::uuid
      AND tm.global_user_id = ANY(${uniqueIds}::uuid[])
  `;
  return rows.map((r) => r.userId);
}

export async function createAnnouncementRecord(
  session: HydratedSessionPayload,
  input: {
    title: string;
    message: string;
    severity: NotificationSeverity;
    audience: AnnouncementAudience;
    targetUserIds?: string[] | null;
    actionUrl?: string | null;
    isDismissible: boolean;
    startsAt?: string | null;
    endsAt?: string | null;
    isGlobalPlatform?: boolean;
  }
): Promise<AnnouncementItemDto> {
  const isGlobal = Boolean(input.isGlobalPlatform && session.isPlatformSuperAdmin && input.audience !== "SELECTED_USERS");
  const targetTenantId = isGlobal ? null : session.activeTenantId;
  const startsIso = input.startsAt || null;
  const endsIso = input.endsAt || null;
  const targetUsers =
    input.audience === "SELECTED_USERS" && input.targetUserIds && input.targetUserIds.length > 0
      ? input.targetUserIds
      : null;
  const actionUrl = input.actionUrl?.trim() || null;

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
      target_user_ids,
      action_url,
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
      ${targetUsers}::uuid[],
      ${actionUrl},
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
      COALESCE(target_user_ids, ARRAY[]::uuid[]) AS "targetUserIds",
      action_url AS "actionUrl",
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

export async function deleteAnnouncementRecord(
  session: HydratedSessionPayload,
  announcementId: string
): Promise<boolean> {
  const isPlatform = session.isPlatformSuperAdmin;
  const rows = await pgClient<Array<{ id: string }>>`
    WITH _rls AS MATERIALIZED (
      SELECT
        set_config('app.current_tenant_id', ${session.activeTenantId}, true) AS t_ok,
        set_config('app.is_platform_admin', ${String(isPlatform)}, true) AS p_ok
    )
    DELETE FROM system_announcements sa
    USING _rls
    WHERE _rls.t_ok IS NOT NULL
      AND _rls.p_ok IS NOT NULL
      AND sa.id = ${announcementId}::uuid
      AND (sa.tenant_id = ${session.activeTenantId} OR (${isPlatform}::boolean AND sa.tenant_id IS NULL))
    RETURNING sa.id
  `;
  return rows.length > 0;
}
