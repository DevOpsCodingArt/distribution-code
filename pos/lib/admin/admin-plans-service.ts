import { pgClient } from "@/db/client";
import type { AnnouncementItemDto } from "@/lib/notifications/types";
import { listAdminTenants } from "./admin-tenants-service";
import { PLAN_QUOTA_PRESETS, type AdminPlansPayload } from "./admin-types";

export async function getAdminPlansWorkspace(): Promise<AdminPlansPayload> {
  const [tenantsRes, annRows] = await Promise.all([
    listAdminTenants(),
    pgClient<
      Array<{
        id: string;
        tenantId: string | null;
        title: string;
        message: string;
        severity: AnnouncementItemDto["severity"];
        audience: AnnouncementItemDto["audience"];
        isActive: boolean;
        isDismissible: boolean;
        startsAt: Date | null;
        endsAt: Date | null;
        priorityOrder: number;
        createdAt: Date;
      }>
    >`
      SELECT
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
      FROM system_announcements
      WHERE tenant_id IS NULL
      ORDER BY priority_order DESC, created_at DESC
      LIMIT 40
    `,
  ]);

  return {
    presets: PLAN_QUOTA_PRESETS,
    tenants: tenantsRes.tenants,
    globalAnnouncements: annRows.map((a) => ({
      ...a,
      startsAt: a.startsAt ? a.startsAt.toISOString() : null,
      endsAt: a.endsAt ? a.endsAt.toISOString() : null,
      createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : String(a.createdAt),
    })),
  };
}
