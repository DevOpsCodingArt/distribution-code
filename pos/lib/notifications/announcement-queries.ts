import { pgClient } from "@/db/client";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { getOrLoadTenantCache } from "@/lib/cache/tenant-cache";
import type {
  AnnouncementAudience,
  AnnouncementItemDto,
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
      keyParts: ["announcements-active", audiences.join(",")],
      tags: ["announcements"],
      ttlMs: 60_000,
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
      ttlMs: 60_000,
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
  `
  );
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
