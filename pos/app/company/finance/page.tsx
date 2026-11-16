import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyFinancePage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["finance.roznamcha"],
    "/company/finance"
  );

  const canProfitView = session.permissions.includes("pricing.view_cost");
  const subViews = [
    "Daily Roznamcha (D-04)",
    "Customer & Supplier Khata",
    "Driver EOD Cash Handover",
    "PDC Cheque Vault",
    ...(canProfitView ? ["General Ledger & P&L"] : []),
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · D-04 FINANCE"
      title="Finance & Roznamcha"
      description="Cash-In / Cash-Out daybook, party Khata statements, driver EOD handover, and automated double-entry GL."
      subViews={subViews}
    />
  );
}
