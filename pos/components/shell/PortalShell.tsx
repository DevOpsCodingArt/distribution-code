import type { ReactElement, ReactNode } from "react";
import {
  PORTAL_NAV_TABS,
  filterVisibleSidebarTabs,
} from "@/config/sidebar-tabs";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { AppQueryProvider } from "@/lib/client/query-provider";
import { buildTenantThemeVars } from "@/lib/client/tenant-theme-vars";
import type {
  AnnouncementItemDto,
  NotificationSummaryDto,
} from "@/lib/notifications/types";
import { AnnouncementTickerBar } from "@/components/notifications/AnnouncementTickerBar";
import { AppUpdateBanner } from "./AppUpdateBanner";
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
  const themeVars = buildTenantThemeVars(
    session.brandConfig.themePrimaryHex,
    session.brandConfig.themeSecondaryHex
  );

  const isPortalChannelDisabled =
    (session.roleType === "B2B_RETAILER_BUYER" && !session.brandConfig.enableB2bRetailerPortal) ||
    (session.roleType === "B2C_END_USER_BUYER" && !session.brandConfig.enableB2cEndUserPortal);

  const visibleTabs =
    showNav && !isPortalChannelDisabled
      ? filterVisibleSidebarTabs(PORTAL_NAV_TABS, session.permissions)
      : [];

  return (
    <AppQueryProvider tenantId={session.activeTenantId}>
      <div
        style={themeVars}
        className="h-dvh flex flex-col overflow-hidden bg-background text-foreground"
      >
        <div className="shrink-0">
          <AppUpdateBanner />
          <AnnouncementTickerBar announcements={initialAnnouncements} />
        </div>

        <PortalNavChrome
          session={session}
          tabs={visibleTabs}
          initialNotifications={initialNotifications}
          showBell={showNav && !isPortalChannelDisabled}
        />

        <main className="flex-1 min-h-0 w-full overflow-y-auto">
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6">
            {isPortalChannelDisabled ? (
              <div className="rounded-2xl border border-warning-border bg-warning-subtle p-6 text-center space-y-2">
                <h2 className="text-base font-bold text-foreground">Customer Portal Disabled</h2>
                <p className="text-xs text-muted-foreground">
                  This self-service portal channel is currently disabled in your distributor&apos;s Organization Settings.
                </p>
              </div>
            ) : (
              children
            )}
          </div>
        </main>
      </div>
    </AppQueryProvider>
  );
}
