import { Suspense, type ReactElement } from "react";
import { StorefrontInventoryShell } from "@/components/company/inventory/StorefrontInventoryShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getStorefrontInventoryData } from "@/lib/company/inventory/storefront-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

async function InventoryWorkspaceData(): Promise<ReactElement> {
  const path = "/company/inventory";
  const initialData = await profileSsrPage(path, async () => {
    const session = await requirePageSession(
      getRoutePermissionByPath(path)?.requiredPermissions,
      path
    );
    return getStorefrontInventoryData(session, { tab: "CATALOG" });
  });

  return <StorefrontInventoryShell initialData={initialData} />;
}

export default function CompanyInventoryPage(): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <InventoryWorkspaceData />
    </Suspense>
  );
}
