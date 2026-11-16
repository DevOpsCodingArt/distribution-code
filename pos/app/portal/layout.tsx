import type { ReactElement, ReactNode } from "react";
import { PortalShell } from "@/components/shell/PortalShell";
import { requirePageSession } from "@/lib/auth/page-guard";
import {
  getActiveAnnouncementsForSession,
  getNotificationsForSession,
} from "@/lib/notifications/queries";

export default async function PortalLayout({
  children,
}: {
  children: ReactNode;
}): Promise<ReactElement> {
  const session = await requirePageSession(
    ["portal.b2b_order", "portal.b2c_shop"],
    "/portal"
  );

  const [initialNotifications, initialAnnouncements] = await Promise.all([
    getNotificationsForSession(session),
    getActiveAnnouncementsForSession(session),
  ]);

  return (
    <PortalShell
      session={session}
      initialNotifications={initialNotifications}
      initialAnnouncements={initialAnnouncements}
    >
      {children}
    </PortalShell>
  );
}
