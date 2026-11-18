import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { getRoutePermissionByPath } from "@/config/route-permissions";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyDispatchPage(): Promise<ReactElement> {
  const path = "/company/dispatch";
  await requirePageSession(getRoutePermissionByPath(path)?.requiredPermissions, path);

  return (
    <ModuleSectionFrame
      badge="COMPANY · DISPATCH & FLEET"
      title="Dispatch & Fleet"
      description="Vehicle load sheets, driver route manifests, doorstep e-POD delivery confirmation, and COD collection."
      subViews={[
        "Load Sheet & Pick List",
        "Driver Route Manifest",
        "e-POD & COD Settlement",
      ]}
    />
  );
}
