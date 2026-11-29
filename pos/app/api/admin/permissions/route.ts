import type { NextRequest } from "next/server";
import { getAdminPermissionsCatalog } from "@/lib/admin/admin-catalog-audit-query";
import { withSuperAdminApi } from "@/lib/admin/super-admin-guard";

export async function GET(request: NextRequest) {
  return withSuperAdminApi(request, async () => ({
    data: await getAdminPermissionsCatalog(),
  }));
}
