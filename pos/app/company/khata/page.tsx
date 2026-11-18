import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyKhataPage(): Promise<ReactElement> {
  const path = "/company/khata";
  await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);

  return (
    <ModuleSectionFrame
      badge="COMPANY · PARTY LEDGERS"
      title="Party Ledgers & Collections"
      description="Customer and supplier Khata ledgers, payment collections, overdue aging recovery, and statements."
      subViews={[
        "Customer Receivables (Khata)",
        "Supplier Payables",
        "Overdue Aging & Recovery",
        "Returnable Assets Ledger",
      ]}
    />
  );
}
