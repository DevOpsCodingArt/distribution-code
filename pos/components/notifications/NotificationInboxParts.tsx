"use client";

import Link from "next/link";
import type { FormEvent, ReactElement } from "react";
import type {
  NotificationCategoryFilter,
  NotificationEventType,
  NotificationItemDto,
  NotificationReadFilter,
  NotificationSeverity,
} from "@/lib/notifications/types";

const STATUS_TABS: ReadonlyArray<{ key: NotificationReadFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "read", label: "Read" },
];

const CATEGORY_OPTIONS: ReadonlyArray<{
  key: NotificationCategoryFilter;
  label: string;
}> = [
  { key: "ALL", label: "All Categories" },
  { key: "CHAT", label: "Chat Messages" },
  { key: "ORDERS", label: "Orders & Soft-Locks" },
  { key: "CLAIMS", label: "Claims & Returns" },
  { key: "FINANCE", label: "Credit & Finance" },
  { key: "INVENTORY", label: "Inventory & Expiry" },
  { key: "SYSTEM", label: "System Notices" },
];

const SEVERITY_BADGE_MAP: Record<NotificationSeverity, string> = {
  CRITICAL: "bg-destructive-subtle text-destructive border-destructive-border",
  URGENT: "bg-destructive-subtle text-destructive border-destructive-border",
  WARNING: "bg-warning-subtle text-warning border-warning-border",
  SUCCESS: "bg-success-subtle text-success border-success-border",
  INFO: "bg-info-subtle text-info border-info-border",
};

const EVENT_SHORT_LABEL_MAP: Record<NotificationEventType, string> = {
  ORDER_PLACED: "Order",
  ORDER_APPROVED: "Order",
  ORDER_REJECTED: "Order",
  ORDER_DISPATCHED: "Dispatch",
  ORDER_DELIVERED: "Delivered",
  CREDIT_HOLD: "Credit",
  SOFT_LOCK_PREEMPTED: "Soft-Lock",
  FLOOR_OVERRIDE_REQUEST: "Override",
  OVERRIDE_DECISION: "Override",
  CLAIM_SUBMITTED: "Claim",
  CLAIM_APPROVED: "Claim",
  CLAIM_REJECTED: "Claim",
  PAYMENT_RECEIPT: "Payment",
  PDC_BOUNCED: "PDC Alert",
  LOW_STOCK_ALERT: "Stock",
  EXPIRY_WARNING: "Expiry",
  CHAT_MESSAGE: "Chat",
  SYSTEM_BROADCAST: "System",
};

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString("en-PK", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function NotificationFilterToolbar({
  status,
  category,
  unreadTotal,
  searchInput,
  appliedSearch,
  isBusy,
  onStatusChange,
  onCategoryChange,
  onSearchInputChange,
  onSearchSubmit,
  onClearSearch,
  onMarkAllRead,
}: {
  status: NotificationReadFilter;
  category: NotificationCategoryFilter;
  unreadTotal: number;
  searchInput: string;
  appliedSearch: string;
  isBusy: boolean;
  onStatusChange: (next: NotificationReadFilter) => void;
  onCategoryChange: (next: NotificationCategoryFilter) => void;
  onSearchInputChange: (value: string) => void;
  onSearchSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onClearSearch: () => void;
  onMarkAllRead: () => void;
}): ReactElement {
  return (
    <div className="p-3 sm:p-4 rounded-2xl border border-border bg-card flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
        <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl border border-border bg-card-subtle w-full sm:w-auto">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => onStatusChange(tab.key)}
              className={`min-h-11 sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-semibold text-center cursor-pointer transition-colors ${
                status === tab.key
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
              {tab.key === "unread" ? ` (${unreadTotal})` : ""}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter notifications by category"
          value={category}
          onChange={(e) =>
            onCategoryChange(e.target.value as NotificationCategoryFilter)
          }
          className="min-h-11 sm:min-h-0 w-full sm:w-44 px-3 sm:px-2.5 py-2 sm:py-1.5 text-base sm:text-xs rounded-xl sm:rounded-lg border border-input bg-input-background text-foreground"
        >
          {CATEGORY_OPTIONS.map((opt) => (
            <option key={opt.key} value={opt.key}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
        <form
          onSubmit={onSearchSubmit}
          className="flex items-center gap-1.5 w-full sm:w-auto"
        >
          <input
            type="search"
            aria-label="Search notifications"
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
            placeholder="Search notifications..."
            className="min-h-11 sm:min-h-0 flex-1 min-w-0 sm:w-52 px-3 sm:px-2.5 py-2 sm:py-1.5 text-base sm:text-xs rounded-xl sm:rounded-lg border border-input bg-input-background text-foreground"
          />
          <button
            type="submit"
            className="min-h-11 sm:min-h-0 shrink-0 px-3.5 sm:px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-xs font-semibold border border-border bg-card-subtle text-foreground hover:bg-muted cursor-pointer"
          >
            Search
          </button>
          {appliedSearch ? (
            <button
              type="button"
              onClick={onClearSearch}
              className="min-h-11 sm:min-h-0 shrink-0 px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Clear
            </button>
          ) : null}
        </form>

        {unreadTotal > 0 ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={onMarkAllRead}
            className="min-h-11 sm:min-h-0 w-full sm:w-auto shrink-0 px-3.5 sm:px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-xs font-semibold bg-primary hover:bg-primary-hover text-primary-foreground disabled:opacity-60 cursor-pointer"
          >
            Mark all read
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function NotificationRowCard({
  item,
  onMarkSingleRead,
}: {
  item: NotificationItemDto;
  onMarkSingleRead: (item: NotificationItemDto) => void;
}): ReactElement {
  return (
    <article
      className={`p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-4 ${
        item.isRead ? "bg-card" : "bg-primary/5 border-l-4 border-l-primary"
      }`}
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {!item.isRead ? (
              <span
                className="w-2 h-2 rounded-full bg-primary shrink-0"
                aria-label="Unread"
              />
            ) : null}
            <span
              className={`px-2 py-0.5 rounded-xs text-[10px] font-mono border ${SEVERITY_BADGE_MAP[item.severity]}`}
            >
              {item.severity}
            </span>
            <span className="px-2 py-0.5 rounded-xs text-[10px] font-medium border border-border bg-card-subtle text-muted-foreground">
              {EVENT_SHORT_LABEL_MAP[item.eventType]}
            </span>
            {item.aggregateCount > 1 ? (
              <span className="px-2 py-0.5 rounded-xs text-[10px] font-mono bg-primary text-primary-foreground">
                {item.aggregateCount} updates
              </span>
            ) : null}
          </div>

          <span className="shrink-0 text-[11px] font-mono text-muted-foreground">
            {formatTimestamp(item.createdAt)}
          </span>
        </div>

        <h3 className="text-sm font-semibold text-foreground break-words">
          {item.title}
        </h3>
        <p className="text-xs text-muted-foreground leading-relaxed break-words">
          {item.message}
        </p>
      </div>

      {!item.isRead || item.actionUrl ? (
        <div className="shrink-0 pt-2 border-t border-border/60 sm:border-t-0 sm:pt-0 flex items-center justify-end gap-2">
          {!item.isRead ? (
            <button
              type="button"
              onClick={() => onMarkSingleRead(item)}
              className="min-h-11 sm:min-h-0 flex-1 sm:flex-initial py-2 px-3 sm:py-1.5 sm:px-2.5 rounded-xl sm:rounded-lg text-xs font-medium border border-border bg-card-subtle text-foreground hover:bg-muted cursor-pointer text-center"
            >
              Mark read
            </button>
          ) : null}
          {item.actionUrl ? (
            <Link
              href={item.actionUrl}
              prefetch={false}
              onClick={() => onMarkSingleRead(item)}
              className="min-h-11 sm:min-h-0 inline-flex items-center justify-center flex-1 sm:flex-initial py-2 px-3 sm:py-1.5 sm:px-2.5 rounded-xl sm:rounded-lg text-xs font-semibold text-primary border border-primary/30 bg-primary/10 hover:bg-primary/15 text-center"
            >
              Open →
            </Link>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
