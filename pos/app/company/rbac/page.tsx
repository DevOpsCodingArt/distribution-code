import type { ReactElement } from "react";
import { RbacWorkspaceShell } from "@/components/company/rbac/RbacWorkspaceShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getRbacWorkspaceData } from "@/lib/company/admin/rbac-queries";

export default async function CompanyRbacPage(): Promise<ReactElement> {
  const path = "/company/rbac";
  const session = await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);
  const initialData = await getRbacWorkspaceData(session);

  return <RbacWorkspaceShell initialData={initialData} />;
}
