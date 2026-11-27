import type { ReactElement } from "react";
import { TradeAccountsShell } from "@/components/company/directory/TradeAccountsShell";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { listTradeDirectoryData } from "@/lib/company/directory/directory-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

export default async function CompanyRetailersPage(): Promise<ReactElement> {
  const path = "/company/retailers";
  const initialData = await profileSsrPage(path, async () => {
    const session = await requirePageSession(
      getRoutePermissionByPath(path)?.requiredPermissions,
      path
    );
    return listTradeDirectoryData(session);
  });

  return (
    <ModuleSectionFrame
      badge="COMPANY · TRADE ACCOUNTS"
      title="Wholesale & Retail Accounts"
      description="Manage wholesalers, business retailers, sub-distributors, credit rules, route beats, and B2B portal access."
      subViews={[
        "Trade Account Directory",
        "Credit Limits & Tier Rates",
        "Route Beats Assignment",
      ]}
    >
      <TradeAccountsShell initialData={initialData} />
    </ModuleSectionFrame>
  );
}
