"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from "react";
import { isSidebarTabActive, type SidebarTabItem } from "@/config/sidebar-tabs";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { AppQueryProvider } from "@/lib/client/query-provider";
import { buildTenantThemeVars } from "@/lib/client/tenant-theme-vars";
import type {
  AnnouncementItemDto,
  NotificationSummaryDto,
} from "@/lib/notifications/types";
import { AnnouncementTickerBar } from "@/components/notifications/AnnouncementTickerBar";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { MobileSidebarChrome } from "./MobileSidebarChrome";
import { ShellActions } from "./ShellActions";
import { ShellMediaBadge } from "./ShellMediaBadge";
import { UtilityIcon } from "./SidebarIcons";
import { SidebarNavList } from "./SidebarNavList";

interface AppSidebarShellProps {
  session: HydratedSessionPayload;
  shellTitle: string;
  tabs: readonly SidebarTabItem[];
  initialNotifications?: NotificationSummaryDto;
  initialAnnouncements?: readonly AnnouncementItemDto[];
  children: ReactNode;
}

const EMPTY_NOTIFICATIONS: NotificationSummaryDto = {
  unreadTotal: 0,
  items: [],
};

const COLLAPSE_STORAGE_KEY = "nexapos_sidebar_collapsed";
const COLLAPSE_EVENT = "nexapos:sidebar-collapse";

function subscribeCollapseState(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(COLLAPSE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(COLLAPSE_EVENT, onStoreChange);
  };
}

function getCollapseSnapshot(): boolean {
  return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === "true";
}

function getServerCollapseSnapshot(): boolean {
  return false;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function SidebarIdentityFooter({
  session,
  collapsed,
}: {
  session: HydratedSessionPayload;
  collapsed: boolean;
}): ReactElement {
  const userInitials =
    session.fullName
      .split(" ")
      .slice(0, 2)
      .map((part) => part.slice(0, 1).toUpperCase())
      .join("") || "U";

  return (
    <div className="p-3 border-t border-sidebar-border space-y-3">
      {!collapsed ? (
        <div className="flex items-center gap-2.5">
          <ShellMediaBadge
            mediaKey={session.avatarUrl}
            fallbackText={userInitials}
            alt={session.fullName}
            variant="avatar"
            className="w-8 h-8"
          />
          <div className="min-w-0">
            <p className="text-xs font-medium text-sidebar-foreground truncate">
              {session.fullName}
            </p>
            <p className="text-[11px] font-mono text-sidebar-muted truncate">
              {session.roleType}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex justify-center">
          <ShellMediaBadge
            mediaKey={session.avatarUrl}
            fallbackText={userInitials}
            alt={session.fullName}
            title={`${session.fullName} (${session.roleType})`}
            variant="avatar"
            className="w-8 h-8"
          />
        </div>
      )}

      <ShellActions
        activeTenantId={session.activeTenantId}
        availableTenants={session.availableTenants}
        compact
        collapsed={collapsed}
      />
    </div>
  );
}

export function AppSidebarShell({
  session,
  shellTitle,
  tabs,
  initialNotifications = EMPTY_NOTIFICATIONS,
  initialAnnouncements = [],
  children,
}: AppSidebarShellProps): ReactElement {
  const pathname = usePathname();
  const router = useRouter();
  const isCollapsed = useSyncExternalStore(
    subscribeCollapseState,
    getCollapseSnapshot,
    getServerCollapseSnapshot
  );
  const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);

  const handleGlobalKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape" && isMobileOpen) {
      setIsMobileOpen(false);
      return;
    }

    if (
      pathname.startsWith("/company/pos") ||
      pathname.startsWith("/company/sales") ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      isEditableTarget(event.target)
    ) {
      return;
    }

    const match = tabs.find((tab) => tab.shortcutKey === event.key);
    if (match && match.href !== pathname) {
      event.preventDefault();
      router.push(match.href);
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  function toggleCollapse(): void {
    const next = !isCollapsed;
    window.localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
    window.dispatchEvent(new Event(COLLAPSE_EVENT));
  }

  const themeVars = buildTenantThemeVars(
    session.brandConfig.themePrimaryHex,
    session.brandConfig.themeSecondaryHex
  );

  const brandName = session.brandConfig.displayBrandName;
  const brandLogoUrl =
    session.brandConfig.primaryLogoUrl ?? session.brandConfig.secondaryLogoUrl ?? null;
  const brandInitial = brandName.slice(0, 1).toUpperCase();
  const activeTab =
    tabs.find((tab) => isSidebarTabActive(pathname, tab.href)) ?? tabs[0];
  const contextLabel = session.activeBranchName ?? session.activeTenantSlug;

  return (
    <AppQueryProvider tenantId={session.activeTenantId}>
      <div
        style={themeVars}
        className="h-dvh flex flex-col overflow-hidden bg-background text-foreground"
      >
      <div className="shrink-0 bg-card pt-safe md:pt-0">
        <AnnouncementTickerBar
          announcements={initialAnnouncements}
          manageHref={
            session.permissions.includes("notifications.manage_announcements")
              ? "/company/settings?tab=ANNOUNCEMENTS"
              : null
          }
        />
      </div>

      <div className="flex-1 min-h-0 flex flex-col md:flex-row min-w-0">
        <MobileSidebarChrome
          brandName={brandName}
          brandLogoUrl={brandLogoUrl}
          brandInitial={brandInitial}
          contextLabel={contextLabel}
          shellTitle={shellTitle}
          activeLabel={activeTab?.label ?? shellTitle}
          tabs={tabs}
          pathname={pathname}
          isOpen={isMobileOpen}
          onOpen={() => setIsMobileOpen(true)}
          onClose={() => setIsMobileOpen(false)}
          headerActionsSlot={
            <NotificationBell
              initialSummary={initialNotifications}
              scopeKey={`${session.activeTenantId}:${session.userId}`}
            />
          }
          footerSlot={
            <SidebarIdentityFooter session={session} collapsed={false} />
          }
        />

        <aside
          className={`hidden md:flex h-full min-h-0 flex-col shrink-0 border-e border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-150 ${
            isCollapsed ? "w-[68px]" : "w-[252px]"
          }`}
        >
          <div className="p-3 border-b border-sidebar-border flex items-center justify-between gap-2 min-h-[60px]">
            <div className="flex items-center gap-2.5 min-w-0 mx-auto md:mx-0">
              <ShellMediaBadge
                mediaKey={brandLogoUrl}
                fallbackText={brandInitial}
                alt={brandName}
                title={brandName}
                variant="brand"
                className="w-8 h-8 rounded-sm"
              />
              {!isCollapsed ? (
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{brandName}</p>
                  <p className="text-[11px] text-sidebar-muted truncate">
                    {session.activeBranchName ?? shellTitle}
                  </p>
                </div>
              ) : null}
            </div>

            {!isCollapsed ? (
              <button
                type="button"
                aria-label="Collapse sidebar"
                aria-expanded
                onClick={toggleCollapse}
                className="w-7 h-7 rounded-xs shrink-0 flex items-center justify-center border border-sidebar-border bg-sidebar-accent text-sidebar-muted hover:text-sidebar-foreground cursor-pointer transition-colors"
              >
                <UtilityIcon kind="collapse" />
              </button>
            ) : null}
          </div>

          {isCollapsed ? (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                aria-label="Expand sidebar"
                aria-expanded={false}
                onClick={toggleCollapse}
                className="w-11 h-8 rounded-xs flex items-center justify-center border border-sidebar-border bg-sidebar-accent text-sidebar-muted hover:text-sidebar-foreground cursor-pointer transition-colors"
              >
                <UtilityIcon kind="expand" />
              </button>
            </div>
          ) : null}

          <SidebarNavList
            shellTitle={shellTitle}
            tabs={tabs}
            pathname={pathname}
            collapsed={isCollapsed}
          />

          <SidebarIdentityFooter session={session} collapsed={isCollapsed} />
        </aside>

        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          <div className="hidden md:flex shrink-0 relative z-30 items-center justify-between px-6 py-2.5 border-b border-border bg-card">
            <p className="text-xs font-medium text-muted-foreground">
              {shellTitle} ·{" "}
              <span className="text-foreground font-semibold">
                {activeTab?.label ?? shellTitle}
              </span>
            </p>
            <NotificationBell
              initialSummary={initialNotifications}
              scopeKey={`${session.activeTenantId}:${session.userId}`}
            />
          </div>

          <main className="flex-1 min-h-0 min-w-0 overflow-y-auto p-3 sm:p-6">
            {children}
          </main>
        </div>
      </div>
    </div>
    </AppQueryProvider>
  );
}
