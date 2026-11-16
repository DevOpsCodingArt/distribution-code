import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function AdminTenantsPage(): Promise<ReactElement> {
  await requirePageSession(["admin.manage_tenants"], "/admin/tenants");

  return (
    <ModuleSectionFrame
      badge="SAAS PLATFORM · DISTRIBUTORS"
      title="Distributor Tenants"
      description="Create and manage distributor organizations, primary branches, and initial owners."
      subViews={["Distributor Directory", "Onboard Distributor", "Status Controls"]}
    />
  );
}
