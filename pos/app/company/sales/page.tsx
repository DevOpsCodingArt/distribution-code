import { Suspense, type ReactElement } from "react";
import { SalesDispatchShell } from "@/components/company/sales/SalesDispatchShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getSalesWorkspaceData } from "@/lib/company/sales/shop-workspace-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

async function SalesWorkspaceData({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}): Promise<ReactElement> {
  const path = "/company/sales";
  const { initialData, sp } = await profileSsrPage(path, async () => {
    const [session, resolvedSp] = await Promise.all([
      requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path),
      searchParams,
    ]);
    const isOrdersInitial =
      resolvedSp.view === "orders" ||
      resolvedSp.view === "queue" ||
      resolvedSp.view === "dispatch";
    return {
      initialData: await getSalesWorkspaceData(session, {
        tab: isOrdersInitial ? "ORDERS" : undefined,
      }),
      sp: resolvedSp,
    };
  });

  return <SalesDispatchShell initialData={initialData} initialView={sp.view} />;
}

export default function CompanySalesPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <SalesWorkspaceData searchParams={searchParams} />
    </Suspense>
  );
}
