import type { ReactElement } from "react";
import { PortalCartShell } from "@/components/portal/PortalCartShell";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getPortalCart } from "@/lib/portal/portal-cart-service";
import { buildPortalContextFromSession } from "@/lib/portal/portal-guard";

export default async function PortalCartPage(): Promise<ReactElement> {
  const session = await requirePageSession(["portal.b2b_order", "portal.b2c_shop"], "/portal/cart");
  const ctx = buildPortalContextFromSession(session, "ANY");
  if (!ctx) {
    return (
      <div className="rounded-2xl border border-warning-border bg-warning-subtle p-6 text-center text-xs text-foreground">
        Your buyer account is not linked to an active customer profile in this store.
      </div>
    );
  }
  const initialData = await getPortalCart(ctx);
  return <PortalCartShell initialData={initialData} />;
}
