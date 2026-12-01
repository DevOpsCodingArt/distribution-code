"use client";

import { useEffect, type ReactElement } from "react";
import { ThemeSwitcher } from "@/components/shell/ThemeSwitcher";
import { AuthBrandShowcase } from "./AuthBrandShowcase";
import { AuthLoginForm } from "./AuthLoginForm";

export function LoginScreen(): ReactElement {
  useEffect(() => {
    document.documentElement.removeAttribute("style");
  }, []);

  return (
    <div className="min-h-dvh grid grid-cols-1 lg:grid-cols-12 bg-background text-foreground">
      <AuthBrandShowcase />

      <div className="lg:col-span-6 flex min-h-dvh flex-col bg-background pt-safe pb-safe">
        <header className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-8 border-b border-border/70 lg:border-b-0 bg-surface-header lg:bg-transparent">
          <div className="flex items-center gap-2.5 lg:invisible">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-xs shadow-card">
              N
            </div>
            <div>
              <p className="text-xs font-bold text-foreground leading-tight">
                NexaPOS Enterprise
              </p>
              <p className="text-[10px] font-mono text-muted-foreground">
                Distribution &amp; Hybrid POS
              </p>
            </div>
          </div>

          <ThemeSwitcher variant="segmented" />
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-8">
          <div className="w-full max-w-[440px] rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-elevated">
            <div className="mb-6 pb-5 border-b border-border-subtle">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary mb-3">
                Secure Terminal Access
              </div>
              <h1 className="text-xl font-bold tracking-tight text-foreground leading-tight">
                Sign in to your workspace
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">
                Enter your Email, Phone number, or Staff ID to continue.
              </p>
            </div>

            <AuthLoginForm />
          </div>
        </main>

        <footer className="px-4 py-3 sm:px-8 text-center text-[11px] text-muted-foreground">
          Protected by Tenant RLS &amp; Role-Based Access Control
        </footer>
      </div>
    </div>
  );
}
