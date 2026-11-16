import type { ReactElement } from "react";
import { NotificationCenterView } from "@/components/notifications/NotificationCenterView";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { COMPANY_STAFF_ACCESS_PERMISSIONS } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { listNotificationsInboxPage } from "@/lib/notifications/queries";

export default async function CompanyNotificationsPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    COMPANY_STAFF_ACCESS_PERMISSIONS,
    "/company/notifications"
  );
  const initialPage = await listNotificationsInboxPage(session, { limit: 25 });

  return (
    <ModuleSectionFrame
      badge="COMPANY · NOTIFICATIONS INBOX"
      title="All Notifications"
      description="Inspect all order events, customer chat threads, credit alerts, claims, and warehouse warnings."
    >
      <NotificationCenterView initialPage={initialPage} />
    </ModuleSectionFrame>
  );
}
