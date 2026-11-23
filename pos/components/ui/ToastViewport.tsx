"use client";

import { useSyncExternalStore, type ReactElement } from "react";
import {
  dismissToast,
  getServerToastSnapshot,
  getToastSnapshot,
  pauseToastTimer,
  resumeToastTimer,
  subscribeToasts,
  type ToastItem,
  type ToastVariant,
} from "@/lib/ui/toast";

const VARIANT_STYLES: Record<
  ToastVariant,
  { border: string; stripe: string; iconBg: string; bar: string; iconPath: string[] }
> = {
  success: {
    border: "border-success-border",
    stripe: "bg-success",
    iconBg: "bg-success-subtle text-success",
    bar: "bg-success/75",
    iconPath: ["M20 6L9 17l-5-5"],
  },
  error: {
    border: "border-destructive-border",
    stripe: "bg-destructive",
    iconBg: "bg-destructive-subtle text-destructive",
    bar: "bg-destructive/75",
    iconPath: ["M12 9v4", "M12 17h.01", "M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"],
  },
  warning: {
    border: "border-warning-border",
    stripe: "bg-warning",
    iconBg: "bg-warning-subtle text-warning",
    bar: "bg-warning/75",
    iconPath: ["M12 8v4", "M12 16h.01", "M12 22a10 10 0 100-20 10 10 0 000 20z"],
  },
  info: {
    border: "border-info-border",
    stripe: "bg-info",
    iconBg: "bg-info-subtle text-info",
    bar: "bg-info/75",
    iconPath: ["M12 16v-4", "M12 8h.01", "M12 22a10 10 0 100-20 10 10 0 000 20z"],
  },
};

function ToastCard({ item }: { item: ToastItem }): ReactElement {
  const st = VARIANT_STYLES[item.variant];
  const isAssertive = item.variant === "error" || item.variant === "warning";

  return (
    <div
      role={isAssertive ? "alert" : "status"}
      aria-live={isAssertive ? "assertive" : "polite"}
      onMouseEnter={() => pauseToastTimer(item.id)}
      onMouseLeave={() => resumeToastTimer(item.id)}
      className={`nexa-toast-enter pointer-events-auto relative flex w-full overflow-hidden rounded-xl border ${st.border} bg-card text-card-foreground shadow-lg`}
    >
      <span aria-hidden="true" className={`w-1 shrink-0 ${st.stripe}`} />

      <div className="flex min-w-0 flex-1 items-start gap-3 px-3.5 py-3">
        <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${st.iconBg}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
            {st.iconPath.map((d) => (
              <path key={d} d={d} />
            ))}
          </svg>
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold leading-snug text-foreground">{item.title}</p>
          {item.description && (
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{item.description}</p>
          )}
          {item.action && (
            <button
              type="button"
              onClick={() => {
                item.action?.onClick();
                dismissToast(item.id);
              }}
              className="mt-2 inline-flex items-center rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground shadow-sm transition hover:bg-primary-hover"
            >
              {item.action.label}
            </button>
          )}
        </div>

        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => dismissToast(item.id)}
          className="rounded-md p-1 text-muted-foreground transition hover:bg-card-subtle hover:text-foreground"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
            <path d="M18 6L6 18" />
            <path d="M6 6l12 12" />
          </svg>
        </button>
      </div>

      <span
        aria-hidden="true"
        className={`nexa-toast-progress absolute bottom-0 left-1 right-0 h-[2px] origin-left ${st.bar}`}
        style={{ animationDuration: `${item.durationMs}ms` }}
      />
    </div>
  );
}

export function ToastViewport(): ReactElement | null {
  const toasts = useSyncExternalStore(subscribeToasts, getToastSnapshot, getServerToastSnapshot);
  if (toasts.length === 0) return null;

  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 print:hidden"
    >
      {toasts.map((item) => (
        <ToastCard key={item.id} item={item} />
      ))}
    </div>
  );
}
