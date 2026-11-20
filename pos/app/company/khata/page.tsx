import type { ReactElement } from "react";
import { KhataLedgerShell } from "@/components/company/khata/KhataLedgerShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getKhataWorkspaceData } from "@/lib/company/finance/khata-queries";

export default async function CompanyKhataPage(): Promise<ReactElement> {
  const path = "/company/khata";
  const session = await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);
  const initialData = await getKhataWorkspaceData(session);

  return <KhataLedgerShell initialData={initialData} />;
}
