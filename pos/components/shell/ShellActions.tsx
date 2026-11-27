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
    if (!nextTenantId || nextTenantId === activeTenantId || isSwitching) {
      return;
    }

    setActionError(null);
    setIsSwitching(true);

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
        setActionError(json.error?.message ?? "Failed to switch store.");
        setIsSwitching(false);
        return;
      }

      abortAllWorkspaceFetches();
      queryClient.clear();
      router.push(json.data.homeRoute);
      router.refresh();
    } catch {
      setActionError("Network error switching store.");
      setIsSwitching(false);
    }
  }

  async function handleSignOut(): Promise<void> {
    if (isSigningOut || signOutPendingRef.current) {
      return;
    }
    signOutPendingRef.current = true;
    setActionError(null);
    setIsSigningOut(true);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        signOutPendingRef.current = false;
        setActionError("Sign out failed.");
        setIsSigningOut(false);
        return;
      }
      abortAllWorkspaceFetches();
      queryClient.clear();
      router.push("/");
      router.refresh();
    } catch {
      signOutPendingRef.current = false;
      setActionError("Sign out failed.");
      setIsSigningOut(false);
    }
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

  const selectTone = compact
    ? "w-full px-2.5 py-1.5 text-xs rounded-sm border border-sidebar-border bg-sidebar-accent text-sidebar-foreground focus:outline-none focus:ring-2 focus:ring-sidebar-ring"
    : "px-2.5 py-1.5 text-xs rounded-sm border border-border bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-ring";
  const btnTone = compact
    ? "inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-medium border border-sidebar-border bg-sidebar-accent text-sidebar-foreground hover:border-sidebar-ring cursor-pointer transition-colors"
    : "inline-flex items-center justify-center gap-1.5 w-9 h-9 md:w-auto md:h-auto md:px-2.5 md:py-1.5 rounded-sm text-xs font-medium border border-border bg-card text-foreground hover:bg-card-hover cursor-pointer transition-colors";
  const logoutTone = compact
    ? "inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-semibold border border-sidebar-border bg-destructive/15 text-destructive hover:bg-destructive hover:text-destructive-foreground disabled:opacity-60 cursor-pointer transition-colors"
    : "inline-flex items-center justify-center gap-1.5 w-9 h-9 md:w-auto md:h-auto md:px-2.5 md:py-1.5 rounded-sm text-xs font-semibold border border-border bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground disabled:opacity-60 cursor-pointer transition-colors";

  return (
    <div className={compact ? "flex flex-col gap-2 w-full" : "flex flex-wrap items-center gap-2"}>
      {actionError ? (
        <span className="text-xs text-destructive font-medium">{actionError}</span>
      ) : null}

      {availableTenants.length > 1 ? (
        <select
          aria-label="Switch store"
          disabled={isSwitching}
          value={activeTenantId}
          onChange={(e) => handleTenantChange(e.target.value)}
          className={selectTone}
        >
          {availableTenants.map((tenant) => (
            <option key={tenant.tenantId} value={tenant.tenantId}>
              {tenant.tradeName}
            </option>
          ))}
        </select>
      ) : null}

      <div className={compact ? "grid grid-cols-2 gap-1.5" : "flex items-center gap-2"}>
        <button
          type="button"
          aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
          title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
          onClick={handleToggleTheme}
          className={btnTone}
        >
          <UtilityIcon kind={isDark ? "sun" : "moon"} className="w-4 h-4 md:w-3.5 md:h-3.5" />
          <span className="hidden md:inline">{isDark ? "Light" : "Dark"}</span>
        </button>

        <button
          type="button"
          aria-label="Sign Out"
          title="Sign Out"
          disabled={isSigningOut}
          onClick={handleSignOut}
          className={logoutTone}
        >
          <UtilityIcon kind="logout" className="w-4 h-4 md:w-3.5 md:h-3.5" />
          <span className="hidden md:inline">
            {isSigningOut ? "Signing out..." : "Sign Out"}
          </span>
        </button>
      </div>
    </div>
  );
}
