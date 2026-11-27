import type { ReactElement, ReactNode } from "react";
import { isSidebarTabActive, type SidebarTabItem } from "@/config/sidebar-tabs";
import { IntentPrefetchLink } from "./IntentPrefetchLink";
import { SidebarNavIcon, UtilityIcon } from "./SidebarIcons";
import { SidebarNavList } from "./SidebarNavList";

interface MobileSidebarChromeProps {
  brandName: string;
  brandInitial: string;
  contextLabel: string;
  shellTitle: string;
  activeLabel: string;
  tabs: readonly SidebarTabItem[];
  pathname: string;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  headerActionsSlot: ReactNode;
  footerSlot: ReactNode;
}

export function MobileSidebarChrome({
  brandName,
  brandInitial,
  contextLabel,
  shellTitle,
  activeLabel,
  tabs,
  pathname,
  isOpen,
  onOpen,
  onClose,
  headerActionsSlot,
  footerSlot,
}: MobileSidebarChromeProps): ReactElement {
  const primaryTabs = tabs.slice(0, 4);
  const hasMore = tabs.length > 4;

  return (
    <>
      <header className="md:hidden shrink-0 relative z-30 flex items-center justify-between gap-2 px-4 py-2.5 border-b border-border bg-card">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-sm shrink-0 bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs">
            {brandInitial}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">
              {brandName}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {activeLabel}
            </p>
          </div>
        </div>

        <div className="shrink-0">{headerActionsSlot}</div>
      </header>

      {isOpen ? (
        <div className="md:hidden fixed inset-0 z-50 flex items-end sm:items-stretch">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onClose}
            className="fixed inset-0 bg-foreground/35 cursor-pointer"
          />
          <aside className="relative z-10 w-full sm:w-72 max-h-[82vh] sm:max-h-none sm:h-full flex flex-col border-t sm:border-t-0 sm:border-e border-sidebar-border bg-sidebar text-sidebar-foreground rounded-t-md sm:rounded-none">
            <div className="p-3.5 border-b border-sidebar-border flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{brandName}</p>
                <p className="text-[11px] text-sidebar-muted truncate">
                  {shellTitle} · {contextLabel}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={onClose}
                className="w-9 h-9 rounded-sm flex items-center justify-center border border-sidebar-border bg-sidebar-accent text-sidebar-foreground cursor-pointer"
              >
                <UtilityIcon kind="close" />
              </button>
            </div>

            <SidebarNavList
              shellTitle={shellTitle}
              tabs={tabs}
              pathname={pathname}
              collapsed={false}
              onNavigate={onClose}
            />
            {footerSlot}
          </aside>
        </div>
      ) : null}

      <nav
        aria-label="Mobile navigation"
        className="md:hidden order-last shrink-0 relative z-20 border-t border-border bg-card flex items-stretch"
      >
        {primaryTabs.map((tab) => {
          const isActive = isSidebarTabActive(pathname, tab.href);
          return (
            <IntentPrefetchLink
              key={tab.href}
              href={tab.href}
              className={`flex-1 min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                isActive ? "text-primary" : "text-muted-foreground"
              }`}
            >
              <SidebarNavIcon name={tab.icon} className="w-4 h-4" />
              <span className="truncate max-w-[68px]">{tab.mobileLabel}</span>
            </IntentPrefetchLink>
          );
        })}

        {hasMore ? (
          <button
            type="button"
            onClick={onOpen}
            className="flex-1 min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground cursor-pointer"
          >
            <UtilityIcon kind="menu" className="w-4 h-4" />
            <span>More</span>
          </button>
        ) : null}
      </nav>
    </>
  );
}
