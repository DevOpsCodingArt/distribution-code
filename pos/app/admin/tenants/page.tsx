import type { ReactElement } from "react";
import { AdminTenantsShell } from "@/components/admin/AdminTenantsShell";
import { listAdminTenants } from "@/lib/admin/admin-tenants-service";
import { requireSuperAdminSession } from "@/lib/admin/super-admin-guard";

export default async function AdminTenantsPage(): Promise<ReactElement> {
  await requireSuperAdminSession();
  const initialData = await listAdminTenants();
  return <AdminTenantsShell initialData={initialData} />;
}
