import { Suspense, type ReactElement } from "react";
import { TradeAccountsShell } from "@/components/company/directory/TradeAccountsShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { listTradeDirectoryData } from "@/lib/company/directory/directory-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

async function RetailersWorkspaceData(): Promise<ReactElement> {
  const path = "/company/retailers";
  const initialData = await profileSsrPage(path, async () => {
    const session = await requirePageSession(
      getRoutePermissionByPath(path)?.requiredPermissions,
      path
    );
    return listTradeDirectoryData(session);
  });

  return <TradeAccountsShell initialData={initialData} />;
}

export default function CompanyRetailersPage(): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <RetailersWorkspaceData />
    </Suspense>
  );
}
