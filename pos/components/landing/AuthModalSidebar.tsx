"use client";

import type { ReactElement } from "react";
import type { AuthMode } from "./AuthModal";

interface AuthModalSidebarProps {
  mode: AuthMode;
}

export function AuthModalSidebar({
  mode,
}: AuthModalSidebarProps): ReactElement {
  return (
    <aside className="hidden md:flex md:col-span-5 bg-sidebar text-sidebar-foreground border-r border-sidebar-border p-7 flex-col justify-between">
      <div>
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-xs bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs">
            N
          </div>
          <span className="font-semibold text-sm tracking-tight text-sidebar-foreground">
            NexaPOS Cloud
          </span>
        </div>

        <h3 className="typo-h1 text-sidebar-foreground mt-6">
          {mode === "login"
            ? "Sign in to your workspace."
            : "Get your workspace provisioned."}
        </h3>

        <p className="text-xs text-sidebar-muted leading-relaxed mt-3">
          {mode === "login"
            ? "Use your assigned staff credentials, customer account, or organization login to access your dashboard."
            : "Reach out to our onboarding team via WhatsApp, email, or the contact form to set up your custom organization workspace."}
        </p>

        {mode === "contact" && (
          <div className="mt-6 flex flex-col gap-2.5">
            <a
              href="https://wa.me/923001234567"
              target="_blank"
              rel="noopener noreferrer"
              className="p-3 rounded-sm bg-sidebar-accent hover:border-primary border border-sidebar-border flex items-center justify-between transition-colors"
            >
              <div>
                <div className="text-[11px] font-mono text-success font-semibold">
                  WHATSAPP ONBOARDING
                </div>
                <div className="text-xs font-semibold text-sidebar-foreground mt-0.5 font-mono">
                  +92 300 1234567
                </div>
              </div>
              <span className="text-xs font-semibold text-primary">
                Chat →
              </span>
            </a>

            <a
              href="mailto:support@nexapos.cloud"
              className="p-3 rounded-sm bg-sidebar-accent hover:border-primary border border-sidebar-border flex items-center justify-between transition-colors"
            >
              <div>
                <div className="text-[11px] font-mono text-info font-semibold">
                  DIRECT EMAIL
                </div>
                <div className="text-xs font-semibold text-sidebar-foreground mt-0.5 font-mono">
                  support@nexapos.cloud
                </div>
              </div>
              <span className="text-xs font-semibold text-primary">
                Email →
              </span>
            </a>
          </div>
        )}
      </div>
    </aside>
  );
}
