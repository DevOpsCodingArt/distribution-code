import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function AdminOverviewPage(): Promise<ReactElement> {
  await requirePageSession(["admin.manage_tenants"], "/admin");

  return (
    <ModuleSectionFrame
      badge="SAAS PLATFORM · OVERVIEW"
      title="Platform Overview"
      description="Monitor active distributor workspaces, subscription mix, and platform health."
      subViews={["Tenant Metrics", "Active Terminals", "System Health"]}
    />
  );
}
