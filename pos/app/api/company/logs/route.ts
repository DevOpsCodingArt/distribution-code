import { NextResponse, type NextRequest } from "next/server";
import { apiError } from "@/lib/api-response";
import { AuthError, getServerSession } from "@/lib/auth/session";
import { readAdminJsonBody, withAdminApiSession } from "@/lib/company/admin/admin-route-helpers";
import { AdminDomainError } from "@/lib/company/admin/admin-types";
import {
  type AuditTabScope,
  exportAuditLogsCsv,
  getAuditLogDiffById,
  getAuditLogsWorkspaceData,
  parseAuditFiltersFromSearchParams,
  revokeRefreshSession,
} from "@/lib/company/admin/audit-service";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const filters = parseAuditFiltersFromSearchParams(sp);

  if (sp.get("format") === "csv") {
    const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";
    try {
      const session = await getServerSession();
      if (!session) return apiError("UNAUTHORIZED", "Authentication required.", 401, fallbackSlug);
      const csv = await exportAuditLogsCsv(session, filters);
      const stamp = new Date().toISOString().slice(0, 10);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="audit-logs-${stamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (err) {
      if (err instanceof AuthError || err instanceof AdminDomainError) {
        return apiError(err.code, err.message, err.status, fallbackSlug);
      }
      return apiError("INTERNAL_ERROR", "Unable to export audit logs.", 500, fallbackSlug);
    }
  }

  return withAdminApiSession<unknown>(request, async ({ session }) => {
    const diffLogId = sp.get("diffLogId");
    if (diffLogId) {
      return { data: await getAuditLogDiffById(session, diffLogId) };
    }
    const rawTab = sp.get("tab")?.toUpperCase();
    const tab: AuditTabScope = rawTab === "AUDIT" || rawTab === "SESSIONS" ? rawTab : "ALL";
    return { data: await getAuditLogsWorkspaceData(session, filters, { tab }) };
  });
}

export async function PATCH(request: NextRequest) {
  return withAdminApiSession(request, async ({ session, meta }) => {
    const body = await readAdminJsonBody(request);
    return { data: await revokeRefreshSession(session, body, meta) };
  });
}
