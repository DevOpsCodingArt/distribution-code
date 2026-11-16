import type { ReactElement } from "react";
import { AnnouncementManager } from "@/components/notifications/AnnouncementManager";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";
import { listTenantAnnouncements } from "@/lib/notifications/queries";

export default async function CompanySettingsPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["rbac.manage_users", "settings.white_label"],
    "/company/settings"
  );

  const canRbac = session.permissions.includes("rbac.manage_users");
  const canWhiteLabel = session.permissions.includes("settings.white_label");
  const canAnnouncements = session.permissions.includes(
    "notifications.manage_announcements"
  );

  const managedAnnouncements = canAnnouncements
    ? await listTenantAnnouncements(session)
    : [];

  const subViews = [
    ...(canRbac ? ["Staff Accounts", "Permission Groups & Overrides"] : []),
    ...(canWhiteLabel ? ["White-Label Branding", "Feature Toggles"] : []),
    ...(canAnnouncements ? ["Scrolling Ticker Announcements"] : []),
    "Maker-Checker Approvals",
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · TEAM & SETTINGS"
      title="Team, RBAC & White-Label Settings"
      description="Manage distributor staff logins, permission groups, white-label branding, and urgent ticker announcements."
      subViews={subViews}
    >
      {canAnnouncements ? (
        <AnnouncementManager initialAnnouncements={managedAnnouncements} />
      ) : null}
    </ModuleSectionFrame>
  );
}
