import type { NotificationSummaryDto } from "./types";

const POLL_INTERVAL_MS = 60_000;

let sharedSummary: NotificationSummaryDto | null = null;
const summaryListeners = new Set<() => void>();
let activeSubscriberCount = 0;
let sharedIntervalId: number | null = null;

export function publishBellSummary(next: NotificationSummaryDto): void {
  sharedSummary = next;
  for (const notify of summaryListeners) {
    notify();
  }
}

export function getBellSnapshot(
  fallback: NotificationSummaryDto
): NotificationSummaryDto {
  return sharedSummary ?? fallback;
}

async function pollSharedNotifications(): Promise<void> {
  if (
    typeof document === "undefined" ||
    document.visibilityState !== "visible"
  ) {
    return;
  }
  const response = await fetch("/api/notifications?limit=20").catch(() => null);
  if (!response || !response.ok) return;
  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: NotificationSummaryDto | null;
  } | null;
  if (json?.success && json.data) {
    publishBellSummary(json.data);
  }
}

export function subscribeBellStore(onStoreChange: () => void): () => void {
  summaryListeners.add(onStoreChange);
  activeSubscriberCount += 1;
  if (activeSubscriberCount === 1 && typeof window !== "undefined") {
    sharedIntervalId = window.setInterval(() => {
      void pollSharedNotifications();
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
