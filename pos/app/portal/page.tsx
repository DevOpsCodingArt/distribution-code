import type { ReactElement } from "react";
import { PortalCatalogShell } from "@/components/portal/PortalCatalogShell";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getPortalCatalog } from "@/lib/portal/portal-catalog-query";
import { buildPortalContextFromSession } from "@/lib/portal/portal-guard";

export default async function PortalHomePage(): Promise<ReactElement> {
  const session = await requirePageSession(["portal.b2b_order", "portal.b2c_shop"], "/portal");
  const ctx = buildPortalContextFromSession(session, "ANY");
  if (!ctx) {
    return (
      <div className="rounded-2xl border border-warning-border bg-warning-subtle p-6 text-center text-xs text-foreground">
        Your buyer account is not linked to an active customer profile in this store.
      </div>
    );
  }
  const initialData = await getPortalCatalog(ctx);
  return <PortalCatalogShell initialData={initialData} />;
}
