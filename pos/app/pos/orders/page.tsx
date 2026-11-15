import type { ReactElement } from "react";
import { renderGuardedWorkspacePage } from "@/lib/auth/workspace-page";

export default function PosOrdersPage(): Promise<ReactElement> {
  return renderGuardedWorkspacePage({
    path: "/pos/orders",
    screenId: "D-02",
    requiredPermission: "orders.soft_lock",
    title: "Omnichannel Order Desk & Soft-Lock Hub",
    subtitle:
      "Order taking on behalf of assigned retailers with pure SQL timestamp soft-locks and route beat tracking.",
    highlights: [
      "Any-Customer Order Entry & Beat Routing",
      "Live SQL Soft-Lock Stock Reservation",
      "Credit Limit & Aging Pre-Order Checks",
      "Offline SFA Queue Synchronization",
    ],
  });
}
