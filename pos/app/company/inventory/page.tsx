import type { ReactElement } from "react";
import { InventoryWorkbenchShell } from "@/components/company/inventory/InventoryWorkbenchShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getCatalogTabData } from "@/lib/company/inventory/catalog-queries";
import { getInitialStockTabData } from "@/lib/company/inventory/wms-queries";

export default async function CompanyInventoryPage(): Promise<ReactElement> {
  const path = "/company/inventory";
  const session = await requirePageSession(
    getRoutePermissionByPath(path)?.requiredPermissions,
    path
  );
  const [initialStock, initialCatalog] = await Promise.all([
    getInitialStockTabData(session),
    getCatalogTabData(session),
  ]);

  return (
    <div className="space-y-4">
      <div className="border-b border-border pb-3">
        <div className="text-[11px] font-bold uppercase tracking-wider text-primary">
          Company · Inventory &amp; WMS
        </div>
        <h1 className="text-xl font-bold text-foreground">Inventory, Catalog &amp; Warehouse Operations</h1>
      </div>
      <InventoryWorkbenchShell initialStock={initialStock} initialCatalog={initialCatalog} />
    </div>
  );
}
