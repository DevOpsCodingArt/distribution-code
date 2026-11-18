import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyLogsPage(): Promise<ReactElement> {
  const path = "/company/logs";
  await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);

  return (
    <ModuleSectionFrame
      badge="COMPANY · AUDIT TRAIL"
      title="Audit Trail & Sessions"
      description="Inspect immutable activity logs with actor metadata, before/after JSON diffs, and active staff login sessions."
      subViews={[
        "Immutable Audit Trail",
        "Before / After JSON Diff Inspector",
        "Active Login Sessions",
      ]}
    />
  );
}
