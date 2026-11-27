import type { ReactElement } from "react";
import { AuditLogsShell } from "@/components/company/logs/AuditLogsShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import {
  getAuditLogsWorkspaceData,
  parseAuditFiltersFromSearchParams,
} from "@/lib/company/admin/audit-service";
import { profileSsrPage } from "@/lib/perf/request-profiler";

export default async function CompanyLogsPage({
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
