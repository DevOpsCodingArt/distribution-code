import type { ReactElement } from "react";
import { PortalKhataShell } from "@/components/portal/PortalKhataShell";
import { requirePageSession } from "@/lib/auth/page-guard";
import { buildPortalContextFromSession } from "@/lib/portal/portal-guard";
import { getPortalKhata } from "@/lib/portal/portal-khata-query";

export default async function PortalKhataPage(): Promise<ReactElement> {
  const session = await requirePageSession(["portal.b2b_order"], "/portal/khata");
  const ctx = buildPortalContextFromSession(session, "B2B_ONLY");
  if (!ctx) {
    return (
      <div className="rounded-2xl border border-warning-border bg-warning-subtle p-6 text-center text-xs text-foreground">
        Khata access requires an active linked B2B retailer profile.
      </div>
    );
  }
  const initialData = await getPortalKhata(ctx);
  return <PortalKhataShell initialData={initialData} />;
}
