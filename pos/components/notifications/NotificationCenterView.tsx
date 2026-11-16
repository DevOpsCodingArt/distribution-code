"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactElement } from "react";
import type {
  NotificationCategoryFilter,
  NotificationEventType,
  NotificationInboxPageDto,
  NotificationItemDto,
  NotificationReadFilter,
  NotificationSeverity,
} from "@/lib/notifications/types";

interface NotificationCenterViewProps {
  initialPage: NotificationInboxPageDto;
}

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

function NotificationFilterToolbar({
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
    <div className="p-3 sm:p-4 rounded-sm border border-border bg-card flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
        <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xs border border-border bg-card-subtle w-full sm:w-auto">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => onStatusChange(tab.key)}
              className={`px-2.5 py-1.5 sm:py-1 rounded-xs text-xs font-medium text-center cursor-pointer transition-colors ${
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
          className="w-full sm:w-44 px-2.5 py-2 sm:py-1.5 text-xs rounded-xs border border-input bg-input-background text-foreground"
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
            className="flex-1 min-w-0 sm:w-52 px-2.5 py-2 sm:py-1.5 text-xs rounded-xs border border-input bg-input-background text-foreground"
          />
          <button
            type="submit"
            className="shrink-0 px-3 py-2 sm:py-1.5 rounded-xs text-xs font-medium border border-border bg-card-subtle text-foreground hover:bg-muted cursor-pointer"
          >
            Search
          </button>
          {appliedSearch ? (
            <button
              type="button"
              onClick={onClearSearch}
              className="shrink-0 px-2 py-2 sm:py-1.5 rounded-xs text-xs text-muted-foreground hover:text-foreground cursor-pointer"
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
            className="w-full sm:w-auto shrink-0 px-3 py-2 sm:py-1.5 rounded-xs text-xs font-semibold bg-primary hover:bg-primary-hover text-primary-foreground disabled:opacity-60 cursor-pointer"
          >
            Mark all read
          </button>
        ) : null}
      </div>
    </div>
  );
}

function NotificationRowCard({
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
              className="flex-1 sm:flex-initial py-2 px-3 sm:py-1 sm:px-2.5 rounded-xs text-xs font-medium border border-border bg-card-subtle text-foreground hover:bg-muted cursor-pointer text-center"
            >
              Mark read
            </button>
          ) : null}
          {item.actionUrl ? (
            <Link
              href={item.actionUrl}
              onClick={() => onMarkSingleRead(item)}
              className="flex-1 sm:flex-initial py-2 px-3 sm:py-1 sm:px-2.5 rounded-xs text-xs font-semibold text-primary border border-primary/30 bg-primary/10 hover:bg-primary/15 text-center"
            >
              Open →
            </Link>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function NotificationCenterView({
  initialPage,
}: NotificationCenterViewProps): ReactElement {
  const [items, setItems] = useState<NotificationItemDto[]>(initialPage.items);
  const [unreadTotal, setUnreadTotal] = useState<number>(initialPage.unreadTotal);
  const [totalMatched, setTotalMatched] = useState<number>(
    initialPage.totalMatched
  );
  const [hasMore, setHasMore] = useState<boolean>(initialPage.hasMore);
  const [status, setStatus] = useState<NotificationReadFilter>("all");
  const [category, setCategory] = useState<NotificationCategoryFilter>("ALL");
  const [searchInput, setSearchInput] = useState<string>("");
  const [appliedSearch, setAppliedSearch] = useState<string>("");
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function fetchInboxPage(params: {
    nextStatus: NotificationReadFilter;
    nextCategory: NotificationCategoryFilter;
    nextSearch: string;
    offset: number;
    append: boolean;
  }): Promise<void> {
    setErrorMessage(null);
    setIsBusy(true);

    const qs = new URLSearchParams({
      view: "inbox",
      limit: "25",
      offset: String(params.offset),
      status: params.nextStatus,
      category: params.nextCategory,
    });
    if (params.nextSearch.trim()) {
      qs.set("search", params.nextSearch.trim());
    }

    try {
      const response = await fetch(`/api/notifications?${qs.toString()}`);
      if (!response.ok) {
        setErrorMessage("Failed to load notifications.");
        setIsBusy(false);
        return;
      }

      const json = (await response.json()) as {
        success: boolean;
        data: NotificationInboxPageDto | null;
      };
      if (!json.success || !json.data) {
        setErrorMessage("Unable to parse notifications response.");
        setIsBusy(false);
        return;
      }

      const nextData = json.data;
      setItems((prev) =>
        params.append ? [...prev, ...nextData.items] : nextData.items
      );
      setUnreadTotal(nextData.unreadTotal);
      setTotalMatched(nextData.totalMatched);
      setHasMore(nextData.hasMore);
      setIsBusy(false);
    } catch {
      setErrorMessage("Network error while loading notifications.");
      setIsBusy(false);
    }
  }

  function handleStatusChange(nextStatus: NotificationReadFilter): void {
    setStatus(nextStatus);
    void fetchInboxPage({
      nextStatus,
      nextCategory: category,
      nextSearch: appliedSearch,
      offset: 0,
      append: false,
    });
  }

  function handleCategoryChange(nextCategory: NotificationCategoryFilter): void {
    setCategory(nextCategory);
    void fetchInboxPage({
      nextStatus: status,
      nextCategory,
      nextSearch: appliedSearch,
      offset: 0,
      append: false,
    });
  }

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    setAppliedSearch(searchInput);
    void fetchInboxPage({
      nextStatus: status,
      nextCategory: category,
      nextSearch: searchInput,
      offset: 0,
      append: false,
    });
  }

  function handleClearSearch(): void {
    setSearchInput("");
    setAppliedSearch("");
    void fetchInboxPage({
      nextStatus: status,
      nextCategory: category,
      nextSearch: "",
      offset: 0,
      append: false,
    });
  }

  async function handleMarkSingleRead(item: NotificationItemDto): Promise<void> {
    if (item.isRead) {
      return;
    }

    setItems((prev) =>
      status === "unread"
        ? prev.filter((row) => row.id !== item.id)
        : prev.map((row) => (row.id === item.id ? { ...row, isRead: true } : row))
    );
    setUnreadTotal((prev) => Math.max(0, prev - item.aggregateCount));
    if (status === "unread") {
      setTotalMatched((prev) => Math.max(0, prev - 1));
    }

    try {
      const response = await fetch(`/api/notifications/${item.id}/read`, {
        method: "PATCH",
      });
      if (!response.ok) {
        void fetchInboxPage({
          nextStatus: status,
          nextCategory: category,
          nextSearch: appliedSearch,
          offset: 0,
          append: false,
        });
      }
    } catch {
      // Optimistic update stays in sync until next refresh
    }
  }

  async function handleMarkAllRead(): Promise<void> {
    if (isBusy || unreadTotal === 0) {
      return;
    }
    setIsBusy(true);
    try {
      const response = await fetch("/api/notifications/read-all", {
        method: "POST",
      });
      if (!response.ok) {
        setErrorMessage("Failed to mark all notifications read.");
        setIsBusy(false);
        return;
      }
      setUnreadTotal(0);
      if (status === "unread") {
        setItems([]);
        setTotalMatched(0);
        setHasMore(false);
      } else {
        setItems((prev) => prev.map((row) => ({ ...row, isRead: true })));
      }
      setIsBusy(false);
    } catch {
      setErrorMessage("Network error while marking notifications read.");
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-3 sm:space-y-4">
      <NotificationFilterToolbar
        status={status}
        category={category}
        unreadTotal={unreadTotal}
        searchInput={searchInput}
        appliedSearch={appliedSearch}
        isBusy={isBusy}
        onStatusChange={handleStatusChange}
        onCategoryChange={handleCategoryChange}
        onSearchInputChange={setSearchInput}
        onSearchSubmit={handleSearchSubmit}
        onClearSearch={handleClearSearch}
        onMarkAllRead={() => void handleMarkAllRead()}
      />

      {errorMessage ? (
        <div className="px-3.5 py-2.5 rounded-sm border border-destructive-border bg-destructive-subtle text-destructive text-xs">
          {errorMessage}
        </div>
      ) : null}

      <div className="rounded-sm border border-border bg-card divide-y divide-border overflow-hidden">
        {items.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-foreground">
              No notifications found
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Try switching status filter or clearing your search term.
            </p>
          </div>
        ) : (
          items.map((item) => (
            <NotificationRowCard
              key={item.id}
              item={item}
              onMarkSingleRead={(row) => void handleMarkSingleRead(row)}
            />
          ))
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-muted-foreground">
        <span>
          Showing {items.length} of {totalMatched} notifications
        </span>

        {hasMore ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              void fetchInboxPage({
                nextStatus: status,
                nextCategory: category,
                nextSearch: appliedSearch,
                offset: items.length,
                append: true,
              })
            }
            className="w-full sm:w-auto px-3.5 py-2 sm:py-1.5 rounded-xs text-xs font-semibold border border-border bg-card text-foreground hover:bg-card-subtle disabled:opacity-60 cursor-pointer"
          >
            Load older notifications
          </button>
        ) : null}
      </div>
    </div>
  );
}
