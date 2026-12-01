"use client";

import { useSyncExternalStore, type ReactElement } from "react";
import {
  cycleThemePreference,
  getServerThemePreferenceSnapshot,
  getThemePreferenceSnapshot,
  setThemePreference,
  subscribeThemePreference,
  type ThemePreference,
} from "@/lib/client/theme-store";
import { UtilityIcon } from "./SidebarIcons";

interface ThemeSwitcherProps {
  variant?: "segmented" | "sidebar-compact" | "sidebar-icon" | "header-pill";
}

const OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Auto" },
];

const noopSubscribe = (): (() => void) => () => {};

function ThemeModeIcon({
  mode,
  className = "w-3.5 h-3.5",
}: {
  mode: ThemePreference;
  className?: string;
}): ReactElement {
  if (mode === "light") return <UtilityIcon kind="sun" className={className} />;
  if (mode === "dark") return <UtilityIcon kind="moon" className={className} />;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

export function ThemeSwitcher({
  variant = "segmented",
}: ThemeSwitcherProps): ReactElement {
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const storedPreference = useSyncExternalStore(
    subscribeThemePreference,
    getThemePreferenceSnapshot,
    getServerThemePreferenceSnapshot
  );
  const preference: ThemePreference = hydrated ? storedPreference : "light";

  if (variant === "sidebar-icon") {
    return (
      <button
        type="button"
        title={`Theme: ${preference} (click to cycle)`}
        aria-label={`Theme: ${preference}. Click to switch theme`}
        onClick={() => cycleThemePreference(preference)}
        className="w-10 h-9 rounded-sm flex items-center justify-center border border-sidebar-border bg-sidebar-accent text-sidebar-foreground hover:border-sidebar-ring cursor-pointer transition-colors"
      >
        <ThemeModeIcon mode={preference} className="w-4 h-4" />
      </button>
    );
  }

  if (variant === "sidebar-compact") {
    const label = preference === "light" ? "Light" : preference === "dark" ? "Dark" : "Auto";
    return (
      <button
        type="button"
        title={`Theme: ${preference} (click to cycle Light / Dark / System)`}
        aria-label={`Theme: ${preference}. Click to cycle theme`}
        onClick={() => cycleThemePreference(preference)}
        className="inline-flex min-h-11 md:min-h-0 items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg md:rounded-sm text-xs font-medium border border-sidebar-border bg-sidebar-accent text-sidebar-foreground hover:border-sidebar-ring cursor-pointer transition-colors"
      >
        <ThemeModeIcon mode={preference} className="w-4 h-4 md:w-3.5 md:h-3.5" />
        <span>{label}</span>
      </button>
    );
  }

  if (variant === "header-pill") {
    const label = preference === "light" ? "Light" : preference === "dark" ? "Dark" : "Auto";
    return (
      <button
        type="button"
        title={`Theme: ${preference} (click to cycle Light / Dark / System)`}
        aria-label={`Theme: ${preference}. Click to cycle theme`}
        onClick={() => cycleThemePreference(preference)}
        className="inline-flex min-h-11 min-w-11 md:min-h-8 md:min-w-0 items-center justify-center gap-1.5 md:px-2.5 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:bg-card-subtle cursor-pointer transition-colors shadow-card"
      >
        <ThemeModeIcon mode={preference} className="w-4 h-4 md:w-3.5 md:h-3.5 text-primary" />
        <span className="hidden md:inline">{label}</span>
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Color theme"
      className="inline-flex items-center rounded-lg border border-border bg-surface-recessed p-0.5 shadow-card"
    >
      {OPTIONS.map((opt) => {
        const active = preference === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            title={`Use ${opt.value} theme`}
            onClick={() => setThemePreference(opt.value)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
              active
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ThemeModeIcon mode={opt.value} className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
