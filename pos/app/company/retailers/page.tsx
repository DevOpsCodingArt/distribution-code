import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyRetailersPage(): Promise<ReactElement> {
  const path = "/company/retailers";
  await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);

  return (
    <ModuleSectionFrame
      badge="COMPANY · TRADE ACCOUNTS"
      title="Wholesale & Retail Accounts"
      description="Manage wholesalers, business retailers, sub-distributors, credit rules, special rates, and route beats."
      subViews={[
        "Trade Account Directory",
        "Credit Limits & Tier Rates",
        "Route Beats Assignment",
      ]}
    />
  );
}
