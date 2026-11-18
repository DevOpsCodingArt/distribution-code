import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyDashboardPage(): Promise<ReactElement> {
  const path = "/company";
  await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);

  return (
    <ModuleSectionFrame
      badge="COMPANY · DASHBOARD"
      title="Executive Dashboard"
      description="Sales velocity, cash & receivables summary, low-stock & expiry alerts, and operational overview."
      subViews={[
        "Daily Sales & Cash KPIs",
        "Receivables & Overdue Alerts",
        "Low Stock & Near-Expiry Radar",
        "Pending Orders & Dispatches",
      ]}
    />
  );
}
