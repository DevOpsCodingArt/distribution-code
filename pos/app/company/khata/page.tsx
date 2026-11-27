import { Suspense, type ReactElement } from "react";
import { KhataLedgerShell } from "@/components/company/khata/KhataLedgerShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getKhataWorkspaceData } from "@/lib/company/finance/khata-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

async function KhataWorkspaceData(): Promise<ReactElement> {
  const path = "/company/khata";
  const initialData = await profileSsrPage(path, async () => {
    const session = await requirePageSession(
      getRoutePermissionByPath(path)?.requiredPermissions,
      path
    );
    return getKhataWorkspaceData(session, { tab: "CUSTOMERS" });
  });

  return <KhataLedgerShell initialData={initialData} />;
}

export default function CompanyKhataPage(): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <KhataWorkspaceData />
    </Suspense>
  );
}
