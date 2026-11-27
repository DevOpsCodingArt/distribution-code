import type { AnnouncementItemDto, NotificationSummaryDto } from "./types";

const POLL_INTERVAL_MS = 60_000;

let sharedSummary: NotificationSummaryDto | null = null;
let sharedAnnouncements: readonly AnnouncementItemDto[] | null = null;
let initialHydrated = false;
const summaryListeners = new Set<() => void>();
let activeSubscriberCount = 0;
let sharedIntervalId: number | null = null;

function notifySubscribers(): void {
  for (const notify of summaryListeners) {
    notify();
  }
}

export function publishBellSummary(next: NotificationSummaryDto): void {
  sharedSummary = next;
  notifySubscribers();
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

async function pollSharedNotifications(includeAnnouncements = false): Promise<void> {
  if (
    typeof document === "undefined" ||
    document.visibilityState !== "visible"
  ) {
    return;
  }
  const url = includeAnnouncements
    ? "/api/notifications?limit=20&includeAnnouncements=1"
    : "/api/notifications?limit=20";
  const response = await fetch(url).catch(() => null);
  if (!response || !response.ok) return;
  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: (NotificationSummaryDto & { announcements?: AnnouncementItemDto[] }) | null;
  } | null;
  if (json?.success && json.data) {
    sharedSummary = {
      unreadTotal: json.data.unreadTotal,
      items: json.data.items,
    };
    if (Array.isArray(json.data.announcements)) {
      sharedAnnouncements = json.data.announcements;
    }
    notifySubscribers();
  }
}

export function subscribeBellStore(onStoreChange: () => void): () => void {
  summaryListeners.add(onStoreChange);
  activeSubscriberCount += 1;
  if (activeSubscriberCount === 1 && typeof window !== "undefined") {
    if (!initialHydrated) {
      initialHydrated = true;
      window.setTimeout(() => {
        void pollSharedNotifications(true);
      }, 40);
    }
    sharedIntervalId = window.setInterval(() => {
      void pollSharedNotifications(false);
    }, POLL_INTERVAL_MS);
  }
  return () => {
    summaryListeners.delete(onStoreChange);
    activeSubscriberCount = Math.max(0, activeSubscriberCount - 1);
    if (
      activeSubscriberCount === 0 &&
      sharedIntervalId !== null &&
      typeof window !== "undefined"
    ) {
      window.clearInterval(sharedIntervalId);
      sharedIntervalId = null;
    }
  };
}
