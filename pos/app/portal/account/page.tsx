import type { ReactElement } from "react";
import { PortalAccountShell } from "@/components/portal/PortalAccountShell";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getPortalAccount } from "@/lib/portal/portal-account-service";
import { buildPortalContextFromSession } from "@/lib/portal/portal-guard";

export default async function PortalAccountPage(): Promise<ReactElement> {
  const session = await requirePageSession(["portal.b2b_order", "portal.b2c_shop"], "/portal/account");
  const ctx = buildPortalContextFromSession(session, "ANY");
  if (!ctx) {
    return (
      <div className="rounded-2xl border border-warning-border bg-warning-subtle p-6 text-center text-xs text-foreground">
        Your buyer account is not linked to an active customer profile in this store.
      </div>
    );
  }
  const initialData = await getPortalAccount(ctx);
  return <PortalAccountShell initialData={initialData} />;
}
