"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactElement,
} from "react";
import type {
  NotificationItemDto,
  NotificationSummaryDto,
} from "@/lib/notifications/types";

interface NotificationBellProps {
  initialSummary: NotificationSummaryDto;
}

function getSeverityDotClass(severity: NotificationItemDto["severity"]): string {
  if (severity === "CRITICAL" || severity === "URGENT") {
    return "bg-destructive";
  }
  if (severity === "WARNING") {
    return "bg-warning";
  }
  if (severity === "SUCCESS") {
    return "bg-success";
  }
  return "bg-primary";
}

function NotificationDropdownList({
  items,
  filterMode,
  unreadTotal,
  isBusy,
  viewAllHref,
  onFilterChange,
  onMarkAllRead,
  onOpenItem,
  onViewAll,
}: {
  items: readonly NotificationItemDto[];
  filterMode: "all" | "unread";
  unreadTotal: number;
  isBusy: boolean;
  viewAllHref: string;
  onFilterChange: (mode: "all" | "unread") => void;
  onMarkAllRead: () => void;
  onOpenItem: (item: NotificationItemDto) => void;
  onViewAll: () => void;
}): ReactElement {
  const shown =
    filterMode === "unread" ? items.filter((item) => !item.isRead) : items;

  return (
    <div className="absolute end-0 mt-2 w-[min(22rem,calc(100vw-1.5rem))] sm:w-96 max-h-[75vh] sm:max-h-[420px] flex flex-col rounded-sm border border-border bg-card text-card-foreground z-50">
      <div className="px-3 py-2.5 border-b border-border flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onFilterChange("all")}
            className={`px-2 py-1 rounded-xs text-xs font-medium cursor-pointer ${
              filterMode === "all"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-card-subtle"
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => onFilterChange("unread")}
            className={`px-2 py-1 rounded-xs text-xs font-medium cursor-pointer ${
              filterMode === "unread"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-card-subtle"
            }`}
          >
            Unread ({unreadTotal})
          </button>
        </div>

        {unreadTotal > 0 ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={onMarkAllRead}
            className="text-xs font-medium text-primary hover:underline disabled:opacity-50 cursor-pointer"
          >
            Mark all read
          </button>
        ) : null}
      </div>

      <div className="overflow-y-auto divide-y divide-border">
        {shown.length === 0 ? (
          <p className="p-4 text-xs text-muted-foreground text-center">
            No notifications right now.
          </p>
        ) : (
          shown.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpenItem(item)}
              className={`w-full text-start px-3 py-2.5 flex items-start gap-2.5 hover:bg-card-subtle cursor-pointer transition-colors ${
                item.isRead ? "opacity-75" : "bg-primary/5"
              }`}
            >
              <span
                className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${getSeverityDotClass(item.severity)}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {item.title}
                  </p>
                  {item.aggregateCount > 1 ? (
                    <span className="px-1.5 py-0.5 rounded-xs text-[10px] font-mono bg-primary text-primary-foreground shrink-0">
                      {item.aggregateCount}
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                  {item.message}
                </p>
              </div>
            </button>
          ))
        )}
      </div>

      <div className="px-3 py-2 border-t border-border bg-card-subtle shrink-0">
        <Link
          href={viewAllHref}
          onClick={onViewAll}
          className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xs text-xs font-semibold text-primary bg-card hover:bg-muted border border-border transition-colors"
        >
          <span>View all notifications</span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </div>
  );
}

export function NotificationBell({
  initialSummary,
}: NotificationBellProps): ReactElement {
  const router = useRouter();
  const pathname = usePathname();
  const [summary, setSummary] = useState<NotificationSummaryDto>(initialSummary);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all");
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const pollLatest = useEffectEvent(async () => {
    if (document.visibilityState !== "visible") {
      return;
    }
    try {
      const response = await fetch("/api/notifications?limit=20");
      if (!response.ok) {
        return;
      }
      const json = (await response.json()) as {
        success: boolean;
        data: NotificationSummaryDto | null;
      };
      if (json.success && json.data) {
        setSummary(json.data);
      }
    } catch {
      // Ignore silent background polling failure
    }
  });

  const handleOutsideClick = useEffectEvent((event: MouseEvent) => {
    if (!isOpen || !(event.target instanceof Node)) {
      return;
    }
    if (containerRef.current && !containerRef.current.contains(event.target)) {
      setIsOpen(false);
    }
  });

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void pollLatest();
    }, 30_000);
    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  async function handleMarkAllRead(): Promise<void> {
    if (isBusy) {
      return;
    }
    setIsBusy(true);
    try {
      const res = await fetch("/api/notifications/read-all", { method: "POST" });
      if (res.ok) {
        setSummary((prev) => ({
          unreadTotal: 0,
          items: prev.items.map((item) => ({ ...item, isRead: true })),
        }));
      }
    } catch {
      // Retain existing unread state if request fails
    }
    setIsBusy(false);
  }

  async function handleOpenItem(item: NotificationItemDto): Promise<void> {
    setIsOpen(false);
    if (!item.isRead) {
      setSummary((prev) => ({
        unreadTotal: Math.max(0, prev.unreadTotal - item.aggregateCount),
        items: prev.items.map((row) =>
          row.id === item.id ? { ...row, isRead: true } : row
        ),
      }));
      void fetch(`/api/notifications/${item.id}/read`, { method: "PATCH" }).catch(
        () => {}
      );
    }
    if (item.actionUrl) {
      router.push(item.actionUrl);
    }
  }

  const badgeText =
    summary.unreadTotal > 99 ? "99+" : String(summary.unreadTotal);
  const viewAllHref = pathname.startsWith("/admin")
    ? "/admin/notifications"
    : pathname.startsWith("/portal")
      ? "/portal/notifications"
      : "/company/notifications";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={`Notifications (${summary.unreadTotal} unread)`}
        title="Notifications"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-sm border border-border bg-card text-foreground hover:bg-card-hover cursor-pointer transition-colors"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.85}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-4 h-4"
        >
          <path d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 01-3.46 0" />
        </svg>

        {summary.unreadTotal > 0 ? (
          <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-mono flex items-center justify-center">
            {badgeText}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <NotificationDropdownList
          items={summary.items}
          filterMode={filterMode}
          unreadTotal={summary.unreadTotal}
          isBusy={isBusy}
          viewAllHref={viewAllHref}
          onFilterChange={setFilterMode}
          onMarkAllRead={handleMarkAllRead}
          onOpenItem={handleOpenItem}
          onViewAll={() => setIsOpen(false)}
        />
      ) : null}
    </div>
  );
}
