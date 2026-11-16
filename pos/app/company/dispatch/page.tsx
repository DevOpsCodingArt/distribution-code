import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function CompanyDispatchPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["dispatch.manage_epod"],
    "/company/dispatch"
  );

  const canBuildLoadSheets = session.permissions.includes("orders.soft_lock");
  const subViews = [
    ...(canBuildLoadSheets ? ["Load Sheet Builder", "Gate Pass"] : []),
    "Assigned Route Manifest",
    "Driver e-POD & COD Collection (M-03)",
  ];

  return (
    <ModuleSectionFrame
      badge="COMPANY · M-03 DISPATCH"
      title="Dispatch & e-POD"
      description="Vehicle load sheets, stop-by-stop route manifest, OTP/signature delivery proof, and COD tagging."
      subViews={subViews}
    />
  );
}
