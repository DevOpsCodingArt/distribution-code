import { Suspense, type ReactElement } from "react";
import { ExecutiveDashboardShell } from "@/components/company/dashboard/ExecutiveDashboardShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getExecutiveDashboardData } from "@/lib/company/dashboard/dashboard-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

async function ExecutiveDashboardData(): Promise<ReactElement> {
  const path = "/company";
  const initialData = await profileSsrPage(path, async () => {
    const session = await requirePageSession(
      getRoutePermissionByPath(path)?.requiredPermissions,
      path
    );
    return getExecutiveDashboardData(session, { range: "7D" });
  });

  return <ExecutiveDashboardShell initialData={initialData} />;
}

export default function CompanyDashboardPage(): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <ExecutiveDashboardData />
    </Suspense>
  );
}
