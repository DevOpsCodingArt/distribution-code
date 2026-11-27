import { Suspense, type ReactElement } from "react";
import { DirectConsumersShell } from "@/components/company/directory/DirectConsumersShell";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { listConsumersDirectoryData } from "@/lib/company/directory/directory-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

async function EndUsersWorkspaceData(): Promise<ReactElement> {
  const path = "/company/end-users";
  const initialData = await profileSsrPage(path, async () => {
    const session = await requirePageSession(
      getRoutePermissionByPath(path)?.requiredPermissions,
      path
    );
    return listConsumersDirectoryData(session);
  });

  return <DirectConsumersShell initialData={initialData} />;
}

export default function CompanyEndUsersPage(): ReactElement {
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
    >
      <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
        <EndUsersWorkspaceData />
      </Suspense>
    </ModuleSectionFrame>
  );
}
