import type { ReactElement } from "react";
import { AuditLogsShell } from "@/components/company/logs/AuditLogsShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getAuditLogsWorkspaceData } from "@/lib/company/admin/audit-service";

export default async function CompanyLogsPage(): Promise<ReactElement> {
  const path = "/company/logs";
  const session = await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);
  const initialData = await getAuditLogsWorkspaceData(session);

  return <AuditLogsShell initialData={initialData} />;
}
