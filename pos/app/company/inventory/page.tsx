import type { ReactElement } from "react";
import { StorefrontInventoryShell } from "@/components/company/inventory/StorefrontInventoryShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getStorefrontInventoryData } from "@/lib/company/inventory/storefront-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

export default async function CompanyInventoryPage(): Promise<ReactElement> {
  const path = "/company/inventory";
  const initialData = await profileSsrPage(path, async () => {
    const session = await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);
    return getStorefrontInventoryData(session, { tab: "CATALOG" });
  });

  return <StorefrontInventoryShell initialData={initialData} />;
}
