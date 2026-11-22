import type { ReactElement } from "react";
import { SalesDispatchShell } from "@/components/company/sales/SalesDispatchShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getSalesWorkspaceData } from "@/lib/company/sales/shop-workspace-queries";

export default async function CompanySalesPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}): Promise<ReactElement> {
  const path = "/company/sales";
  const [session, sp] = await Promise.all([
    requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path),
    searchParams,
  ]);
  const initialData = await getSalesWorkspaceData(session);

  return <SalesDispatchShell initialData={initialData} initialView={sp.view} />;
}
