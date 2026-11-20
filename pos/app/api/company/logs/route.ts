import type { NextRequest } from "next/server";
import { readAdminJsonBody, withAdminApiSession } from "@/lib/company/admin/admin-route-helpers";
import { getAuditLogsWorkspaceData, revokeRefreshSession } from "@/lib/company/admin/audit-service";

export async function GET(request: NextRequest) {
  return withAdminApiSession(request, async ({ session }) => {
    return { data: await getAuditLogsWorkspaceData(session) };
  });
}

export async function PATCH(request: NextRequest) {
  return withAdminApiSession(request, async ({ session, meta }) => {
    const body = await readAdminJsonBody(request);
    return { data: await revokeRefreshSession(session, body, meta) };
  });
}
