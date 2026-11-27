"use client";

import { useSyncExternalStore, type ReactElement } from "react";
import {
  getAnnouncementsSnapshot,
  subscribeBellStore,
} from "@/lib/notifications/bell-store";
import type { AnnouncementItemDto } from "@/lib/notifications/types";

interface AnnouncementTickerBarProps {
  announcements: readonly AnnouncementItemDto[];
}

const DISMISS_STORAGE_KEY = "nexapos_dismissed_announcements";
const DISMISS_EVENT = "nexapos:announcement-dismiss";
const EMPTY_DISMISSED: readonly string[] = [];
let cachedDismissRaw: string | null = null;
let cachedDismissList: readonly string[] = EMPTY_DISMISSED;

function subscribeDismissed(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(DISMISS_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(DISMISS_EVENT, onStoreChange);
  };
}

function getDismissedSnapshot(): readonly string[] {
  const raw = window.sessionStorage.getItem(DISMISS_STORAGE_KEY);
  if (raw === cachedDismissRaw) {
    return cachedDismissList;
  }
  cachedDismissRaw = raw;
  if (!raw) {
    cachedDismissList = EMPTY_DISMISSED;
    return EMPTY_DISMISSED;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    cachedDismissList = Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : EMPTY_DISMISSED;
  } catch {
    cachedDismissList = EMPTY_DISMISSED;
  }
  return cachedDismissList;
}

function getServerDismissedSnapshot(): readonly string[] {
  return EMPTY_DISMISSED;
}

function resolveBarTone(severity: AnnouncementItemDto["severity"]): string {
  if (severity === "CRITICAL" || severity === "URGENT") {
    return "bg-destructive text-destructive-foreground border-b border-destructive-border";
  }
  if (severity === "WARNING") {
    return "bg-warning text-warning-foreground border-b border-warning-border";
  }
  return "bg-primary text-primary-foreground border-b border-border";
}

export function AnnouncementTickerBar({
  announcements,
}: AnnouncementTickerBarProps): ReactElement | null {
  const liveAnnouncements = useSyncExternalStore(
    subscribeBellStore,
    () => getAnnouncementsSnapshot(announcements),
    () => announcements
  );
  const dismissedIds = useSyncExternalStore(
    subscribeDismissed,
    getDismissedSnapshot,
    getServerDismissedSnapshot
  );

  const dismissedSet = new Set(dismissedIds);
  const visible = liveAnnouncements.filter(
    (item) => !item.isDismissible || !dismissedSet.has(item.id)
  );

  if (visible.length === 0) {
    return null;
  }

  const lead = visible[0];
  const canDismissAll = visible.every((item) => item.isDismissible);
  const tickerText = visible
    .map((item) => `${item.title}: ${item.message}`)
    .join("   •   ");

  function handleDismissAll(): void {
    const next = Array.from(
      new Set([...dismissedIds, ...visible.map((item) => item.id)])
    );
    window.sessionStorage.setItem(DISMISS_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(DISMISS_EVENT));
  }

  return (
    <div
      role="region"
      aria-label="Urgent announcements"
      className={`nexa-ticker-group w-full h-8 px-3 flex items-center gap-3 overflow-hidden text-xs ${resolveBarTone(lead.severity)}`}
    >
      <span className="shrink-0 px-2 py-0.5 rounded-xs text-[10px] font-mono uppercase tracking-wider bg-background/20">
        {lead.severity}
      </span>

      <div className="flex-1 min-w-0 overflow-hidden">
        <div className="nexa-ticker-track font-medium">
          <span className="pe-12">{tickerText}</span>
          <span aria-hidden="true" className="pe-12">
            {tickerText}
          </span>
        </div>
      </div>

      {canDismissAll ? (
        <button
          type="button"
          aria-label="Dismiss announcement"
          onClick={handleDismissAll}
          className="shrink-0 w-6 h-6 rounded-xs flex items-center justify-center hover:bg-background/20 cursor-pointer transition-colors"
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
