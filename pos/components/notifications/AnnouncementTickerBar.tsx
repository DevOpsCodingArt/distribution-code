"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type ReactElement } from "react";
import { ResponsiveSheet, ResponsiveSheetBody } from "@/components/ui/ResponsiveSheet";
import {
  getAnnouncementsSnapshot,
  subscribeBellStore,
} from "@/lib/notifications/bell-store";
import type { AnnouncementItemDto } from "@/lib/notifications/types";

interface AnnouncementTickerBarProps {
  announcements: readonly AnnouncementItemDto[];
  manageHref?: string | null;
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
  if (raw === cachedDismissRaw) return cachedDismissList;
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

function formatRemaining(endsAt: string | null, nowMs: number): string | null {
  if (!endsAt || nowMs <= 0) return null;
  const diffMin = Math.max(0, Math.round((new Date(endsAt).getTime() - nowMs) / 60_000));
  if (diffMin < 60) return `Ends in ${diffMin}m`;
  const hrs = Math.floor(diffMin / 60);
  const remMin = diffMin % 60;
  if (hrs < 24) return remMin > 0 ? `Ends in ${hrs}h ${remMin}m` : `Ends in ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `Ends in ${days}d ${hrs % 24}h`;
}

export function AnnouncementTickerBar({
  announcements,
  manageHref = null,
}: AnnouncementTickerBarProps): ReactElement | null {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    const sync = (): void => setNowMs(Date.now());
    const initTimer = window.setTimeout(sync, 0);
    const id = window.setInterval(sync, 30_000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(id);
    };
  }, []);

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
  const visible = liveAnnouncements.filter((item) => {
    if (item.isDismissible && dismissedSet.has(item.id)) return false;
    if (nowMs > 0) {
      if (item.startsAt && new Date(item.startsAt).getTime() > nowMs) return false;
      if (item.endsAt && new Date(item.endsAt).getTime() <= nowMs) return false;
    }
    return true;
  });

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
    setSheetOpen(false);
  }

  const toneCls = resolveBarTone(lead.severity);

  return (
    <>
      {/* Mobile (<768px): compact 1-line alert pill, tap to read full notice */}
      <div
        role="region"
        aria-label="Urgent announcements"
        className={`md:hidden w-full min-h-11 px-3 flex items-center justify-between gap-2 text-xs ${toneCls}`}
      >
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="min-h-11 min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
        >
          <span className="shrink-0 rounded-full bg-background/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider">
            {lead.audience === "SELECTED_USERS" ? "DIRECT" : lead.severity}
          </span>
          <span className="truncate font-medium">
            {lead.title}: {lead.message}
          </span>
          {visible.length > 1 ? (
            <span className="shrink-0 rounded-full bg-background/20 px-1.5 py-0.5 font-mono text-[10px] font-bold">
              +{visible.length - 1}
            </span>
          ) : null}
        </button>

        {canDismissAll ? (
          <button
            type="button"
            aria-label="Dismiss announcement"
            onClick={handleDismissAll}
            className="shrink-0 min-h-11 min-w-11 -mr-2 rounded-lg flex items-center justify-center text-sm font-bold hover:bg-background/20 cursor-pointer transition-colors"
          >
            ×
          </button>
        ) : null}
      </div>

      {/* Desktop (>=768px): clickable marquee bar + direct Manage link */}
      <div
        role="region"
        aria-label="Urgent announcements"
        className={`nexa-ticker-group hidden md:flex w-full h-8 px-3 items-center gap-2.5 overflow-hidden text-xs ${toneCls}`}
      >
        <span className="shrink-0 px-2 py-0.5 rounded-xs text-[10px] font-mono uppercase tracking-wider bg-background/20">
          {lead.audience === "SELECTED_USERS" ? "DIRECT" : lead.severity}
        </span>

        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          title="Click to view full notice details"
          className="flex-1 min-w-0 overflow-hidden text-left cursor-pointer"
        >
          <div className="nexa-ticker-track font-medium">
            <span className="pe-12">{tickerText}</span>
            <span aria-hidden="true" className="pe-12">
              {tickerText}
            </span>
          </div>
        </button>

        {visible.length > 1 ? (
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="shrink-0 rounded-xs bg-background/20 px-1.5 py-0.5 font-mono text-[10px] font-bold hover:bg-background/30 cursor-pointer"
          >
            {visible.length} notices
          </button>
        ) : null}

        {manageHref ? (
          <Link
            href={manageHref}
            className="shrink-0 rounded-xs bg-background/20 px-2 py-0.5 text-[10.5px] font-semibold hover:bg-background/30 transition-colors"
          >
            Manage
          </Link>
        ) : null}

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

      <ResponsiveSheet
        open={sheetOpen}
        title="Active Notices & Messages"
        subtitle={`${visible.length} active notice${visible.length === 1 ? "" : "s"}`}
        onClose={() => setSheetOpen(false)}
      >
        <ResponsiveSheetBody className="space-y-3">
          {manageHref ? (
            <div className="flex justify-end">
              <Link
                href={manageHref}
                onClick={() => setSheetOpen(false)}
                className="rounded-lg border border-primary/40 bg-primary-subtle px-3 py-1.5 text-xs font-semibold text-primary hover:opacity-90"
              >
                + Manage / Send Targeted Notice
              </Link>
            </div>
          ) : null}

          {visible.map((item) => {
            const rem = formatRemaining(item.endsAt, nowMs);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-card-subtle p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-foreground">
                    {item.title}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.audience === "SELECTED_USERS" ? (
                      <span className="rounded-full border border-info-border bg-info-subtle px-2 py-0.5 text-[10px] font-bold uppercase text-info">
                        Direct Notice
                      </span>
                    ) : null}
                    <span className="rounded-full bg-primary-subtle px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-primary">
                      {item.severity}
                    </span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground whitespace-pre-line">
                  {item.message}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="font-mono text-[10.5px] text-muted-foreground">
                    {rem ?? "No auto-expiry"}
                  </span>
                  {item.actionUrl ? (
                    <Link
                      href={item.actionUrl}
                      onClick={() => setSheetOpen(false)}
                      className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
                    >
                      Open Link →
                    </Link>
                  ) : null}
                </div>
              </div>
            );
          })}
        </ResponsiveSheetBody>
      </ResponsiveSheet>
    </>
  );
}
