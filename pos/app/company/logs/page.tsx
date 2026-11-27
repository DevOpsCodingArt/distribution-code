import { Suspense, type ReactElement } from "react";
import { AuditLogsShell } from "@/components/company/logs/AuditLogsShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import {
  getAuditLogsWorkspaceData,
  parseAuditFiltersFromSearchParams,
} from "@/lib/company/admin/audit-service";
import { profileSsrPage } from "@/lib/perf/request-profiler";

async function AuditLogsWorkspaceData({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const path = "/company/logs";
  const { initialData, filters } = await profileSsrPage(path, async () => {
    const [session, rawSp] = await Promise.all([
      requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path),
      searchParams,
    ]);
    const parsedFilters = parseAuditFiltersFromSearchParams(rawSp);
    return {
      initialData: await getAuditLogsWorkspaceData(session, parsedFilters, { tab: "AUDIT" }),
      filters: parsedFilters,
    };
  });

  return <AuditLogsShell initialData={initialData} initialEntityId={filters.entityId ?? ""} />;
}

export default function CompanyLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <AuditLogsWorkspaceData searchParams={searchParams} />
    </Suspense>
  );
}
