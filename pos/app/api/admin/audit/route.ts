import type { NextRequest } from "next/server";
import {
  getAdminAuditWorkspace,
  revokePlatformSession,
} from "@/lib/admin/admin-catalog-audit-query";
import { withSuperAdminApi } from "@/lib/admin/super-admin-guard";

export async function GET(request: NextRequest) {
  return withSuperAdminApi(request, async () => ({
    data: await getAdminAuditWorkspace(),
  }));
}

export async function PATCH(request: NextRequest) {
  return withSuperAdminApi(request, async () => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
    return {
      data: await revokePlatformSession(sessionId),
    };
  });
}
