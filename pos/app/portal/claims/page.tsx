import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function PortalClaimsPage(): Promise<ReactElement> {
  await requirePageSession(["portal.b2b_order"], "/portal/claims");

  return (
    <ModuleSectionFrame
      badge="PORTAL · B2B CLAIMS (SELF ONLY)"
      title="My Claims & Returns"
      description="Submit damaged or expired batch claims from your past invoices and track credit notes."
      subViews={["New Claim", "Open Claims", "Settled Credit Notes"]}
    />
  );
}
