"use client";

import type { ReactElement } from "react";
import type { NotificationSummaryDto } from "@/lib/notifications/types";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { ThemeSwitcher } from "./ThemeSwitcher";

interface ShellTopBarProps {
  shellTitle: string;
  activeLabel: string;
  contextLabel: string;
  brandName: string;
  initialNotifications: NotificationSummaryDto;
  notificationScopeKey: string;
}

export function ShellTopBar({
  shellTitle,
  activeLabel,
  contextLabel,
  brandName,
  initialNotifications,
  notificationScopeKey,
}: ShellTopBarProps): ReactElement {
  return (
    <header className="hidden md:flex shrink-0 relative z-30 items-center justify-between gap-4 px-6 py-2.5 border-b border-border bg-surface-header/95 backdrop-blur-xs shadow-card">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="text-xs font-medium text-muted-foreground truncate">
          {shellTitle}
        </span>
        <span aria-hidden="true" className="text-border-strong text-xs">
          /
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary truncate">
          <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
          {activeLabel}
        </span>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <span
          title={`${brandName} — ${contextLabel}`}
          className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-recessed px-2.5 py-1 text-[11px] font-semibold text-ink-secondary max-w-[220px] truncate"
        >
          <span className="h-2 w-2 rounded-full bg-success shrink-0" />
          <span className="truncate">{contextLabel}</span>
        </span>
        <ThemeSwitcher variant="segmented" />
        <NotificationBell
          initialSummary={initialNotifications}
          scopeKey={notificationScopeKey}
        />
      </div>
    </header>
  );
}
