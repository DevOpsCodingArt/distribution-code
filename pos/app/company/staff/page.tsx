import type { ReactElement } from "react";
import { StaffDirectoryShell } from "@/components/company/staff/StaffDirectoryShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getStaffWorkspaceData } from "@/lib/company/admin/staff-queries";

export default async function CompanyStaffPage(): Promise<ReactElement> {
  const path = "/company/staff";
  const session = await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);
  const initialData = await getStaffWorkspaceData(session);

  return <StaffDirectoryShell initialData={initialData} />;
}
