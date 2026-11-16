import type { CSSProperties, ReactElement, ReactNode } from "react";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { ShellActions } from "./ShellActions";

interface PortalShellProps {
  session: HydratedSessionPayload;
  children: ReactNode;
}

/**
 * Clean sidebar-free shell for external B2B/B2C Customer Portal (`/portal`).
 */
export function PortalShell({
  session,
  children,
}: PortalShellProps): ReactElement {
  const isRtl = session.preferredLocale === "ur";
  const themeVars = {
    "--primary": session.brandConfig.themePrimaryHex,
    "--primary-hover": session.brandConfig.themePrimaryHex,
    "--ring": session.brandConfig.themePrimaryHex,
    "--secondary": session.brandConfig.themeSecondaryHex,
  } as CSSProperties;

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      style={themeVars}
      className="min-h-screen flex flex-col bg-background text-foreground"
    >
      <header className="sticky top-0 z-20 border-b border-border bg-card">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-sm bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm">
              {session.brandConfig.displayBrandName.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">
                {session.brandConfig.displayBrandName}
              </p>
              <p className="text-xs text-muted-foreground">
                {session.fullName} ·{" "}
                {session.roleType === "B2C_END_USER_BUYER"
                  ? "Shopfront (MRP)"
                  : "B2B Buyer (Self Only)"}
              </p>
            </div>
          </div>

          <ShellActions
            activeTenantId={session.activeTenantId}
            availableTenants={session.availableTenants}
          />
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
        {children}
      </main>
    </div>
  );
}
