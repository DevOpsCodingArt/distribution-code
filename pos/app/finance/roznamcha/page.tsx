import type { ReactElement } from "react";
import { renderGuardedWorkspacePage } from "@/lib/auth/workspace-page";

export default function FinanceRoznamchaPage(): Promise<ReactElement> {
  return renderGuardedWorkspacePage({
    path: "/finance/roznamcha",
    screenId: "D-04",
    requiredPermission: "finance.roznamcha",
    title: "Daily Roznamcha, Party Khata & EOD Handover",
    subtitle:
      "Simple daily cash-in / cash-out register backed automatically by balanced double-entry General Ledger postings.",
    highlights: [
      "Cash Drawer Denominations & Shift Closing",
      "Customer Credit Khata & PDC Cheque Clearing",
      "Atomic Double-Entry Journal Posting",
      "Immutable Financial & Audit Trail",
    ],
  });
}
