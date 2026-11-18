import type { ReactElement } from "react";
import { AnnouncementManager } from "@/components/notifications/AnnouncementManager";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { listTenantAnnouncements } from "@/lib/notifications/queries";

export default async function CompanySettingsPage(): Promise<ReactElement> {
  const path = "/company/settings";
  const session = await requirePageSession(
    getRoutePermissionByPath(path)?.requiredPermissions,
    path
  );

  const canWhiteLabel = session.permissions.includes("settings.white_label");
  const canAnnouncements = session.permissions.includes(
    "notifications.manage_announcements"
  );

  const managedAnnouncements = canAnnouncements
    ? await listTenantAnnouncements(session)
    : [];

  const subViews = [
    "My Profile & Password",
    ...(canWhiteLabel
      ? ["Company Profile & Branches", "White-Label Branding & System Rules"]
      : []),
    ...(canAnnouncements ? ["Scrolling Ticker Announcements"] : []),
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · ACCOUNT SETTINGS"
      title="Account & Organization Settings"
      description="Manage personal profile & password security, company branches, white-label branding, and system rules."
      subViews={subViews}
    >
      {canAnnouncements ? (
        <AnnouncementManager initialAnnouncements={managedAnnouncements} />
      ) : null}
    </ModuleSectionFrame>
  );
}
