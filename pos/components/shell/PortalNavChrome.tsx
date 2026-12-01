"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactElement } from "react";
import { PORTAL_CART_EVENT } from "@/components/portal/portal-api";
import type { SidebarTabItem } from "@/config/sidebar-tabs";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import type { NotificationSummaryDto } from "@/lib/notifications/types";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { ShellActions } from "./ShellActions";
import { ShellMediaBadge } from "./ShellMediaBadge";
import { SidebarNavIcon } from "./SidebarIcons";

interface PortalNavChromeProps {
  session: HydratedSessionPayload;
  tabs: readonly SidebarTabItem[];
  initialNotifications?: NotificationSummaryDto;
  showBell?: boolean;
}

/**
 * Responsive Customer Navigation Chrome (`/portal`):
 * - Desktop & Tablet (>= md): horizontal top bar links (zero sidebar)
 * - Mobile (< md): slim top header + thumb-friendly bottom navigation bar
 */
export function PortalNavChrome({
  session,
  tabs,
  initialNotifications = { unreadTotal: 0, items: [] },
  showBell = true,
}: PortalNavChromeProps): ReactElement {
  const pathname = usePathname();
  const [cartBadge, setCartBadge] = useState(0);

  useEffect(() => {
    const onCount = (ev: Event): void => {
      const detail = (ev as CustomEvent<number>).detail;
      if (typeof detail === "number" && Number.isFinite(detail)) {
        setCartBadge(Math.max(0, detail));
      }
    };
    window.addEventListener(PORTAL_CART_EVENT, onCount);
    return () => window.removeEventListener(PORTAL_CART_EVENT, onCount);
  }, []);
  const brandName = session.brandConfig.displayBrandName;
  const brandLogoUrl =
    session.brandConfig.primaryLogoUrl ?? session.brandConfig.secondaryLogoUrl ?? null;
  const brandInitial = brandName.slice(0, 1).toUpperCase();
  const userInitials =
    session.fullName
      .split(" ")
      .slice(0, 2)
      .map((part) => part.slice(0, 1).toUpperCase())
      .join("") || "U";
  const modeLabel =
    session.roleType === "B2C_END_USER_BUYER"
      ? "Shopfront (MRP)"
      : "B2B Buyer (Self Only)";

  const mobileBottomTabs = tabs.slice(0, 4);
  const accountTab = tabs.find((tab) => tab.href === "/portal/account");
  const showMobileAccountHeaderIcon = tabs.length > 4 && Boolean(accountTab);

  return (
    <>
      <header className="shrink-0 relative z-30 border-b border-border bg-surface-header/95 backdrop-blur-xs shadow-card pt-safe">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-[52px] md:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-6 min-w-0">
            <Link href="/portal" className="flex items-center gap-3 min-w-0">
              <ShellMediaBadge
                mediaKey={brandLogoUrl}
                fallbackText={brandInitial}
                alt={brandName}
                variant="brand"
                className="w-8 h-8 rounded-sm"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">
                  {brandName}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {session.fullName} · {modeLabel}
                </p>
              </div>
            </Link>

            {tabs.length > 0 ? (
              <nav
                aria-label="Customer navigation"
                className="hidden md:flex items-center gap-1"
              >
                {tabs.map((tab) => {
                  const isActive = pathname === tab.href;
                  return (
                    <Link
                      key={tab.href}
                      href={tab.href}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition-colors ${
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground/80 hover:bg-card-subtle hover:text-foreground"
                      }`}
                    >
                      <SidebarNavIcon name={tab.icon} className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                      {tab.href === "/portal/cart" && cartBadge > 0 ? (
                        <span className="rounded-full bg-background/20 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                          {cartBadge}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </nav>
            ) : null}
          </div>

          <div className="shrink-0 flex items-center gap-2">
            {showBell ? (
              <NotificationBell
                initialSummary={initialNotifications}
                scopeKey={`${session.activeTenantId}:${session.userId}`}
              />
            ) : null}
            {showMobileAccountHeaderIcon && accountTab ? (
              <Link
                href={accountTab.href}
                aria-label="Account & Claims"
                title="Account & Claims"
                className={`md:hidden inline-flex items-center justify-center min-h-11 min-w-11 rounded-lg border transition-colors ${
                  pathname === accountTab.href
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border bg-card text-foreground hover:bg-card-hover"
                }`}
              >
                {session.avatarUrl ? (
                  <ShellMediaBadge
                    mediaKey={session.avatarUrl}
                    fallbackText={userInitials}
                    alt={session.fullName}
                    variant="avatar"
                    className="w-7 h-7"
                  />
                ) : (
                  <SidebarNavIcon name="account" className="w-4 h-4" />
                )}
              </Link>
            ) : null}
            {session.avatarUrl ? (
              <Link
                href={accountTab?.href ?? "/portal/account"}
                title={session.fullName}
                aria-label={`${session.fullName} account`}
                className="hidden md:inline-flex"
              >
                <ShellMediaBadge
                  mediaKey={session.avatarUrl}
                  fallbackText={userInitials}
                  alt={session.fullName}
                  variant="avatar"
                  className="w-8 h-8"
                />
              </Link>
            ) : null}
            <ShellActions
              activeTenantId={session.activeTenantId}
              availableTenants={session.availableTenants}
            />
          </div>
        </div>
      </header>

      {mobileBottomTabs.length > 0 ? (
        <nav
          aria-label="Mobile customer navigation"
          className="md:hidden order-last shrink-0 relative z-20 border-t border-border bg-surface-header/95 backdrop-blur-xs pb-safe flex items-stretch px-1"
        >
          {mobileBottomTabs.map((tab) => {
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex-1 min-h-[56px] min-w-11 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  isActive ? "text-primary font-semibold" : "text-muted-foreground"
                }`}
              >
                <SidebarNavIcon name={tab.icon} className="w-4 h-4" />
                <span className="truncate max-w-[76px]">{tab.mobileLabel}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}
    </>
  );
}
