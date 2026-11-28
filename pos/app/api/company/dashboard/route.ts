import type { NextRequest, NextResponse } from "next/server";
import { apiError, apiSuccess, type ApiEnvelope } from "@/lib/api-response";
import { AuthError, getServerSession } from "@/lib/auth/session";
import {
  getExecutiveDashboardData,
  normalizeDashboardRange,
} from "@/lib/company/dashboard/dashboard-queries";
import { withApiServerTiming } from "@/lib/perf/request-profiler";

export async function GET(
  request: NextRequest
): Promise<NextResponse<ApiEnvelope<unknown>>> {
  const fallbackSlug = request.headers.get("x-tenant-slug") ?? "al-meezan";
  return withApiServerTiming<ApiEnvelope<unknown>>(
    `GET ${request.nextUrl.pathname}`,
    async () => {
      try {
        const session = await getServerSession();
        if (!session) {
          return {
            response: apiError("UNAUTHORIZED", "Authentication required.", 401, fallbackSlug),
          };
        }
        const range = normalizeDashboardRange(request.nextUrl.searchParams.get("range"));
        const data = await getExecutiveDashboardData(session, { range });
        return {
          response: apiSuccess(data, 200, session.activeTenantSlug),
          rawData: data,
        };
      } catch (err) {
        if (err instanceof AuthError) {
          return {
            response: apiError(err.code, err.message, err.status, fallbackSlug),
          };
        }
        console.error("[api/company/dashboard GET] Unhandled error:", err);
        return {
          response: apiError("INTERNAL_ERROR", "Unable to load executive dashboard.", 500, fallbackSlug),
        };
      }
    }
  );
}
