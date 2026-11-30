import type { NextRequest } from "next/server";
import { readAdminJsonBody, withAdminApiSession } from "@/lib/company/admin/admin-route-helpers";
import {
  assignMembersToGroup,
  deletePermissionGroup,
  resolveMakerCheckerApproval,
  saveDirectMemberAccess,
  savePermissionGroup,
  saveUserPermissionOverrides,
} from "@/lib/company/admin/rbac-mutations";
import { getRbacWorkspaceData, type RbacTabScope } from "@/lib/company/admin/rbac-queries";

export async function GET(request: NextRequest) {
  return withAdminApiSession(request, async ({ session }) => {
    const rawTab = request.nextUrl.searchParams.get("tab")?.toUpperCase();
    const tab: RbacTabScope =
      rawTab === "STAFF" ||
      rawTab === "CUSTOMERS" ||
      rawTab === "GROUPS" ||
      rawTab === "OVERRIDES" ||
      rawTab === "APPROVALS"
        ? rawTab
        : "ALL";
    return { data: await getRbacWorkspaceData(session, { tab }) };
  });
}

export async function POST(request: NextRequest) {
  return withAdminApiSession(request, async ({ session, meta }) => {
    const body = await readAdminJsonBody(request);
    return { data: await savePermissionGroup(session, body, meta), status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withAdminApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readAdminJsonBody(request);
    if (body.kind === "DIRECT_USER_ACCESS") {
      return { data: await saveDirectMemberAccess(session, body, meta) };
    }
    if (body.kind === "USER_OVERRIDES") {
      return { data: await saveUserPermissionOverrides(session, body, meta) };
    }
    if (body.kind === "ASSIGN_MEMBERS") {
      return { data: await assignMembersToGroup(session, body, meta) };
    }
    if (body.kind === "APPROVAL_DECISION") {
      return { data: await resolveMakerCheckerApproval(session, body, meta) };
    }
    return { data: await savePermissionGroup(session, body, meta) };
  });
}

export async function DELETE(request: NextRequest) {
  return withAdminApiSession(request, async ({ session, meta }) => {
    let groupId = request.nextUrl.searchParams.get("groupId")?.trim() ?? "";
    let reassignToGroupId = request.nextUrl.searchParams.get("reassignToGroupId")?.trim() || null;
    if (!groupId || !reassignToGroupId) {
      const body = await request.json().catch(() => null);
      if (body && typeof body === "object" && !Array.isArray(body)) {
        const rec = body as Record<string, unknown>;
        if (!groupId && typeof rec.groupId === "string") groupId = rec.groupId.trim();
        if (!reassignToGroupId && typeof rec.reassignToGroupId === "string" && rec.reassignToGroupId.trim()) {
          reassignToGroupId = rec.reassignToGroupId.trim();
        }
      }
    }
    return { data: await deletePermissionGroup(session, groupId, meta, reassignToGroupId) };
  });
}
