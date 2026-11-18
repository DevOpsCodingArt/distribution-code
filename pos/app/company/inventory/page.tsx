import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyInventoryPage(): Promise<ReactElement> {
  const path = "/company/inventory";
  const session = await requirePageSession(
    getRoutePermissionByPath(path)?.requiredPermissions,
    path
  );

  const canCost = session.permissions.includes("pricing.view_cost");
  const subViews = [
    "Stock On Hand & Batches (FEFO)",
    "Products, Multi-UOM & Tier Pricing",
    ...(canCost ? ["Stock Intake (Suppliers & GRN)"] : ["Opening Stock Intake"]),
    "Warehouses, Bins & Transfers",
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · INVENTORY"
      title="Inventory Management"
      description="Manage products, multi-UOM conversions, tier prices, stock intake, warehouses, batches, and live balances."
      subViews={subViews}
    />
  );
}
