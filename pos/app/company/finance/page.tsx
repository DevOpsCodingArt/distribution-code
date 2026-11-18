import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyFinancePage(): Promise<ReactElement> {
  const path = "/company/finance";
  const session = await requirePageSession(
    getRoutePermissionByPath(path)?.requiredPermissions,
    path
  );

  const canProfitView = session.permissions.includes("pricing.view_cost");
  const subViews = [
    "Daily Cashbook (Roznamcha)",
    "Expenses & Vouchers",
    "Cheque Vault (PDC)",
    "EOD Cash Handover",
    ...(canProfitView ? ["Chart of Accounts & Trial Balance"] : []),
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · FINANCE"
      title="Finance & Treasury"
      description="Daily cashbook (Roznamcha), operational expenses, cheque vault, EOD cash handover, and general ledger."
      subViews={subViews}
    />
  );
}
