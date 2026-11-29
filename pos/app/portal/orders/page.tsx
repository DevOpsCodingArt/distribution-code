import type { ReactElement } from "react";
import { PortalOrdersShell } from "@/components/portal/PortalOrdersShell";
import { requirePageSession } from "@/lib/auth/page-guard";
import { buildPortalContextFromSession } from "@/lib/portal/portal-guard";
import { listPortalOrders } from "@/lib/portal/portal-orders-query";

export default async function PortalOrdersPage(): Promise<ReactElement> {
  const session = await requirePageSession(["portal.b2b_order", "portal.b2c_shop"], "/portal/orders");
  const ctx = buildPortalContextFromSession(session, "ANY");
  if (!ctx) {
    return (
      <div className="rounded-2xl border border-warning-border bg-warning-subtle p-6 text-center text-xs text-foreground">
        Your buyer account is not linked to an active customer profile in this store.
      </div>
    );
  }
  const initialData = await listPortalOrders(ctx);
  return <PortalOrdersShell initialData={initialData} />;
}
