import type { ReactElement } from "react";
import { renderGuardedWorkspacePage } from "@/lib/auth/workspace-page";

export default function DashboardPage(): Promise<ReactElement> {
  return renderGuardedWorkspacePage({
    path: "/dashboard",
    screenId: "W-04",
    requiredPermission: "dashboard.view_kpi",
    title: "Executive BI & Branch Command Center",
    subtitle:
      "Real-time revenue splits, branch stock valuation, overdue Khata aging alerts, and white-label tenant rules.",
    highlights: [
      "Distributor vs. Company Depot Stock Summary",
      "Live Counter POS & Field Order Velocity",
      "Cashier EOD Reconciliation & Approval Queue",
      "White-Label Branding & Staff RBAC Governance",
    ],
  });
}
