"use client";

import { useState, type ReactElement, type ReactNode, type RefObject } from "react";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "./ResponsiveSheet";

interface MobileFilterBarProps {
  searchValue: string;
  onSearchChange: (next: string) => void;
  searchPlaceholder: string;
  searchAriaLabel?: string;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  onSearchKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  activeFilterCount?: number;
  onResetFilters?: () => void;
  filterTitle?: string;
  desktopFilters?: ReactNode;
  mobileFilters?: ReactNode;
  rightSlot?: ReactNode;
}

export function MobileFilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  searchAriaLabel,
  searchInputRef,
  onSearchKeyDown,
  activeFilterCount = 0,
  onResetFilters,
  filterTitle = "Filter Records",
  desktopFilters,
  mobileFilters,
  rightSlot,
}: MobileFilterBarProps): ReactElement {
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={searchInputRef}
            type="search"
            enterKeyHint="search"
            aria-label={searchAriaLabel ?? searchPlaceholder}
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder={searchPlaceholder}
            className="min-h-11 w-full rounded-xl border border-input bg-input-background py-2 pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25 md:min-h-9 md:text-xs"
          />
        </div>

        {mobileFilters ? (
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className={`md:hidden inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
              activeFilterCount > 0
                ? "border-primary bg-primary-subtle text-primary"
                : "border-border bg-card text-foreground"
            }`}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4">
              <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
            </svg>
            <span>Filters</span>
            {activeFilterCount > 0 ? (
              <span className="rounded-full bg-primary px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary-foreground">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
        ) : null}

        {desktopFilters ? (
          <div className="hidden md:flex md:flex-wrap md:items-center md:gap-2">
            {desktopFilters}
          </div>
        ) : null}

        {rightSlot}
      </div>

      {mobileFilters ? (
        <ResponsiveSheet
          open={sheetOpen}
          title={filterTitle}
          subtitle="Adjust filters and tap Done"
          onClose={() => setSheetOpen(false)}
        >
          <ResponsiveSheetBody className="space-y-4">
            {mobileFilters}
          </ResponsiveSheetBody>
          <ResponsiveSheetFooter className="justify-between">
            {onResetFilters ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="min-h-11 rounded-xl border border-border bg-muted px-4 text-xs font-semibold text-foreground"
              >
                Reset
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="min-h-11 flex-1 rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground sm:flex-none"
            >
              Apply Filters
            </button>
          </ResponsiveSheetFooter>
        </ResponsiveSheet>
      ) : null}
    </>
  );
}
