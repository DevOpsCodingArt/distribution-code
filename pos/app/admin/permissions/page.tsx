import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function AdminPermissionsPage(): Promise<ReactElement> {
  await requirePageSession(["admin.manage_tenants"], "/admin/permissions");

  return (
    <ModuleSectionFrame
      badge="SAAS PLATFORM · RBAC"
      title="Global RBAC Catalog"
      description="Audit global module.action permissions and system default permission groups."
      subViews={["Permission Catalog", "Default Role Templates"]}
    />
  );
}
