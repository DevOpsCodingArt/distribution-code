import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function AdminPlansPage(): Promise<ReactElement> {
  await requirePageSession(["admin.manage_tenants"], "/admin/plans");

  return (
    <ModuleSectionFrame
      badge="SAAS PLATFORM · PLANS"
      title="Plans & Feature Modules"
      description="Manage subscription tiers and tenant feature toggles across distributors."
      subViews={["Subscription Tiers", "Module Toggles"]}
    />
  );
}
