import type { NextRequest } from "next/server";
import {
  createDistributorTenant,
  listAdminTenants,
  updateAdminTenant,
} from "@/lib/admin/admin-tenants-service";
import { withSuperAdminApi } from "@/lib/admin/super-admin-guard";

export async function GET(request: NextRequest) {
  return withSuperAdminApi(request, async () => {
    const sp = request.nextUrl.searchParams;
    return {
      data: await listAdminTenants({
        search: sp.get("search"),
        status: sp.get("status"),
        plan: sp.get("plan"),
      }),
    };
  });
}

export async function POST(request: NextRequest) {
  return withSuperAdminApi(request, async (session, meta) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      data: await createDistributorTenant(session, body, meta),
      status: 201,
    };
  });
}

export async function PATCH(request: NextRequest) {
  return withSuperAdminApi(request, async (session, meta) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      data: await updateAdminTenant(session, body, meta),
    };
  });
}
