"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react";
import type { SidebarTabItem } from "@/config/sidebar-tabs";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { ShellActions } from "./ShellActions";

interface AppSidebarShellProps {
  session: HydratedSessionPayload;
  shellTitle: string;
  tabs: readonly SidebarTabItem[];
  children: ReactNode;
}

export function AppSidebarShell({
  session,
  shellTitle,
  tabs,
  children,
}: AppSidebarShellProps): ReactElement {
  const pathname = usePathname();
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);

  const isRtl = session.preferredLocale === "ur";
  const themeVars = {
    "--primary": session.brandConfig.themePrimaryHex,
    "--primary-hover": session.brandConfig.themePrimaryHex,
    "--ring": session.brandConfig.themePrimaryHex,
    "--secondary": session.brandConfig.themeSecondaryHex,
  } as CSSProperties;

  function renderNavLinks(collapsed: boolean): ReactNode {
    return (
      <nav aria-label={shellTitle} className="flex-1 overflow-y-auto p-2 space-y-1">
        {tabs.map((tab) => {
          const isActive = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              onClick={() => setIsMobileOpen(false)}
              title={collapsed ? tab.label : undefined}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-sm text-xs font-medium transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              }`}
            >
              <span className="truncate">
                {collapsed ? tab.label.slice(0, 2).toUpperCase() : tab.label}
              </span>
              {!collapsed ? (
                <kbd className="px-1.5 py-0.5 rounded-xs text-[10px] font-mono border border-sidebar-border bg-sidebar-accent text-sidebar-muted">
                  {tab.shortcutKey}
                </kbd>
              ) : null}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      style={themeVars}
      className="min-h-screen flex flex-col lg:flex-row bg-background text-foreground"
    >
      {/* Mobile top bar */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-border bg-card">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsMobileOpen((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-sm text-xs font-medium border border-border bg-card-subtle text-foreground cursor-pointer"
          >
            {isMobileOpen ? "Close" : "Menu"}
          </button>
          <span className="text-sm font-semibold text-foreground">
            {session.brandConfig.displayBrandName}
          </span>
        </div>
        <span className="text-xs font-mono text-muted-foreground">
          {session.roleType}
        </span>
      </header>

      {/* Mobile drawer */}
      {isMobileOpen ? (
        <div className="lg:hidden border-b border-sidebar-border bg-sidebar text-sidebar-foreground flex flex-col">
          {renderNavLinks(false)}
          <div className="p-3 border-t border-sidebar-border">
            <ShellActions
              activeTenantId={session.activeTenantId}
              availableTenants={session.availableTenants}
              compact
            />
          </div>
        </div>
      ) : null}

      {/* Desktop persistent RBAC sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-e border-sidebar-border bg-sidebar text-sidebar-foreground transition-all ${
          isCollapsed ? "w-16" : "w-60"
        }`}
      >
        <div className="p-3 border-b border-sidebar-border flex items-center justify-between gap-2">
          {!isCollapsed ? (
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">
                {session.brandConfig.displayBrandName}
              </p>
              <p className="text-[11px] text-sidebar-muted truncate">
                {shellTitle} · {session.activeBranchName ?? session.activeTenantSlug}
              </p>
            </div>
          ) : (
            <span className="w-8 h-8 rounded-sm bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs">
              {session.brandConfig.displayBrandName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <button
            type="button"
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="px-2 py-1 rounded-xs text-[11px] border border-sidebar-border bg-sidebar-accent text-sidebar-foreground cursor-pointer"
          >
            {isCollapsed ? "»" : "«"}
          </button>
        </div>

        {renderNavLinks(isCollapsed)}

        <div className="p-3 border-t border-sidebar-border space-y-2">
          {!isCollapsed ? (
            <div>
              <p className="text-xs font-medium truncate">{session.fullName}</p>
              <p className="text-[11px] font-mono text-sidebar-muted truncate">
                {session.roleType} · {session.orderScope}
              </p>
            </div>
          ) : null}
          <ShellActions
            activeTenantId={session.activeTenantId}
            availableTenants={session.availableTenants}
            compact
          />
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 sm:p-6">{children}</main>
    </div>
  );
}
