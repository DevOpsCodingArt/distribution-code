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
    "Product Catalog & UOM",
    "Stock Balances (6 Buckets)",
    "Blind GRN Receiving (D-03)",
    ...(canCost ? ["Purchase Orders & Cost", "Local Suppliers"] : []),
    "FEFO Batches & Expiry",
    "Customer Claims & Quarantine",
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · D-03 INVENTORY"
      title="Products & Stock"
      description="Distributor catalog, multi-UOM packing, Blind GRN intake, FEFO batch tracking, and RMA inspection."
      subViews={subViews}
    />
  );
}
