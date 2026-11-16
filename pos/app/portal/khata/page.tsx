import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function PortalKhataPage(): Promise<ReactElement> {
  await requirePageSession(["portal.b2b_order"], "/portal/khata");

  return (
    <ModuleSectionFrame
      badge="PORTAL · B2B KHATA (SELF ONLY)"
      title="My Khata & Statements"
      description="Inspect your linked retailer credit limit, unpaid invoices, and ledger statements."
      subViews={["Credit Summary", "Unpaid Invoices", "Payment Proof"]}
    />
  );
}
