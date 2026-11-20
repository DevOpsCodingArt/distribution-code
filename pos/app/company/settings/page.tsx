import type { ReactElement } from "react";
import { SettingsWorkspaceShell } from "@/components/company/settings/SettingsWorkspaceShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getSettingsWorkspaceData } from "@/lib/company/admin/settings-queries";
import { listTenantAnnouncements } from "@/lib/notifications/queries";

export default async function CompanySettingsPage(): Promise<ReactElement> {
  const path = "/company/settings";
  const session = await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);
  const canAnnouncements = session.permissions.includes("notifications.manage_announcements");

  const [initialData, initialAnnouncements] = await Promise.all([
    getSettingsWorkspaceData(session),
    canAnnouncements ? listTenantAnnouncements(session) : Promise.resolve([]),
  ]);

  return <SettingsWorkspaceShell initialData={initialData} initialAnnouncements={initialAnnouncements} />;
}
