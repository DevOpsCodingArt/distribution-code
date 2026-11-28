"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import {
  markAllBellReadLocally,
  markBellItemReadLocally,
  refreshBellNow,
} from "@/lib/notifications/bell-store";
import type {
  NotificationCategoryFilter,
  NotificationInboxPageDto,
  NotificationItemDto,
  NotificationReadFilter,
} from "@/lib/notifications/types";
import {
  NotificationFilterToolbar,
  NotificationRowCard,
} from "./NotificationInboxParts";

interface NotificationCenterViewProps {
  initialPage: NotificationInboxPageDto;
}

async function loadInboxPageApi(qs: URLSearchParams): Promise<{
  ok: boolean;
  data?: NotificationInboxPageDto;
  error?: string;
}> {
  const response = await fetch(`/api/notifications?${qs.toString()}`).catch(() => null);
  if (!response) {
    return { ok: false, error: "Network error while loading notifications." };
  }
  if (!response.ok) {
    return { ok: false, error: "Failed to load notifications." };
  }
  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: NotificationInboxPageDto | null;
  } | null;
  if (!json?.success || !json.data) {
    return { ok: false, error: "Unable to parse notifications response." };
  }
  return { ok: true, data: json.data };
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

    const res = await loadInboxPageApi(qs);
    if (!res.ok || !res.data) {
      setErrorMessage(res.error ?? "Failed to load notifications.");
      setIsBusy(false);
      return;
    }

    const nextData = res.data;
    setItems((prev) =>
      params.append ? [...prev, ...nextData.items] : nextData.items
    );
    setUnreadTotal(nextData.unreadTotal);
    setTotalMatched(nextData.totalMatched);
    setHasMore(nextData.hasMore);
    setIsBusy(false);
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
    if (item.isRead) return;

    setItems((prev) =>
      status === "unread"
        ? prev.filter((row) => row.id !== item.id)
        : prev.map((row) => (row.id === item.id ? { ...row, isRead: true } : row))
    );
    setUnreadTotal((prev) => Math.max(0, prev - item.aggregateCount));
    markBellItemReadLocally(item.id, item.aggregateCount);
    if (status === "unread") {
      setTotalMatched((prev) => Math.max(0, prev - 1));
    }

    const response = await fetch(`/api/notifications/${item.id}/read`, {
      method: "PATCH",
    }).catch(() => null);
    if (response && !response.ok) {
      refreshBellNow();
      void fetchInboxPage({
        nextStatus: status,
        nextCategory: category,
        nextSearch: appliedSearch,
        offset: 0,
        append: false,
      });
    }
  }

  async function handleMarkAllRead(): Promise<void> {
    if (isBusy || unreadTotal === 0) return;
    setIsBusy(true);
    const response = await fetch("/api/notifications/read-all", {
      method: "POST",
    }).catch(() => null);
    if (!response) {
      setErrorMessage("Network error while marking notifications read.");
      setIsBusy(false);
      return;
    }
    if (!response.ok) {
      setErrorMessage("Failed to mark all notifications read.");
      setIsBusy(false);
      return;
    }
    setUnreadTotal(0);
    markAllBellReadLocally();
    if (status === "unread") {
      setItems([]);
      setTotalMatched(0);
      setHasMore(false);
    } else {
      setItems((prev) => prev.map((row) => ({ ...row, isRead: true })));
    }
    setIsBusy(false);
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
