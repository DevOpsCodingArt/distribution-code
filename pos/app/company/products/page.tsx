import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyProductsPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    [
      "inventory.blind_grn",
      "orders.soft_lock",
      "pos.counter_bill",
      "pricing.view_cost",
    ],
    "/company/products"
  );

  const canFloor = session.permissions.includes("pricing.view_floor");
  const subViews = [
    "Product Master & Barcodes",
    "Multi-UOM Conversions",
    "Product Bundles & Kits",
    ...(canFloor
      ? ["3-Tier Price Matrix & Floor MSP"]
      : ["Retailer & MRP Price Matrix"]),
    "Trade Schemes & Slabs",
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · CATALOG & PRICING"
      title="Catalog & Pricing"
      description="Manage master SKUs, barcodes, Carton/Dozen/Piece UOM rules, tier pricing, and BOGOF trade schemes."
      subViews={subViews}
    />
  );
}
