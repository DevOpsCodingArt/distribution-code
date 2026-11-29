import type { ReactElement } from "react";
import { PortalClaimsShell } from "@/components/portal/PortalClaimsShell";
import { requirePageSession } from "@/lib/auth/page-guard";
import { listPortalClaimsWorkspace } from "@/lib/portal/portal-claims-service";
import { buildPortalContextFromSession } from "@/lib/portal/portal-guard";

export default async function PortalClaimsPage(): Promise<ReactElement> {
  const session = await requirePageSession(["portal.b2b_order"], "/portal/claims");
  const ctx = buildPortalContextFromSession(session, "B2B_ONLY");
  if (!ctx) {
    return (
      <div className="rounded-2xl border border-warning-border bg-warning-subtle p-6 text-center text-xs text-foreground">
        Claims &amp; RMA access requires an active linked B2B retailer profile.
      </div>
    );
  }
  const initialData = await listPortalClaimsWorkspace(ctx);
  return <PortalClaimsShell initialData={initialData} />;
}
