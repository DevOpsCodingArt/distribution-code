"use client";

import Link from "next/link";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from "react";
import { AuthModal, type AuthMode } from "./AuthModal";
import { InteractiveOperator3D } from "./InteractiveOperator3D";

interface LandingPageProps {
  authenticatedHomeRoute?: string | null;
  authenticatedLabel?: string | null;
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

export function LandingPage({
  authenticatedHomeRoute = null,
  authenticatedLabel = null,
}: LandingPageProps): ReactElement {
  const isDark = useSyncExternalStore(
    subscribeToDarkClass,
    getDarkSnapshot,
    getServerDarkSnapshot
  );
  const [isAuthOpen, setIsAuthOpen] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<AuthMode>("login");

  useEffect(() => {
    document.documentElement.removeAttribute("style");
  }, []);

  function handleToggleTheme(): void {
    document.documentElement.removeAttribute("style");
    document.documentElement.classList.toggle("dark");
  }

  function openAuth(mode: AuthMode): void {
    setAuthMode(mode);
    setIsAuthOpen(true);
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Top Bar: Brand + Theme Toggle + Authentication Button */}
      <header className="border-b border-border bg-card">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-sm bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm">
              N
            </div>
            <span className="typo-h2 text-foreground">NexaPOS Cloud</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle Light or Dark Theme"
              className="px-3.5 py-2 rounded-sm typo-caption border border-border bg-card-subtle hover:bg-card-hover text-foreground cursor-pointer transition-colors"
            >
              {isDark ? "Light Mode" : "Dark Mode"}
            </button>

            {authenticatedHomeRoute ? (
              <Link
                href={authenticatedHomeRoute}
                className="px-4 py-2 rounded-sm typo-caption bg-primary hover:bg-primary-hover text-primary-foreground transition-colors"
              >
                Open Workspace
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuth("login")}
                className="px-4 py-2 rounded-sm typo-caption bg-primary hover:bg-primary-hover text-primary-foreground cursor-pointer transition-colors"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Single-Section Professional SaaS Hero with Interactive 3D Operator & POS Station */}
      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto px-6 py-10 w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left 6 Columns: Crisp SaaS Typography & Auth CTA */}
          <div className="lg:col-span-6 flex flex-col items-start">
            <span className="typo-mono-badge px-3 py-1 rounded-xs bg-primary-subtle text-primary border border-border mb-5">
              {authenticatedLabel
                ? `SIGNED IN · ${authenticatedLabel}`
                : "CLOUD DISTRIBUTION & HYBRID POS SAAS"}
            </span>

            <h1 className="typo-display text-foreground">
              Distribution, wholesale, and counter POS in one software.
            </h1>

            <p className="typo-body-lg text-muted-foreground mt-4 max-w-lg">
              Sign in or create your organization workspace to manage warehouse
              inventory, 3-tier counter billing, field orders, and accounting
              from any device.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              {authenticatedHomeRoute ? (
                <Link
                  href={authenticatedHomeRoute}
                  className="px-6 py-3 rounded-sm text-sm font-semibold bg-primary hover:bg-primary-hover text-primary-foreground transition-colors"
                >
                  Open Workspace
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuth("login")}
                  className="px-6 py-3 rounded-sm text-sm font-semibold bg-primary hover:bg-primary-hover text-primary-foreground cursor-pointer transition-colors"
                >
                  Sign In / Authenticate
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleTheme}
                className="px-5 py-3 rounded-sm text-sm font-semibold border border-border bg-card hover:bg-card-hover text-foreground cursor-pointer transition-colors"
              >
                Switch to {isDark ? "Light" : "Dark"} Theme
              </button>
            </div>
          </div>

          {/* Right 6 Columns: Interactive 3D Human Operator + POS & Carton Counter */}
          <div className="lg:col-span-6">
            <InteractiveOperator3D />
          </div>
        </div>
      </main>

      {/* Professional 2-Column SaaS Authentication Dialog */}
      <AuthModal
        isOpen={isAuthOpen}
        initialMode={authMode}
        onClose={() => setIsAuthOpen(false)}
      />
    </div>
  );
}
