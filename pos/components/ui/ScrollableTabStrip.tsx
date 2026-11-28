"use client";

import type { ReactElement } from "react";

export interface ScrollableTabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number | null;
  visible?: boolean;
}

export function ScrollableTabStrip<T extends string = string>({
  tabs,
  activeId,
  onSelect,
  onHover,
  ariaLabel = "Section views",
  variant = "segmented",
  className = "",
}: {
  tabs: readonly ScrollableTabItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  onHover?: (id: T) => void;
  ariaLabel?: string;
  variant?: "segmented" | "pills";
  className?: string;
}): ReactElement {
  const visibleTabs = tabs.filter((t) => t.visible !== false);

  if (variant === "pills") {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={`flex items-center gap-1.5 overflow-x-auto whitespace-nowrap py-0.5 no-scrollbar ${className}`}
      >
        {visibleTabs.map((tab) => {
          const active = tab.id === activeId;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onMouseEnter={() => onHover?.(tab.id)}
              onClick={() => onSelect(tab.id)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors md:min-h-8 ${
                active
                  ? "border-primary bg-primary text-primary-foreground shadow-xs"
                  : "border-border-subtle bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && tab.count !== null ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-card-subtle text-foreground"
                  }`}
                >
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex items-center gap-1 overflow-x-auto whitespace-nowrap rounded-2xl border border-border-subtle bg-card p-1 shadow-xs no-scrollbar ${className}`}
    >
      {visibleTabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onMouseEnter={() => onHover?.(tab.id)}
            onClick={() => onSelect(tab.id)}
            className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors md:min-h-8 ${
              active
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-card-subtle hover:text-foreground"
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && tab.count !== null ? (
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                  active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-card-subtle text-foreground"
                }`}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
