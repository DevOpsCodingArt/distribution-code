import type { ReactElement } from "react";
import { NotificationCenterView } from "@/components/notifications/NotificationCenterView";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";
import { listNotificationsInboxPage } from "@/lib/notifications/queries";

export default async function AdminNotificationsPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["admin.manage_tenants"],
    "/admin/notifications"
  );
  const initialPage = await listNotificationsInboxPage(session, { limit: 25 });

  return (
    <ModuleSectionFrame
      badge="SAAS PLATFORM · INBOX"
      title="Platform Notifications"
      description="View all system alerts, tenant escalations, and broadcast notifications."
    >
      <NotificationCenterView initialPage={initialPage} />
    </ModuleSectionFrame>
  );
}
