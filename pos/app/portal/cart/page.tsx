import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function PortalCartPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["portal.b2b_order", "portal.b2c_shop"],
    "/portal/cart"
  );

  const isB2b =
    session.permissions.includes("portal.b2b_order") &&
    session.permissions.includes("pricing.view_wholesale");

  const subViews = isB2b
    ? [
        "Scheme Savings & Free Items",
        "Delivery Slot Countdown",
        "Credit Khata / Bank / Cash Tender",
      ]
    : ["Order Summary (MRP)", "Delivery Address", "Cash on Delivery"];

  return (
    <ModuleSectionFrame
      badge="PORTAL · CART & CHECKOUT (SELF ONLY)"
      title="Cart & Checkout"
      description={
        isB2b
          ? "Review carton quantities, applied B2B scheme discounts, and complete wholesale checkout."
          : "Review your cart at fixed END_USER_MRP pricing and place your order."
      }
      subViews={subViews}
    />
  );
}
