import type { NextRequest } from "next/server";
import { getAdminOverview } from "@/lib/admin/admin-overview-query";
import { withSuperAdminApi } from "@/lib/admin/super-admin-guard";

export async function GET(request: NextRequest) {
  return withSuperAdminApi(request, async () => ({
    data: await getAdminOverview(),
  }));
}
