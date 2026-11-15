import type { ReactElement } from "react";
import { renderGuardedWorkspacePage } from "@/lib/auth/workspace-page";

export default function AdminPage(): Promise<ReactElement> {
  return renderGuardedWorkspacePage({
    path: "/admin",
    screenId: "ADMIN",
    requiredPermission: "admin.manage_tenants",
    title: "SaaS Super Admin & Tenant Governance",
    subtitle:
      "Multi-tenant store onboarding, subscription plans, white-label domain health, and platform RBAC auditing.",
    highlights: [
      "Tenant Directory & Onboarding Provisioning",
      "Subscription Plan & Feature Module Flags",
      "Cross-Tenant Brand & Domain Health",
      "Global RBAC Catalog & Permission Audits",
    ],
  });
}
