import Link from "next/link";
import type { ReactElement } from "react";
import type { SidebarTabItem } from "@/config/sidebar-tabs";
import { SidebarNavIcon } from "./SidebarIcons";

interface SidebarNavListProps {
  shellTitle: string;
  tabs: readonly SidebarTabItem[];
  pathname: string;
  collapsed: boolean;
  onNavigate?: () => void;
}

export function SidebarNavList({
  shellTitle,
  tabs,
  pathname,
  collapsed,
  onNavigate,
}: SidebarNavListProps): ReactElement {
  return (
    <nav
      aria-label={shellTitle}
      className="flex-1 overflow-y-auto px-2 py-3 space-y-1"
    >
      {tabs.map((tab) => {
        const isActive = pathname === tab.href;
        const linkStyle = isActive
          ? "bg-primary text-primary-foreground"
          : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";

        return (
          <Link
            key={tab.href}
            href={tab.href}
            onClick={onNavigate}
            title={collapsed ? `${tab.label} (${tab.shortcutKey})` : undefined}
            className={`group flex items-center ${
              collapsed
                ? "justify-center w-11 h-10 mx-auto"
                : "justify-between px-3 py-2"
            } rounded-sm text-xs font-medium transition-colors ${linkStyle}`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <SidebarNavIcon name={tab.icon} className="w-4 h-4 shrink-0" />
              {!collapsed ? <span className="truncate">{tab.label}</span> : null}
            </span>
            {!collapsed ? (
              <kbd
                className={`hidden xl:inline-block px-1.5 py-0.5 rounded-xs text-[10px] font-mono border ${
                  isActive
                    ? "border-primary-foreground/30 bg-primary-foreground/15 text-primary-foreground"
                    : "border-sidebar-border bg-sidebar-accent text-sidebar-muted"
                }`}
              >
                {tab.shortcutKey}
              </kbd>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
