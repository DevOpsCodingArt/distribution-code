import type { ReactElement } from "react";
import { renderGuardedWorkspacePage } from "@/lib/auth/workspace-page";

export default function DispatchPage(): Promise<ReactElement> {
  return renderGuardedWorkspacePage({
    path: "/dispatch",
    screenId: "M-03",
    requiredPermission: "dispatch.manage_epod",
    title: "Delivery Route Manifest & e-POD Portal",
    subtitle:
      "Vehicle load-out verification, GPS shop sequence stops, COD collection tracking, and return-stock reconciliation.",
    highlights: [
      "Loaded Sheet Carton & Unit Reconciliation",
      "Sequence-Ordered Beat Drop Manifest",
      "Digital Signature & Photo e-POD Capture",
      "Cash-on-Delivery Handover Verification",
    ],
  });
}
