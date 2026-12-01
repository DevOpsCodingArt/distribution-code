export type ThemePreference = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "nexapos_theme";
const THEME_CHANGE_EVENT = "nexapos:theme-change";

/**
 * Synchronous pre-hydration script injected into `<head>` in `app/layout.tsx`
 * so Dark / System preference applies before first paint with zero white flash.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k="${THEME_STORAGE_KEY}";var s=localStorage.getItem(k);var pref=(s==="dark"||s==="light"||s==="system")?s:"light";var isDark=pref==="dark"||(pref==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var root=document.documentElement;if(isDark){root.classList.add("dark");}else{root.classList.remove("dark");}root.dataset.themePref=pref;}catch(e){}})();`;

function normalizePreference(value: string | null | undefined): ThemePreference {
  if (value === "dark" || value === "light" || value === "system") {
    return value;
  }
  return "light";
}

export function resolveEffectiveDark(preference: ThemePreference): boolean {
  if (preference === "dark") return true;
  if (preference === "light") return false;
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyThemePreference(preference: ThemePreference): void {
  if (typeof document === "undefined") return;
  const isDark = resolveEffectiveDark(preference);
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.dataset.themePref = preference;
}

export function setThemePreference(preference: ThemePreference): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Ignore restricted storage environments.
  }
  applyThemePreference(preference);
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

export function cycleThemePreference(current: ThemePreference): ThemePreference {
  const next: ThemePreference =
    current === "light" ? "dark" : current === "dark" ? "system" : "light";
  setThemePreference(next);
  return next;
}

export function getThemePreferenceSnapshot(): ThemePreference {
  if (typeof window === "undefined") return "light";
  try {
    return normalizePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return normalizePreference(document.documentElement.dataset.themePref);
  }
}

export function getServerThemePreferenceSnapshot(): ThemePreference {
  return "light";
}

export function subscribeThemePreference(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onMediaChange = (): void => {
    const current = getThemePreferenceSnapshot();
    if (current === "system") {
      applyThemePreference("system");
    }
    onStoreChange();
  };
  const onStorage = (event: StorageEvent): void => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      applyThemePreference(getThemePreferenceSnapshot());
      onStoreChange();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  media.addEventListener("change", onMediaChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
    media.removeEventListener("change", onMediaChange);
  };
}
