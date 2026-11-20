import type { ReactElement } from "react";
import { StorefrontInventoryShell } from "@/components/company/inventory/StorefrontInventoryShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getStorefrontInventoryData } from "@/lib/company/inventory/storefront-queries";

export default async function CompanyInventoryPage(): Promise<ReactElement> {
  const path = "/company/inventory";
  const session = await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);
  const initialData = await getStorefrontInventoryData(session);

  return <StorefrontInventoryShell initialData={initialData} />;
}
