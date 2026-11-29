import type { ReactElement } from "react";
import { AdminPlansShell } from "@/components/admin/AdminPlansShell";
import { getAdminPlansWorkspace } from "@/lib/admin/admin-plans-service";
import { requireSuperAdminSession } from "@/lib/admin/super-admin-guard";

export default async function AdminPlansPage(): Promise<ReactElement> {
  await requireSuperAdminSession();
  const initialData = await getAdminPlansWorkspace();
  return <AdminPlansShell initialData={initialData} />;
}
