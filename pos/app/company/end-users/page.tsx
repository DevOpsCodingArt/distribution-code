import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyEndUsersPage(): Promise<ReactElement> {
  const path = "/company/end-users";
  await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);

  return (
    <ModuleSectionFrame
      badge="COMPANY · CONSUMERS"
      title="Direct Consumers"
      description="Manage direct B2C consumers (MRP & VIP), delivery addresses, loyalty balances, and storefront accounts."
      subViews={[
        "Consumer Directory",
        "VIP Members & Loyalty",
        "Storefront Account Access",
      ]}
    />
  );
}
