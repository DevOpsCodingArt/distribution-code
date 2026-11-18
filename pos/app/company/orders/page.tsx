import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyOrdersPage(): Promise<ReactElement> {
  const path = "/company/orders";
  await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);

  return (
    <ModuleSectionFrame
      badge="COMPANY · SALES ORDERS"
      title="Sales Orders"
      description="Field order taker bookings, portal orders, stock reservations, and invoice generation."
      subViews={[
        "Order Queue & Approvals",
        "New Trade / Consumer Order",
        "Invoice Generation",
      ]}
    />
  );
}
