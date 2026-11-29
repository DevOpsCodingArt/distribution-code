import type { ReactElement } from "react";
import { AdminPermissionsShell } from "@/components/admin/AdminPermissionsShell";
import { getAdminPermissionsCatalog } from "@/lib/admin/admin-catalog-audit-query";
import { requireSuperAdminSession } from "@/lib/admin/super-admin-guard";

export default async function AdminPermissionsPage(): Promise<ReactElement> {
  await requireSuperAdminSession();
  const initialData = await getAdminPermissionsCatalog();
  return <AdminPermissionsShell initialData={initialData} />;
}
