import type { ReactElement } from "react";
import { renderGuardedWorkspacePage } from "@/lib/auth/workspace-page";

export default function B2bPortalPage(): Promise<ReactElement> {
  return renderGuardedWorkspacePage({
    path: "/portal/b2b",
    screenId: "W-02",
    requiredPermission: "portal.b2b_order",
    title: "B2B Retailer Self-Service Order Portal",
    subtitle:
      "Dedicated self-ordering storefront locked strictly to your linked retailer customer account and wholesale tiers.",
    highlights: [
      "Self-Only Linked Customer Khata & Aging",
      "Carton / Pack / Piece Multi-UOM Bulk Pad",
      "Contracted Retailer & Scheme Pricing",
      "1-Click Repeat Order & Invoice History",
    ],
  });
}
