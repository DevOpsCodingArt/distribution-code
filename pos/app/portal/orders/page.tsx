import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function PortalOrdersPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["portal.b2b_order", "portal.b2c_shop"],
    "/portal/orders"
  );

  const isB2b = session.permissions.includes("portal.b2b_order");

  return (
    <ModuleSectionFrame
      badge="PORTAL · MY ORDERS (SELF ONLY)"
      title="My Orders & Delivery Tracking"
      description={
        isB2b
          ? "Track your wholesale orders from confirmation through dispatch and delivery."
          : "Track your active orders and delivery progress."
      }
      subViews={["Active Orders", "Delivered History"]}
    />
  );
}
