import { Suspense, type ReactElement } from "react";
import { SettingsWorkspaceShell } from "@/components/company/settings/SettingsWorkspaceShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getSettingsWorkspaceData } from "@/lib/company/admin/settings-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

async function SettingsWorkspaceData(): Promise<ReactElement> {
  const path = "/company/settings";
  const initialData = await profileSsrPage(path, async () => {
    const session = await requirePageSession(
      getRoutePermissionByPath(path)?.requiredPermissions,
      path
    );
    return getSettingsWorkspaceData(session, { tab: "PROFILE" });
  });

  return <SettingsWorkspaceShell initialData={initialData} initialAnnouncements={[]} />;
}

export default function CompanySettingsPage(): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <SettingsWorkspaceData />
    </Suspense>
  );
}
