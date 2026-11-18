import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyPosPage(): Promise<ReactElement> {
  const path = "/company/pos";
  await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);

  return (
    <ModuleSectionFrame
      badge="COMPANY · POINT OF SALE"
      title="Point of Sale"
      description="Counter billing for direct consumers and trade buyers, receipts, returns, and cashier shift handover."
      subViews={[
        "Counter Billing Terminal",
        "Hold / Recall Parked Bills",
        "Counter Returns & Shift Close",
      ]}
    />
  );
}
