import type { ReactElement, ReactNode } from "react";
import {
  isSidebarTabActive,
  splitMobileSidebarTabs,
  type SidebarTabItem,
} from "@/config/sidebar-tabs";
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
  const { primaryTabs, secondaryTabs } = splitMobileSidebarTabs(tabs);
  const hasMore = secondaryTabs.length > 0;
  const isSecondaryActive = secondaryTabs.some((tab) =>
    isSidebarTabActive(pathname, tab.href)
  );
  const isMoreHighlighted = isOpen || isSecondaryActive;

  return (
    <>
      <header className="md:hidden shrink-0 relative z-30 min-h-[52px] flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border bg-card">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-lg shrink-0 bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs">
            {brandInitial}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">
                {brandName}
              </p>
              <span
                title={contextLabel}
                aria-label={`Active branch: ${contextLabel}`}
                className="h-2 w-2 shrink-0 rounded-full bg-success"
              />
            </div>
            <p className="text-[11px] text-muted-foreground truncate">
              {activeLabel}
            </p>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          {headerActionsSlot}
          <button
            type="button"
            aria-label="Open workspace menu"
            onClick={onOpen}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
              isMoreHighlighted
                ? "border-primary bg-primary-subtle text-primary"
                : "border-border bg-card-subtle text-foreground hover:bg-muted"
            }`}
          >
            <UtilityIcon kind="menu" className="w-4 h-4" />
          </button>
        </div>
      </header>

      {isOpen ? (
        <div className="md:hidden fixed inset-0 z-50 flex items-end">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onClose}
            className="fixed inset-0 bg-foreground/40 cursor-pointer"
          />
          <aside className="relative z-10 w-full max-h-[88dvh] flex flex-col border-t border-sidebar-border bg-sidebar text-sidebar-foreground rounded-t-2xl pb-safe shadow-2xl">
            <div className="px-4 py-3 border-b border-sidebar-border flex items-center justify-between gap-2">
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
                className="min-h-11 min-w-11 rounded-xl flex items-center justify-center border border-sidebar-border bg-sidebar-accent text-sidebar-foreground cursor-pointer"
              >
                <UtilityIcon kind="close" />
              </button>
            </div>

            {secondaryTabs.length > 0 ? (
              <SidebarNavList
                shellTitle={shellTitle}
                tabs={secondaryTabs}
                pathname={pathname}
                collapsed={false}
                mobileSheet
                onNavigate={onClose}
              />
            ) : null}
            {footerSlot}
          </aside>
        </div>
      ) : null}

      <nav
        aria-label="Mobile navigation"
        className="md:hidden order-last shrink-0 relative z-20 border-t border-border bg-card pb-safe flex items-stretch px-1"
      >
        {primaryTabs.map((tab) => {
          const isActive = isSidebarTabActive(pathname, tab.href);
          return (
            <IntentPrefetchLink
              key={tab.href}
              href={tab.href}
              className={`flex-1 min-h-[56px] min-w-11 flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
                isActive ? "font-semibold text-primary" : "font-medium text-muted-foreground"
              }`}
            >
              <span
                className={`inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                  isActive ? "bg-primary-subtle text-primary" : ""
                }`}
              >
                <SidebarNavIcon name={tab.icon} className="w-4 h-4" />
              </span>
              <span className="truncate max-w-[68px]">{tab.mobileLabel}</span>
            </IntentPrefetchLink>
          );
        })}

        {hasMore ? (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={onOpen}
            className={`flex-1 min-h-[56px] min-w-11 flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors cursor-pointer ${
              isMoreHighlighted ? "font-semibold text-primary" : "font-medium text-muted-foreground"
            }`}
          >
            <span
              className={`inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                isMoreHighlighted ? "bg-primary-subtle text-primary" : ""
              }`}
            >
              <UtilityIcon kind="menu" className="w-4 h-4" />
            </span>
            <span>More</span>
          </button>
        ) : null}
      </nav>
    </>
  );
}
