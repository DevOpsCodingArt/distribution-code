import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyCustomersPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["orders.scope_any_customer", "orders.soft_lock"],
    "/company/customers"
  );

  const subViews = [
    "Customer 360 Directory",
    "4-Factor Credit Rules",
    "Trade Schemes & Special Rates",
    ...(session.brandConfig.enableOrderTakerSfa
      ? ["Route Beats (PJP)", "Field Targets"]
      : []),
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · CUSTOMERS"
      title="Customers & Schemes"
      description="Manage B2B Kirana/retailer accounts, credit aging limits, trade schemes, and sales beats."
      subViews={subViews}
    />
  );
}
