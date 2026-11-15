import type { ReactElement } from "react";
import { renderGuardedWorkspacePage } from "@/lib/auth/workspace-page";

export default function PosCounterPage(): Promise<ReactElement> {
  return renderGuardedWorkspacePage({
    path: "/pos/counter",
    screenId: "D-01",
    requiredPermission: "pos.counter_bill",
    title: "Hybrid Counter POS Terminal",
    subtitle:
      "0ms barcode billing across Retailer, Wholesaler, and End-User price tiers with F1-F10 keyboard ergonomics.",
    highlights: [
      "Sub-50ms Barcode Scan & Batch FEFO Selection",
      "3-Tier Dynamic Pricing + Floor Price Guard",
      "Split Cash / Bank / Credit Khata Tenders",
      "80mm ESC/POS Bilingual Receipt Output",
    ],
  });
}
