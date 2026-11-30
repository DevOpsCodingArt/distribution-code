import { Suspense, type ReactElement } from "react";
import { RbacWorkspaceShell, type RbacTab } from "@/components/company/rbac/RbacWorkspaceShell";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getRbacWorkspaceData } from "@/lib/company/admin/rbac-queries";
import { profileSsrPage } from "@/lib/perf/request-profiler";

function resolveRbacInitialTab(raw: string | undefined, canManage: boolean): RbacTab {
  const upper = raw?.toUpperCase();
  if (upper === "APPROVALS") return "APPROVALS";
  if ((upper === "OVERRIDES" || upper === "MATRIX") && canManage) return upper;
  return canManage ? "GROUPS" : "APPROVALS";
}

async function RbacWorkspaceData({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}): Promise<ReactElement> {
  const path = "/company/rbac";
  const { initialData, initialTab } = await profileSsrPage(path, async () => {
    const [session, sp] = await Promise.all([
      requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path),
      searchParams,
    ]);
    const canManage = session.permissions.includes("rbac.manage_users");
    const tab = resolveRbacInitialTab(sp.tab, canManage);
    return {
      initialData: await getRbacWorkspaceData(session, { tab: tab === "MATRIX" ? "GROUPS" : tab }),
      initialTab: tab,
    };
  });

  return <RbacWorkspaceShell initialData={initialData} initialTab={initialTab} />;
}

export default function CompanyRbacPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}): ReactElement {
  return (
    <Suspense fallback={<div className="min-h-[360px]" aria-hidden="true" />}>
      <RbacWorkspaceData searchParams={searchParams} />
    </Suspense>
  );
}
