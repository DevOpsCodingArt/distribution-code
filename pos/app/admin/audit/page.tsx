import type { ReactElement } from "react";
import { ModuleSectionFrame } from "@/components/shell/ModuleSectionFrame";
import { requirePageSession } from "@/lib/auth/page-guard";

export default async function AdminAuditPage(): Promise<ReactElement> {
  await requirePageSession(["admin.manage_tenants"], "/admin/audit");

  return (
    <ModuleSectionFrame
      badge="SAAS PLATFORM · AUDIT"
      title="System Audit & Health"
      description="Inspect active refresh sessions, sync outbox queues, and security events."
      subViews={["Session Tokens", "Sync Health"]}
    />
  );
}
