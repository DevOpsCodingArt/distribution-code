import type { ReactElement } from "react";
import { AdminAuditShell } from "@/components/admin/AdminAuditShell";
import { getAdminAuditWorkspace } from "@/lib/admin/admin-catalog-audit-query";
import { requireSuperAdminSession } from "@/lib/admin/super-admin-guard";

export default async function AdminAuditPage(): Promise<ReactElement> {
  await requireSuperAdminSession();
  const initialData = await getAdminAuditWorkspace();
  return <AdminAuditShell initialData={initialData} />;
}
