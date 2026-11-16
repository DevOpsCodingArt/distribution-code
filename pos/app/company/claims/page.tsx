import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyClaimsPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["claims.inspect", "inventory.blind_grn"],
    "/company/claims"
  );

  const canCost = session.permissions.includes("pricing.view_cost");
  const subViews = [
    "Customer RMA Requests",
    "Quarantine Inspection Grading",
    ...(canCost
      ? ["Supplier Claim Dossiers & Recovery"]
      : ["Supplier Claim Queue"]),
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · CLAIMS & RETURNS"
      title="Claims & Returns"
      description="Process downstream customer RMA claims, grade quarantine items, and track supplier claim recoveries."
      subViews={subViews}
    />
  );
}
