import type { AnnouncementItemDto, NotificationSummaryDto } from "./types";

const POLL_INTERVAL_MS = 30_000;
const FOCUS_THROTTLE_MS = 12_000;

let activeScopeKey: string | null = null;
let sharedSummary: NotificationSummaryDto | null = null;
let sharedAnnouncements: readonly AnnouncementItemDto[] | null = null;
let initialHydrated = false;
let lastPollAt = 0;
let pollInFlight: Promise<void> | null = null;

const summaryListeners = new Set<() => void>();
let activeSubscriberCount = 0;
let sharedIntervalId: number | null = null;
let listenersBound = false;

function notifySubscribers(): void {
  for (const notify of summaryListeners) {
    notify();
  }
}

export function publishBellSummary(next: NotificationSummaryDto): void {
  sharedSummary = next;
  notifySubscribers();
}

export function markBellItemReadLocally(
  notificationId: string,
  aggregateCount: number
): void {
  if (!sharedSummary) return;
  const target = sharedSummary.items.find((r) => r.id === notificationId);
  if (target?.isRead) return;
  sharedSummary = {
    unreadTotal: Math.max(0, sharedSummary.unreadTotal - Math.max(1, aggregateCount)),
    items: sharedSummary.items.map((row) =>
      row.id === notificationId ? { ...row, isRead: true } : row
    ),
  };
  notifySubscribers();
}

export function markAllBellReadLocally(): void {
  if (!sharedSummary) return;
  sharedSummary = {
    unreadTotal: 0,
    items: sharedSummary.items.map((item) => ({ ...item, isRead: true })),
  };
  notifySubscribers();
}

export function resetBellStore(): void {
  activeScopeKey = null;
  sharedSummary = null;
  sharedAnnouncements = null;
  initialHydrated = false;
  lastPollAt = 0;
  pollInFlight = null;
  notifySubscribers();
}

export function ensureBellScope(scopeKey: string): void {
  if (!scopeKey || activeScopeKey === scopeKey) return;
  activeScopeKey = scopeKey;
  sharedSummary = null;
  sharedAnnouncements = null;
  initialHydrated = true;
  lastPollAt = 0;
  notifySubscribers();
  if (typeof window !== "undefined") {
    window.setTimeout(() => {
      void pollSharedNotifications(true, true);
    }, 40);
  }
}

export function getBellSnapshot(
  fallback: NotificationSummaryDto
): NotificationSummaryDto {
  return sharedSummary ?? fallback;
}

export function getAnnouncementsSnapshot(
  fallback: readonly AnnouncementItemDto[]
): readonly AnnouncementItemDto[] {
  return sharedAnnouncements ?? fallback;
}

async function pollSharedNotifications(
  includeAnnouncements = false,
  force = false
): Promise<void> {
  if (typeof document === "undefined") return;
  if (!force && document.visibilityState !== "visible") return;
  if (pollInFlight) return pollInFlight;

  const expectedScope = activeScopeKey;
  const url = includeAnnouncements
    ? "/api/notifications?limit=20&includeAnnouncements=1"
    : "/api/notifications?limit=20";

  pollInFlight = (async () => {
    try {
      const response = await fetch(url, { cache: "no-store" }).catch(() => null);
      if (!response || !response.ok) return;
      const json = (await response.json().catch(() => null)) as {
        success?: boolean;
        data?: (NotificationSummaryDto & { announcements?: AnnouncementItemDto[] }) | null;
      } | null;
      if (expectedScope !== activeScopeKey) return;
      if (json?.success && json.data) {
        lastPollAt = Date.now();
        sharedSummary = {
          unreadTotal: json.data.unreadTotal,
          items: json.data.items,
        };
        if (Array.isArray(json.data.announcements)) {
          sharedAnnouncements = json.data.announcements;
        }
        notifySubscribers();
      }
    } finally {
      pollInFlight = null;
    }
  })();

  return pollInFlight;
}

export function refreshBellNow(includeAnnouncements = false): void {
  if (typeof window === "undefined") return;
  void pollSharedNotifications(includeAnnouncements, true);
}

function handleVisibilityOrFocus(): void {
  if (typeof document === "undefined" || document.visibilityState !== "visible") {
    return;
  }
  if (Date.now() - lastPollAt >= FOCUS_THROTTLE_MS) {
    void pollSharedNotifications(true, false);
  }
}

export function subscribeBellStore(onStoreChange: () => void): () => void {
  summaryListeners.add(onStoreChange);
  activeSubscriberCount += 1;
  if (activeSubscriberCount === 1 && typeof window !== "undefined") {
    if (!initialHydrated) {
      initialHydrated = true;
      window.setTimeout(() => {
        void pollSharedNotifications(true, true);
      }, 40);
    }
    sharedIntervalId = window.setInterval(() => {
      void pollSharedNotifications(false, false);
    }, POLL_INTERVAL_MS);
    if (!listenersBound) {
      listenersBound = true;
      document.addEventListener("visibilitychange", handleVisibilityOrFocus);
      window.addEventListener("focus", handleVisibilityOrFocus);
    }
  }
  return () => {
    summaryListeners.delete(onStoreChange);
    activeSubscriberCount = Math.max(0, activeSubscriberCount - 1);
    if (activeSubscriberCount === 0 && typeof window !== "undefined") {
      if (sharedIntervalId !== null) {
        window.clearInterval(sharedIntervalId);
        sharedIntervalId = null;
      }
      if (listenersBound) {
        listenersBound = false;
        document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
        window.removeEventListener("focus", handleVisibilityOrFocus);
      }
    }
  };
}
