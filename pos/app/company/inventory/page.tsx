import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyInventoryPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["inventory.blind_grn"],
    "/company/inventory"
  );

  const canCost = session.permissions.includes("pricing.view_cost");
  const subViews = [
    "Warehouses & Stock (6 Buckets)",
    "Blind GRN Receiving (D-03)",
    ...(canCost ? ["Local Suppliers & Purchase Orders"] : []),
    "FEFO Batches & Expiry Radar",
    "Inter-Godown Transfers & Audits",
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · D-03 WAREHOUSE"
      title="Warehouse & Purchases"
      description="Manage warehouse stock buckets, Blind GRN intake, local supplier POs, and FEFO expiry batches."
      subViews={subViews}
    />
  );
}
