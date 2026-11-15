import type { ReactElement } from "react";
import { renderGuardedWorkspacePage } from "@/lib/auth/workspace-page";

export default function WarehouseBlindGrnPage(): Promise<ReactElement> {
  return renderGuardedWorkspacePage({
    path: "/warehouse/blind-grn",
    screenId: "D-03",
    requiredPermission: "inventory.blind_grn",
    title: "Blind GRN & Warehouse Receiving Console",
    subtitle:
      "Unbiased physical carton counting, FEFO batch/expiry intake, and Damaged/Expired claim bucket segregation.",
    highlights: [
      "Blind Physical Count Against Supplier PO",
      "Mandatory Batch & Expiry Date Enforcement",
      "Fresh vs. Damaged vs. Expired Stock Buckets",
      "1-Click Principal Network ASN Receiving",
    ],
  });
}
