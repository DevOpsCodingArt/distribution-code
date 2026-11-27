import { Suspense, type ReactElement } from "react";
import { StaffDirectoryShell } from "@/components/company/staff/StaffDirectoryShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getStaffWorkspaceData } from "@/lib/company/admin/staff-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

async function StaffWorkspaceData(): Promise<ReactElement> {
  const path = "/company/staff";
  const initialData = await profileSsrPage(path, async () => {
    const session = await requirePageSession(
      getRoutePermissionByPath(path)?.requiredPermissions,
      path
    );
    return getStaffWorkspaceData(session, { tab: "DIRECTORY" });
  });

  return <StaffDirectoryShell initialData={initialData} />;
}

export default function CompanyStaffPage(): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <StaffWorkspaceData />
    </Suspense>
  );
}
