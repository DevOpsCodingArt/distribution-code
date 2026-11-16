"use client";

import { useRouter } from "next/navigation";
import {
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from "react";
import type { HydratedSessionPayload } from "@/lib/auth/session";

interface ShellActionsProps {
  activeTenantId: string;
  availableTenants: HydratedSessionPayload["availableTenants"];
  compact?: boolean;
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

export function ShellActions({
  activeTenantId,
  availableTenants,
  compact = false,
}: ShellActionsProps): ReactElement {
  const router = useRouter();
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
      router.push("/");
      router.refresh();
    } catch {
      signOutPendingRef.current = false;
      setActionError("Sign out failed.");
      setIsSigningOut(false);
    }
  }

  return (
    <div
      className={
        compact
          ? "flex flex-col gap-2 w-full"
          : "flex flex-wrap items-center gap-2"
      }
    >
      {actionError ? (
        <span className="text-xs text-destructive font-medium">
          {actionError}
        </span>
      ) : null}

      {availableTenants.length > 1 ? (
        <select
          aria-label="Switch store"
          disabled={isSwitching}
          value={activeTenantId}
          onChange={(e) => handleTenantChange(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-sm border border-border bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        >
          {availableTenants.map((tenant) => (
            <option key={tenant.tenantId} value={tenant.tenantId}>
              {tenant.tradeName}
            </option>
          ))}
        </select>
      ) : null}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleToggleTheme}
          className="px-2.5 py-1.5 rounded-sm text-xs font-medium border border-border bg-card text-foreground hover:bg-card-hover cursor-pointer transition-colors"
        >
          {isDark ? "Light" : "Dark"}
        </button>

        <button
          type="button"
          disabled={isSigningOut}
          onClick={handleSignOut}
          className="px-2.5 py-1.5 rounded-sm text-xs font-semibold border border-border bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground disabled:opacity-60 cursor-pointer transition-colors"
        >
          {isSigningOut ? "Signing out..." : "Sign Out"}
        </button>
      </div>
    </div>
  );
}
