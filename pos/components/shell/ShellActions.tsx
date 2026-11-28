"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from "react";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { abortAllWorkspaceFetches } from "@/lib/client/abort-registry";
import { resetBellStore } from "@/lib/notifications/bell-store";
import { UtilityIcon } from "./SidebarIcons";

interface ShellActionsProps {
  activeTenantId: string;
  availableTenants: HydratedSessionPayload["availableTenants"];
  compact?: boolean;
  collapsed?: boolean;
}

function subscribeToDarkClass(onStoreChange: () => void): () => void {
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getDarkSnapshot(): boolean {
  return document.documentElement.classList.contains("dark");
}

function getServerDarkSnapshot(): boolean {
  return false;
}

async function requestTenantSwitch(
  nextTenantId: string
): Promise<{ ok: true; homeRoute: string } | { ok: false; message: string }> {
  try {
    const response = await fetch("/api/auth/switch-tenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId: nextTenantId }),
    });
    const json = (await response.json()) as {
      success: boolean;
      data: { homeRoute: string } | null;
      error: { message: string } | null;
    };
    if (!response.ok || !json.success || !json.data?.homeRoute) {
      return { ok: false, message: json.error?.message ?? "Failed to switch store." };
    }
    return { ok: true, homeRoute: json.data.homeRoute };
  } catch {
    return { ok: false, message: "Network error switching store." };
  }
}

async function requestLogout(): Promise<boolean> {
  try {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    return response.ok;
  } catch {
    return false;
  }
}

function resolveActionStyles(compact: boolean): {
  wrapper: string;
  row: string;
  labelVis: string;
  selectTone: string;
  btnTone: string;
  logoutTone: string;
} {
  if (compact) {
    return {
      wrapper: "flex flex-col gap-2 w-full",
      row: "grid grid-cols-2 gap-2 md:gap-1.5",
      labelVis: "inline",
      selectTone:
        "min-h-11 md:min-h-0 w-full px-3 md:px-2.5 py-2 md:py-1.5 text-xs rounded-lg md:rounded-sm border border-sidebar-border bg-sidebar-accent text-sidebar-foreground focus:outline-none focus:ring-2 focus:ring-sidebar-ring",
      btnTone:
        "inline-flex min-h-11 md:min-h-0 items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg md:rounded-sm text-xs font-medium border border-sidebar-border bg-sidebar-accent text-sidebar-foreground hover:border-sidebar-ring cursor-pointer transition-colors",
      logoutTone:
        "inline-flex min-h-11 md:min-h-0 items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg md:rounded-sm text-xs font-semibold border border-sidebar-border bg-destructive/15 text-destructive hover:bg-destructive hover:text-destructive-foreground disabled:opacity-60 cursor-pointer transition-colors",
    };
  }
  return {
    wrapper: "flex flex-wrap items-center gap-2",
    row: "flex items-center gap-2",
    labelVis: "hidden md:inline",
    selectTone:
      "min-h-11 md:min-h-0 px-2.5 py-1.5 text-xs rounded-lg md:rounded-sm border border-border bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-ring",
    btnTone:
      "inline-flex min-h-11 min-w-11 md:min-h-0 md:min-w-0 items-center justify-center gap-1.5 md:px-2.5 md:py-1.5 rounded-lg md:rounded-sm text-xs font-medium border border-border bg-card text-foreground hover:bg-card-hover cursor-pointer transition-colors",
    logoutTone:
      "inline-flex min-h-11 min-w-11 md:min-h-0 md:min-w-0 items-center justify-center gap-1.5 md:px-2.5 md:py-1.5 rounded-lg md:rounded-sm text-xs font-semibold border border-border bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground disabled:opacity-60 cursor-pointer transition-colors",
  };
}

function CollapsedActionColumn({
  isDark,
  isSigningOut,
  onToggleTheme,
  onSignOut,
}: {
  isDark: boolean;
  isSigningOut: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
}): ReactElement {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
        aria-label="Toggle theme"
        onClick={onToggleTheme}
        className="w-10 h-9 rounded-sm flex items-center justify-center border border-sidebar-border bg-sidebar-accent text-sidebar-foreground hover:border-sidebar-ring cursor-pointer transition-colors"
      >
        <UtilityIcon kind={isDark ? "sun" : "moon"} />
      </button>

      <button
        type="button"
        title="Sign Out"
        aria-label="Sign Out"
        disabled={isSigningOut}
        onClick={onSignOut}
        className="w-10 h-9 rounded-sm flex items-center justify-center border border-sidebar-border bg-destructive/15 text-destructive hover:bg-destructive hover:text-destructive-foreground disabled:opacity-60 cursor-pointer transition-colors"
      >
        <UtilityIcon kind="logout" />
      </button>
    </div>
  );
}

export function ShellActions({
  activeTenantId,
  availableTenants,
  compact = false,
  collapsed = false,
}: ShellActionsProps): ReactElement {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isDark = useSyncExternalStore(
    subscribeToDarkClass,
    getDarkSnapshot,
    getServerDarkSnapshot
  );
  const [isSwitching, setIsSwitching] = useState<boolean>(false);
  const [isSigningOut, setIsSigningOut] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const signOutPendingRef = useRef<boolean>(false);

  function handleToggleTheme(): void {
    document.documentElement.classList.toggle("dark");
  }

  async function handleTenantChange(nextTenantId: string): Promise<void> {
    if (!nextTenantId || nextTenantId === activeTenantId || isSwitching) return;
    setActionError(null);
    setIsSwitching(true);
    const res = await requestTenantSwitch(nextTenantId);
    if (!res.ok) {
      setActionError(res.message);
      setIsSwitching(false);
      return;
    }
    abortAllWorkspaceFetches();
    queryClient.clear();
    resetBellStore();
    router.push(res.homeRoute);
    router.refresh();
  }

  async function handleSignOut(): Promise<void> {
    if (isSigningOut || signOutPendingRef.current) return;
    signOutPendingRef.current = true;
    setActionError(null);
    setIsSigningOut(true);
    const ok = await requestLogout();
    if (!ok) {
      signOutPendingRef.current = false;
      setActionError("Sign out failed.");
      setIsSigningOut(false);
      return;
    }
    abortAllWorkspaceFetches();
    queryClient.clear();
    resetBellStore();
    router.push("/");
    router.refresh();
  }

  if (collapsed) {
    return (
      <CollapsedActionColumn
        isDark={isDark}
        isSigningOut={isSigningOut}
        onToggleTheme={handleToggleTheme}
        onSignOut={handleSignOut}
      />
    );
  }

  const styles = resolveActionStyles(compact);
  const themeLabel = isDark ? "Switch to Light Mode" : "Switch to Dark Mode";

  return (
    <div className={styles.wrapper}>
      {actionError ? (
        <span className="text-xs text-destructive font-medium">{actionError}</span>
      ) : null}

      {availableTenants.length > 1 ? (
        <select
          aria-label="Switch store"
          disabled={isSwitching}
          value={activeTenantId}
          onChange={(e) => void handleTenantChange(e.target.value)}
          className={styles.selectTone}
        >
          {availableTenants.map((tenant) => (
            <option key={tenant.tenantId} value={tenant.tenantId}>
              {tenant.tradeName}
            </option>
          ))}
        </select>
      ) : null}

      <div className={styles.row}>
        <button
          type="button"
          aria-label={themeLabel}
          title={themeLabel}
          onClick={handleToggleTheme}
          className={styles.btnTone}
        >
          <UtilityIcon kind={isDark ? "sun" : "moon"} className="w-4 h-4 md:w-3.5 md:h-3.5" />
          <span className={styles.labelVis}>{isDark ? "Light" : "Dark"}</span>
        </button>

        <button
          type="button"
          aria-label="Sign Out"
          title="Sign Out"
          disabled={isSigningOut}
          onClick={() => void handleSignOut()}
          className={styles.logoutTone}
        >
          <UtilityIcon kind="logout" className="w-4 h-4 md:w-3.5 md:h-3.5" />
          <span className={styles.labelVis}>
            {isSigningOut ? "Signing out..." : "Sign Out"}
          </span>
        </button>
      </div>
    </div>
  );
}
