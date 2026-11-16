import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function PortalPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["portal.b2b_order", "portal.b2c_shop"],
    "/portal"
  );

  const isB2b =
    session.permissions.includes("portal.b2b_order") &&
    session.permissions.includes("pricing.view_wholesale");

  const subViews = isB2b
    ? ["Carton Bulk Catalog", "My Orders", "My Khata & Bills"]
    : ["Consumer Catalog (MRP Only)", "My Orders & Delivery"];

  return (
    <ModuleSectionFrame
      badge={isB2b ? "PORTAL · B2B RETAILER (SELF ONLY)" : "PORTAL · CONSUMER MRP (SELF ONLY)"}
      title={isB2b ? "B2B Retailer Ordering Portal" : "Storefront Catalog (MRP)"}
      description={
        isB2b
          ? "Place carton/pack wholesale orders and track your linked retailer Khata and invoices."
          : "Browse products at fixed END_USER_MRP prices and track your personal orders."
      }
      subViews={subViews}
    />
  );
}
