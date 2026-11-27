import type { ReactElement } from "react";
import { AuditLogsShell } from "@/components/company/logs/AuditLogsShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import {
  getAuditLogsWorkspaceData,
  parseAuditFiltersFromSearchParams,
} from "@/lib/company/admin/audit-service";

export default async function CompanyLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const path = "/company/logs";
  const session = await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);
  const filters = parseAuditFiltersFromSearchParams(await searchParams);
  const initialData = await getAuditLogsWorkspaceData(session, filters);

  return <AuditLogsShell initialData={initialData} initialEntityId={filters.entityId ?? ""} />;
}
