import { redirect } from "next/navigation";
import type { ReactElement, ReactNode } from "react";
import { AppSidebarShell } from "@/components/shell/AppSidebarShell";
import {
  COMPANY_SIDEBAR_TABS,
  filterVisibleSidebarTabs,
} from "@/config/sidebar-tabs";
import { requirePageSession } from "@/lib/auth/page-guard";
import {
  getActiveAnnouncementsForSession,
  getNotificationsForSession,
} from "@/lib/notifications/queries";

export default async function CompanyLayout({
  children,
}: {
  children: ReactNode;
}): Promise<ReactElement> {
  const session = await requirePageSession();
  const visibleTabs = filterVisibleSidebarTabs(
    COMPANY_SIDEBAR_TABS,
    session.permissions,
    {
      enablePosCounter: session.brandConfig.enablePosCounter,
      enableOrderTakerSfa: session.brandConfig.enableOrderTakerSfa,
      enableB2bRetailerPortal: session.brandConfig.enableB2bRetailerPortal,
      enableB2cEndUserPortal: session.brandConfig.enableB2cEndUserPortal,
    }
  );

  if (visibleTabs.length === 0) {
    const fallback =
      session.homeRoute && !session.homeRoute.startsWith("/company")
        ? session.homeRoute
        : "/unauthorized";
    redirect(fallback);
  }

  const [initialNotifications, initialAnnouncements] = await Promise.all([
    getNotificationsForSession(session),
    getActiveAnnouncementsForSession(session),
  ]);

  return (
    <AppSidebarShell
      session={session}
      shellTitle="Company Workspace"
      tabs={visibleTabs}
      initialNotifications={initialNotifications}
      initialAnnouncements={initialAnnouncements}
    >
      {children}
    </AppSidebarShell>
  );
}
