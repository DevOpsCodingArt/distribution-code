import type { ReactElement } from "react";
import { AdminOverviewShell } from "@/components/admin/AdminOverviewShell";
import { getAdminOverview } from "@/lib/admin/admin-overview-query";
import { requireSuperAdminSession } from "@/lib/admin/super-admin-guard";

export default async function AdminOverviewPage(): Promise<ReactElement> {
  await requireSuperAdminSession();
  const initialData = await getAdminOverview();
  return <AdminOverviewShell initialData={initialData} />;
}
