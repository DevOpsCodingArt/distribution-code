import type { ReactElement, ReactNode } from "react";
import { AppSidebarShell } from "@/components/shell/AppSidebarShell";
import {
  ADMIN_SIDEBAR_TABS,
  filterVisibleSidebarTabs,
} from "@/config/sidebar-tabs";
import { requirePageSession } from "@/lib/auth/page-guard";
import {
  getActiveAnnouncementsForSession,
  getNotificationsForSession,
} from "@/lib/notifications/queries";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}): Promise<ReactElement> {
  const session = await requirePageSession(["admin.manage_tenants"], "/admin");
  const visibleTabs = filterVisibleSidebarTabs(
    ADMIN_SIDEBAR_TABS,
    session.permissions
  );
  const [initialNotifications, initialAnnouncements] = await Promise.all([
    getNotificationsForSession(session),
    getActiveAnnouncementsForSession(session),
  ]);

  return (
    <AppSidebarShell
      session={session}
      shellTitle="SaaS Platform"
      tabs={visibleTabs}
      initialNotifications={initialNotifications}
      initialAnnouncements={initialAnnouncements}
    >
      {children}
    </AppSidebarShell>
  );
}
