import type { ReactElement } from "react";
import { FinanceTreasuryShell } from "@/components/company/finance/FinanceTreasuryShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getFinanceWorkspaceData } from "@/lib/company/finance/finance-queries";

export default async function CompanyFinancePage(): Promise<ReactElement> {
  const path = "/company/finance";
  const session = await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);
  const initialData = await getFinanceWorkspaceData(session);

  return <FinanceTreasuryShell initialData={initialData} />;
}
