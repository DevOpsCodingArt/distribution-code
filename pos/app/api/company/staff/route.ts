import type { NextRequest } from "next/server";
import { readAdminJsonBody, withAdminApiSession } from "@/lib/company/admin/admin-route-helpers";
import {
  onboardStaffMember,
  setStaffActiveStatus,
  updateFieldAssignment,
  updateStaffMember,
} from "@/lib/company/admin/staff-mutations";
import { getStaffWorkspaceData, type StaffTabScope } from "@/lib/company/admin/staff-queries";

export async function GET(request: NextRequest) {
  return withAdminApiSession(request, async ({ session }) => {
    const rawTab = request.nextUrl.searchParams.get("tab")?.toUpperCase();
    const tab: StaffTabScope =
      rawTab === "DIRECTORY" || rawTab === "ASSIGNMENTS" || rawTab === "PICKERS" ? rawTab : "ALL";
    return { data: await getStaffWorkspaceData(session, { tab }) };
  });
}

export async function POST(request: NextRequest) {
  return withAdminApiSession(request, async ({ session, meta }) => {
    const body = await readAdminJsonBody(request);
    return { data: await onboardStaffMember(session, body, meta), status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withAdminApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readAdminJsonBody(request);
    if (body.kind === "TOGGLE_STATUS") {
      return { data: await setStaffActiveStatus(session, body, meta) };
    }
    if (body.kind === "FIELD_ASSIGNMENT") {
      return { data: await updateFieldAssignment(session, body, meta) };
    }
    return { data: await updateStaffMember(session, body, meta) };
  });
}
