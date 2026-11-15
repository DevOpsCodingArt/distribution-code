import type { ReactElement } from "react";
import { renderGuardedWorkspacePage } from "@/lib/auth/workspace-page";

export default function B2cShopPage(): Promise<ReactElement> {
  return renderGuardedWorkspacePage({
    path: "/portal/shop",
    screenId: "B2C",
    requiredPermission: "portal.b2c_shop",
    title: "Storefront Catalog (End-User MRP)",
    subtitle:
      "Direct consumer storefront enforcing strict END_USER_MRP price privacy and self-only linked customer ordering.",
    highlights: [
      "Strict END_USER_MRP Pricing Isolation",
      "Zero Exposure of Retailer, Wholesale, or Cost Rates",
      "Self-Only Delivery Address & Order Tracking",
      "Digital QR Storefront Loyalty Checkouts",
    ],
  });
}
