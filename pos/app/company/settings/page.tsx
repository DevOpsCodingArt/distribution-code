import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanySettingsPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["rbac.manage_users", "settings.white_label"],
    "/company/settings"
  );

  const canRbac = session.permissions.includes("rbac.manage_users");
  const canWhiteLabel = session.permissions.includes("settings.white_label");

  const subViews = [
    ...(canRbac ? ["Staff Accounts", "Permission Groups & Overrides"] : []),
    ...(canWhiteLabel ? ["White-Label Branding & Locale", "Feature Toggles"] : []),
    "Maker-Checker Approvals",
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · TEAM & SETTINGS"
      title="Team, RBAC & White-Label Settings"
      description="Manage distributor staff logins, permission groups, per-user tab overrides, and store branding."
      subViews={subViews}
    />
  );
}
