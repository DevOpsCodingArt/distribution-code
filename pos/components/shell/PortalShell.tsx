import type { CSSProperties, ReactElement, ReactNode } from "react";
import {
  PORTAL_NAV_TABS,
  filterVisibleSidebarTabs,
} from "@/config/sidebar-tabs";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import type {
  AnnouncementItemDto,
  NotificationSummaryDto,
} from "@/lib/notifications/types";
import { AnnouncementTickerBar } from "@/components/notifications/AnnouncementTickerBar";
import { PortalNavChrome } from "./PortalNavChrome";

interface PortalShellProps {
  session: HydratedSessionPayload;
  showNav?: boolean;
  initialNotifications?: NotificationSummaryDto;
  initialAnnouncements?: readonly AnnouncementItemDto[];
  children: ReactNode;
}

/**
 * Clean sidebar-free shell for external B2B/B2C Customer Portal (`/portal`).
 */
export function PortalShell({
  session,
  showNav = true,
  initialNotifications = { unreadTotal: 0, items: [] },
  initialAnnouncements = [],
  children,
}: PortalShellProps): ReactElement {
  const themeVars = {
    "--primary": session.brandConfig.themePrimaryHex,
    "--primary-hover": session.brandConfig.themePrimaryHex,
    "--ring": session.brandConfig.themePrimaryHex,
    "--secondary": session.brandConfig.themeSecondaryHex,
  } as CSSProperties;

  const visibleTabs = showNav
    ? filterVisibleSidebarTabs(PORTAL_NAV_TABS, session.permissions)
    : [];

  return (
    <div
      style={themeVars}
      className="h-dvh flex flex-col overflow-hidden bg-background text-foreground"
    >
      <div className="shrink-0">
        <AnnouncementTickerBar announcements={initialAnnouncements} />
      </div>

      <PortalNavChrome
        session={session}
        tabs={visibleTabs}
        initialNotifications={initialNotifications}
        showBell={showNav}
      />

      <main className="flex-1 min-h-0 w-full overflow-y-auto">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6">
          {children}
        </div>
      </main>
    </div>
  );
}
