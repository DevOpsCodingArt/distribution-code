import type { ReactElement } from "react";
import { RbacWorkspaceShell } from "@/components/company/rbac/RbacWorkspaceShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getRbacWorkspaceData } from "@/lib/company/admin/rbac-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

export default async function CompanyRbacPage(): Promise<ReactElement> {
  const path = "/company/rbac";
  const initialData = await profileSsrPage(path, async () => {
    const session = await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);
    const defaultTab = session.permissions.includes("rbac.manage_users") ? "GROUPS" : "APPROVALS";
    return getRbacWorkspaceData(session, { tab: defaultTab });
  });

  return <RbacWorkspaceShell initialData={initialData} />;
}
