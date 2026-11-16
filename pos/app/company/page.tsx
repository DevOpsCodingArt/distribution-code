import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyOverviewPage(): Promise<ReactElement> {
  await requirePageSession(["dashboard.view_kpi"], "/company");

  return (
    <ModuleSectionFrame
      badge="COMPANY · OVERVIEW"
      title="Distributor Overview"
      description="Live sales velocity, stock valuation, cash-in-hand, credit aging alerts, and pending approvals."
      subViews={["Daily KPIs", "Credit Alerts", "Pending Approvals"]}
    />
  );
}
