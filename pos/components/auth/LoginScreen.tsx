"use client";

import { useEffect, useSyncExternalStore, type ReactElement } from "react";
import { AuthLoginForm } from "./AuthLoginForm";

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

export function LoginScreen(): ReactElement {
  const isDark = useSyncExternalStore(
    subscribeToDarkClass,
    getDarkSnapshot,
    getServerDarkSnapshot
  );

  useEffect(() => {
    document.documentElement.removeAttribute("style");
  }, []);

  function handleToggleTheme(): void {
    document.documentElement.removeAttribute("style");
    document.documentElement.classList.toggle("dark");
  }

  return (
    <div className="min-h-dvh flex flex-col bg-background text-foreground pt-safe pb-safe">
      <div className="flex justify-end px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={handleToggleTheme}
          aria-label="Toggle Light or Dark Theme"
          className="min-h-10 rounded-lg border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-card-subtle cursor-pointer transition-colors"
        >
          {isDark ? "Light Mode" : "Dark Mode"}
        </button>
      </div>

      <main className="flex-1 flex items-center justify-center px-4 pb-10">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
          <div className="mb-6 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm shrink-0">
              N
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-foreground leading-tight">
                Sign in to NexaPOS
              </h1>
              <p className="text-xs text-muted-foreground">
                Enter your Email, Phone, or Staff ID to continue.
              </p>
            </div>
          </div>

          <AuthLoginForm />
        </div>
      </main>
    </div>
  );
}
