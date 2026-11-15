import Link from "next/link";
import type { CSSProperties, ReactElement } from "react";
import { ROUTE_PERMISSIONS, type ScreenId } from "@/config/route-permissions";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { WorkspaceHeaderActions } from "./WorkspaceHeaderActions";

export interface WorkspaceShellProps {
  session: HydratedSessionPayload;
  activePath: string;
  screenId: ScreenId | "UNAUTHORIZED";
  title: string;
  subtitle: string;
  highlights: readonly string[];
}

export function WorkspaceShell({
  session,
  activePath,
  screenId,
  title,
  subtitle,
  highlights,
}: WorkspaceShellProps): ReactElement {
  const isRtl = session.preferredLocale === "ur";
  const tenantThemeVars = {
    "--primary": session.brandConfig.themePrimaryHex,
    "--primary-hover": session.brandConfig.themePrimaryHex,
    "--ring": session.brandConfig.themePrimaryHex,
    "--secondary": session.brandConfig.themeSecondaryHex,
  } as CSSProperties;

  const accessibleRoutes = ROUTE_PERMISSIONS.filter((rule) =>
    session.permissions.includes(rule.requiredPermission)
  );

  const visiblePricing = session.permissions.filter((perm) =>
    perm.startsWith("pricing.")
  );

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      style={tenantThemeVars}
      className="min-h-screen flex flex-col bg-background text-foreground"
    >
      <header className="sticky top-0 z-20 border-b border-border bg-card">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="w-8 h-8 rounded-sm bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm"
            >
              {session.brandConfig.displayBrandName.slice(0, 1).toUpperCase()}
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  {session.brandConfig.displayBrandName}
                </span>
                <span className="typo-mono-badge px-2 py-0.5 rounded-xs border border-border bg-card-subtle text-muted-foreground">
                  {session.activeTenantSlug}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {session.fullName} · {session.roleType}
                {session.activeBranchName ? ` · ${session.activeBranchName}` : ""}
              </p>
            </div>
          </div>

          <WorkspaceHeaderActions
            activeTenantId={session.activeTenantId}
            availableTenants={session.availableTenants}
          />
        </div>

        {accessibleRoutes.length > 0 ? (
          <nav
            aria-label="Workspace Modules"
            className="border-t border-border bg-card-subtle"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center gap-2">
              {accessibleRoutes.map((route) => {
                const isCurrent = route.path === activePath;
                return (
                  <Link
                    key={route.path}
                    href={route.path}
                    className={`px-3 py-1 rounded-xs text-xs font-medium border transition-colors ${
                      isCurrent
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-foreground border-border hover:bg-card-hover"
                    }`}
                  >
                    {route.screenId} · {route.shortTitle}
                  </Link>
                );
              })}
            </div>
          </nav>
        ) : null}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-4 content-start">
        <section className="lg:col-span-8 p-5 rounded-sm border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="typo-mono-badge px-2.5 py-1 rounded-xs bg-primary-subtle text-primary border border-border">
              SCREEN {screenId}
            </span>
            <span className="typo-mono-badge px-2.5 py-1 rounded-xs bg-card-subtle text-muted-foreground border border-border">
              ORDER SCOPE:{" "}
              {session.orderScope === "SELF_ONLY" ? "SELF ONLY" : "ANY CUSTOMER"}
            </span>
          </div>

          <h1 className="typo-h1 text-foreground">{title}</h1>
          <p className="typo-body text-muted-foreground mt-2">{subtitle}</p>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {highlights.map((item) => (
              <div
                key={item}
                className="p-3 rounded-sm border border-border bg-card-subtle text-xs text-foreground"
              >
                {item}
              </div>
            ))}
          </div>
        </section>

        <aside className="lg:col-span-4 p-5 rounded-sm border border-border bg-card flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-foreground">
            Session &amp; RBAC Identity
          </h2>
          <dl className="grid grid-cols-2 gap-y-2 text-xs">
            <dt className="text-muted-foreground">Staff Code</dt>
            <dd className="text-foreground font-mono text-right">
              {session.employeeCode ?? "EXTERNAL"}
            </dd>
            <dt className="text-muted-foreground">Locale / Dir</dt>
            <dd className="text-foreground font-mono text-right">
              {session.preferredLocale} ({isRtl ? "RTL" : "LTR"})
            </dd>
            <dt className="text-muted-foreground">Linked Customer</dt>
            <dd className="text-foreground font-mono text-right truncate">
              {session.linkedCustomerId ?? "None"}
            </dd>
            <dt className="text-muted-foreground">Price Access</dt>
            <dd className="text-foreground font-mono text-right">
              {session.roleType === "B2C_END_USER_BUYER"
                ? "END_USER_MRP ONLY"
                : visiblePricing.length > 0
                  ? `${visiblePricing.length} tiers`
                  : "Standard"}
            </dd>
          </dl>

          <div className="pt-3 border-t border-border">
            <p className="text-xs font-medium text-muted-foreground mb-2">
              Granted Permissions ({session.permissions.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {session.permissions.map((perm) => (
                <span
                  key={perm}
                  className="px-2 py-0.5 rounded-xs text-[11px] font-mono bg-card-subtle text-foreground border border-border"
                >
                  {perm}
                </span>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
