"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";

const CHECK_THROTTLE_MS = 5 * 60 * 1000;

export function AppUpdateBanner(): ReactElement | null {
  const initialVersionRef = useRef<string | null>(null);
  const lastCheckRef = useRef<number>(0);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    let active = true;

    async function checkVersion(force = false): Promise<void> {
      const now = Date.now();
      if (!force && now - lastCheckRef.current < CHECK_THROTTLE_MS) return;
      lastCheckRef.current = now;
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json().catch(() => null)) as {
          data?: { appVersion?: string } | null;
        } | null;
        const serverVer = json?.data?.appVersion;
        if (!active || !serverVer) return;
        if (!initialVersionRef.current) {
          initialVersionRef.current = serverVer;
        } else if (serverVer !== initialVersionRef.current) {
          setUpdateAvailable(true);
        }
      } catch {
        // Ignore transient offline errors
      }
    }

    const onFocus = (): void => {
      if (document.visibilityState === "visible") void checkVersion(false);
    };

    void checkVersion(true);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      className="shrink-0 w-full flex items-center justify-between gap-3 px-3 py-1.5 border-b border-info-border bg-info-subtle text-info text-xs"
    >
      <span className="font-medium truncate">
        A new NexaPOS update is live. Reload to get the latest fixes.
      </span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="shrink-0 rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
      >
        Reload Now
      </button>
    </div>
  );
}
