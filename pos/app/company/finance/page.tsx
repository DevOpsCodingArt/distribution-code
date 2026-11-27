import type { ReactElement } from "react";
import { FinanceTreasuryShell } from "@/components/company/finance/FinanceTreasuryShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getFinanceWorkspaceData } from "@/lib/company/finance/finance-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

export default async function CompanyFinancePage(): Promise<ReactElement> {
  const path = "/company/finance";
  const initialData = await profileSsrPage(path, async () => {
    const session = await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);
    return getFinanceWorkspaceData(session, { tab: "ROZNAMCHA" });
  });

  return <FinanceTreasuryShell initialData={initialData} />;
}
