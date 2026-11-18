import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyStaffPage(): Promise<ReactElement> {
  const path = "/company/staff";
  await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);

  return (
    <ModuleSectionFrame
      badge="COMPANY · TEAM DIRECTORY"
      title="Team Members"
      description="Onboard and manage order takers, delivery drivers, van salesmen, cashiers, and warehouse staff."
      subViews={[
        "Team Directory",
        "Onboard Field & Counter Staff",
        "Branch, Beat & Vehicle Assignments",
      ]}
    />
  );
}
