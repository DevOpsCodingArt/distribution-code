import type { ReactElement } from "react";
import { isSidebarTabActive, type SidebarTabItem } from "@/config/sidebar-tabs";
import { IntentPrefetchLink } from "./IntentPrefetchLink";
import { SidebarNavIcon } from "./SidebarIcons";

interface SidebarNavListProps {
  shellTitle: string;
  tabs: readonly SidebarTabItem[];
  pathname: string;
  collapsed: boolean;
  mobileSheet?: boolean;
  onNavigate?: () => void;
}

export function SidebarNavList({
  shellTitle,
  tabs,
  pathname,
  collapsed,
  mobileSheet = false,
  onNavigate,
}: SidebarNavListProps): ReactElement {
  return (
    <nav
      aria-label={shellTitle}
      className={`flex-1 min-h-0 overflow-y-auto ${
        mobileSheet ? "px-3 py-3 space-y-1.5" : "px-2 py-3 space-y-1"
      }`}
    >
      {tabs.map((tab, index) => {
        const isActive = isSidebarTabActive(pathname, tab.href);
        const prevSection = index > 0 ? tabs[index - 1]?.section : undefined;
        const showSection =
          !collapsed && Boolean(tab.section) && tab.section !== prevSection;
        const linkStyle = isActive
          ? "bg-primary text-primary-foreground"
          : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
        const sizeCls = collapsed
          ? "justify-center w-11 h-10 mx-auto rounded-sm text-xs"
          : mobileSheet
            ? "min-h-12 px-3.5 py-2.5 rounded-xl text-sm"
            : "px-3 py-2 rounded-sm text-xs";

        return (
          <div key={tab.href}>
            {showSection ? (
              <p
                className={`px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-muted ${
                  index === 0 ? "pt-0.5" : "pt-3"
                }`}
              >
                {tab.section}
              </p>
            ) : null}
            <IntentPrefetchLink
              href={tab.href}
              onClick={onNavigate}
              title={collapsed ? tab.label : undefined}
              className={`group flex items-center ${sizeCls} font-medium transition-colors ${linkStyle}`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <SidebarNavIcon
                  name={tab.icon}
                  className={mobileSheet ? "w-5 h-5 shrink-0" : "w-4 h-4 shrink-0"}
                />
                {!collapsed ? <span className="truncate">{tab.label}</span> : null}
              </span>
            </IntentPrefetchLink>
          </div>
        );
      })}
    </nav>
  );
}
