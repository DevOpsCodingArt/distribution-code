import { Suspense, type ReactElement } from "react";
import { SettingsWorkspaceShell, type SettingsTab } from "@/components/company/settings/SettingsWorkspaceShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getSettingsWorkspaceData } from "@/lib/company/admin/settings-queries";
import {
  listAnnouncementRecipientCandidates,
  listTenantAnnouncements,
} from "@/lib/notifications/queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

function resolveSettingsTab(
  raw: string | undefined,
  canWhiteLabel: boolean,
  canManageAnnouncements: boolean
): SettingsTab {
  const upper = raw?.toUpperCase();
  if (upper === "ANNOUNCEMENTS" && canManageAnnouncements) return "ANNOUNCEMENTS";
  if ((upper === "COMPANY" || upper === "BRANDING") && canWhiteLabel) return upper;
  return "PROFILE";
}

async function SettingsWorkspaceData({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}): Promise<ReactElement> {
  const path = "/company/settings";
  const { initialData, initialTab, initialAnnouncements, initialRecipients } =
    await profileSsrPage(path, async () => {
      const [session, sp] = await Promise.all([
        requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path),
        searchParams,
      ]);
      const canWhiteLabel =
        session.roleType === "OWNER_CEO" ||
        session.isPlatformSuperAdmin ||
        session.permissions.includes("settings.white_label");
      const canManageAnnouncements = session.permissions.includes(
        "notifications.manage_announcements"
      );
      const tab = resolveSettingsTab(sp.tab, canWhiteLabel, canManageAnnouncements);

      const [settings, announcements, recipients] = await Promise.all([
        getSettingsWorkspaceData(session, {
          tab: tab === "COMPANY" || tab === "BRANDING" ? tab : "PROFILE",
        }),
        tab === "ANNOUNCEMENTS" ? listTenantAnnouncements(session) : Promise.resolve([]),
        tab === "ANNOUNCEMENTS"
          ? listAnnouncementRecipientCandidates(session)
          : Promise.resolve([]),
      ]);

      return {
        initialData: settings,
        initialTab: tab,
        initialAnnouncements: announcements,
        initialRecipients: recipients,
      };
    });

  return (
    <SettingsWorkspaceShell
      initialData={initialData}
      initialTab={initialTab}
      initialAnnouncements={initialAnnouncements}
      initialRecipients={initialRecipients}
    />
  );
}

export default function CompanySettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <SettingsWorkspaceData searchParams={searchParams} />
    </Suspense>
  );
}
