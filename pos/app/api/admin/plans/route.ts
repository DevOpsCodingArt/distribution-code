import type { NextRequest } from "next/server";
import { getAdminPlansWorkspace } from "@/lib/admin/admin-plans-service";
import { updateAdminTenant } from "@/lib/admin/admin-tenants-service";
import { withSuperAdminApi } from "@/lib/admin/super-admin-guard";

export async function GET(request: NextRequest) {
  return withSuperAdminApi(request, async () => ({
    data: await getAdminPlansWorkspace(),
  }));
}

export async function PATCH(request: NextRequest) {
  return withSuperAdminApi(request, async (session, meta) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      data: await updateAdminTenant(session, body, meta),
    };
  });
}
