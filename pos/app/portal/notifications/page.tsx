import type { ReactElement } from "react";
import { NotificationCenterView } from "@/components/notifications/NotificationCenterView";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";
import { listNotificationsInboxPage } from "@/lib/notifications/queries";

export default async function PortalNotificationsPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["portal.b2b_order", "portal.b2c_shop"],
    "/portal/notifications"
  );
  const initialPage = await listNotificationsInboxPage(session, { limit: 25 });

  return (
    <ModuleSectionFrame
      badge="PORTAL · MY NOTIFICATIONS"
      title="All Notifications"
      description="Track order confirmations, dispatch updates, credit notices, claims, and replies."
    >
      <NotificationCenterView initialPage={initialPage} />
    </ModuleSectionFrame>
  );
}
