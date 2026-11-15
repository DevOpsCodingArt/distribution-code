import type { ReactElement } from "react";
import { renderGuardedWorkspacePage } from "@/lib/auth/workspace-page";

export default function DepotConsignmentPage(): Promise<ReactElement> {
  return renderGuardedWorkspacePage({
    path: "/depot/consignment",
    screenId: "W-03",
    requiredPermission: "depot.consignment",
    title: "Company Depot & 3PL Consignment Hub",
    subtitle:
      "Principal manufacturer stock tracking, segregated COMPANY_DEPOT_CONSIGNMENT balances, and expiry claim approvals.",
    highlights: [
      "Principal vs. Distributor Ownership Segregation",
      "Live Regional Depot Stock & Batch Visibility",
      "Consignment Transfer & Claim Inspection",
      "Cross-Tenant B2B Order Synchronization",
    ],
  });
}
