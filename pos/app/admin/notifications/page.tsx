import type { ReactElement } from "react";
import { NotificationCenterView } from "@/components/notifications/NotificationCenterView";
import { requireSuperAdminSession } from "@/lib/admin/super-admin-guard";
import { listNotificationsInboxPage } from "@/lib/notifications/queries";

export default async function AdminNotificationsPage(): Promise<ReactElement> {
  const session = await requireSuperAdminSession();
  const initialPage = await listNotificationsInboxPage(session, { limit: 25 });

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
          Platform Notifications
        </h1>
        <p className="text-xs text-muted-foreground">
          Inspect system alerts, tenant escalations, and broadcast notifications.
        </p>
      </div>
      <NotificationCenterView initialPage={initialPage} />
    </section>
  );
}
