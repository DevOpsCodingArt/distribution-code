import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyOrdersPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["orders.soft_lock", "dispatch.manage_epod"],
    "/company/orders"
  );

  const canOrders = session.permissions.includes("orders.soft_lock");
  const canOverride = session.permissions.includes("orders.override_soft_lock");
  const canDispatch = session.permissions.includes("dispatch.manage_epod");

  const subViews = [
    ...(canOrders ? ["Order Queue", "Create Order"] : []),
    ...(canOverride ? ["Soft-Lock Overrides"] : []),
    ...(canDispatch ? ["Load Sheets & Route Manifest", "Driver e-POD"] : []),
    ...(canOrders ? ["Sales Invoices"] : []),
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · D-02 & M-03 ORDERS"
      title="Orders & Dispatch"
      description="Field/portal order queue, SQL soft-locks, load sheet batching, and route delivery e-POD."
      subViews={subViews}
    />
  );
}
