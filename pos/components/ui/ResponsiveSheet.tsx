"use client";

import type { ReactElement, ReactNode } from "react";

interface ResponsiveSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  closeDisabled?: boolean;
  variant?: "drawer" | "dialog";
  desktopWidthClass?: string;
  mobileFullScreen?: boolean;
  headerExtra?: ReactNode;
  zIndexClass?: string;
  children: ReactNode;
}

export function ResponsiveSheet({
  open,
  title,
  subtitle,
  onClose,
  closeDisabled = false,
  variant = "drawer",
  desktopWidthClass = "md:max-w-xl",
  mobileFullScreen = false,
  headerExtra,
  zIndexClass = "z-50",
  children,
}: ResponsiveSheetProps): ReactElement | null {
  if (!open) return null;

  const isDialog = variant === "dialog";
  const outerAlign = isDialog
    ? "items-end md:items-center md:justify-center md:p-4"
    : "items-end md:items-stretch md:justify-end";

  const mobileSize = mobileFullScreen
    ? "h-dvh rounded-none pt-safe"
    : "max-h-[92dvh] rounded-t-2xl";

  const desktopShape = isDialog
    ? `md:h-auto md:max-h-[90dvh] md:rounded-2xl md:border md:border-border-strong ${desktopWidthClass}`
    : `md:h-full md:max-h-none md:rounded-none md:rounded-l-2xl md:border-0 md:border-s-2 md:border-border-strong ${desktopWidthClass}`;

  return (
    <div className={`fixed inset-0 ${zIndexClass} flex ${outerAlign}`}>
      <button
        type="button"
        aria-label={`Close ${title}`}
        disabled={closeDisabled}
        onClick={() => {
          if (!closeDisabled) onClose();
        }}
        className="fixed inset-0 cursor-default bg-backdrop backdrop-blur-xs"
      />
      <dialog
        open
        aria-modal="true"
        aria-label={title}
        className={`relative inset-auto z-10 m-0 flex w-full max-w-none flex-col overflow-hidden border-0 border-t-2 border-border-strong bg-card p-0 text-card-foreground shadow-elevated ${mobileSize} ${desktopShape}`}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-border bg-surface-header px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-foreground">{title}</h2>
            {subtitle ? (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerExtra}
            <button
              type="button"
              aria-label="Close panel"
              disabled={closeDisabled}
              onClick={onClose}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-card-subtle px-3 text-sm font-bold text-foreground transition-colors hover:bg-muted disabled:opacity-50 md:min-h-8 md:min-w-8 md:px-2.5 md:text-xs"
            >
              ×
            </button>
          </div>
        </div>
        {children}
      </dialog>
    </div>
  );
}

export function ResponsiveSheetBody({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}): ReactElement {
  return (
    <div className={`min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 ${className}`}>
      {children}
    </div>
  );
}

export function ResponsiveSheetFooter({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}): ReactElement {
  return (
    <div
      className={`shrink-0 flex items-center justify-end gap-2 border-t border-border bg-surface-header px-4 pt-3 pb-safe-bar sm:px-5 sm:py-3.5 ${className}`}
    >
      {children}
    </div>
  );
}
