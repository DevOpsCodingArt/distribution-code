import Link from "next/link";
import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function PortalAccountPage(): Promise<ReactElement> {
  const session = await requirePageSession(
    ["portal.b2b_order", "portal.b2c_shop"],
    "/portal/account"
  );

  const isB2b = session.permissions.includes("portal.b2b_order");
  const subViews = [
    "Buyer Profile & Delivery Address",
    "Connect Store via QR / Invite Code",
    ...(isB2b ? ["Assigned Order Taker Contact"] : []),
  ];

  return (
    <ModuleSectionFrame
      badge="PORTAL · ACCOUNT & STORES (SELF ONLY)"
      title="Account & Connected Stores"
      description="Manage your saved delivery address, connected distributors, and account security."
      subViews={subViews}
    >
      {isB2b ? (
        <div className="p-4 rounded-sm border border-border bg-card flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-foreground">
              Need to report damaged or expired stock?
            </p>
            <p className="text-xs text-muted-foreground">
              Open B2B Claims &amp; Returns directly from your account hub.
            </p>
          </div>
          <Link
            href="/portal/claims"
            className="px-3 py-1.5 rounded-sm text-xs font-medium bg-primary text-primary-foreground"
          >
            Open My Claims
          </Link>
        </div>
      ) : null}
    </ModuleSectionFrame>
  );
}
