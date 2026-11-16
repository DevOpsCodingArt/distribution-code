import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyOrdersPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["orders.soft_lock"],
    "/company/orders"
  );

  const canOverride = session.permissions.includes("orders.override_soft_lock");
  const subViews = [
    "Omnichannel Order Queue",
    "Create Phone / Field Order",
    ...(canOverride ? ["Soft-Lock Priority Overrides"] : []),
    "Sales Invoices & Reprints",
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · D-02 ORDERS"
      title="Orders Desk"
      description="Omnichannel order queue from Field SFA, B2B, and B2C channels with SQL soft-lock tracking."
      subViews={subViews}
    />
  );
}
