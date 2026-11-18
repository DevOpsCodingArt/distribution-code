import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyRbacPage(): Promise<ReactElement> {
  const path = "/company/rbac";
  await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);

  return (
    <ModuleSectionFrame
      badge="COMPANY · ACCESS CONTROL"
      title="Roles & Access Control"
      description="Configure permission groups, per-user granular overrides, access matrix, and maker-checker approvals."
      subViews={[
        "Permission Groups",
        "User Permission Overrides",
        "Maker-Checker Approvals",
      ]}
    />
  );
}
