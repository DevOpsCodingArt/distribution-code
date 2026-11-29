import type { ReactElement } from "react";
import { NotificationCenterView } from "@/components/notifications/NotificationCenterView";
import { requirePageSession } from "@/lib/auth/page-guard";
import { listNotificationsInboxPage } from "@/lib/notifications/queries";

export default async function PortalNotificationsPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["portal.b2b_order", "portal.b2c_shop"],
    "/portal/notifications"
  );
  const initialPage = await listNotificationsInboxPage(session, { limit: 25 });

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
          My Notifications
        </h1>
        <p className="text-xs text-muted-foreground">
          Track order confirmations, dispatch updates, credit notices, and claim decisions.
        </p>
      </div>
      <NotificationCenterView initialPage={initialPage} />
    </section>
  );
}
