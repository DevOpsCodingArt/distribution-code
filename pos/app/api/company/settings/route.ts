import type { NextRequest } from "next/server";
import { readAdminJsonBody, withAdminApiSession } from "@/lib/company/admin/admin-route-helpers";
import {
  changeMyPassword,
  saveBranch,
  saveBrandDivision,
  updateBrandingAndRules,
  updateCompanyProfile,
  updateMyProfile,
} from "@/lib/company/admin/settings-mutations";
import { getSettingsWorkspaceData, type SettingsTabScope } from "@/lib/company/admin/settings-queries";
import { listAnnouncementRecipientCandidates, listTenantAnnouncements } from "@/lib/notifications/queries";

export async function GET(request: NextRequest) {
  return withAdminApiSession<unknown>(request, async ({ session }) => {
    const rawTab = request.nextUrl.searchParams.get("tab")?.toUpperCase();
    if (rawTab === "ANNOUNCEMENTS") {
      const [announcements, recipients] = await Promise.all([
        listTenantAnnouncements(session),
        listAnnouncementRecipientCandidates(session),
      ]);
      return { data: { announcements, recipients } };
    }
    const tab: SettingsTabScope =
      rawTab === "PROFILE" || rawTab === "COMPANY" || rawTab === "BRANDING" ? rawTab : "ALL";
    return { data: await getSettingsWorkspaceData(session, { tab }) };
  });
}

export async function POST(request: NextRequest) {
  return withAdminApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readAdminJsonBody(request);
    if (body.kind === "DIVISION") {
      return { data: await saveBrandDivision(session, body, meta), status: 201 };
    }
    return { data: await saveBranch(session, body, meta), status: 201 };
  });
}

export async function PATCH(request: NextRequest) {
  return withAdminApiSession<unknown>(request, async ({ session, meta }) => {
    const body = await readAdminJsonBody(request);
    if (body.kind === "PASSWORD") {
      return { data: await changeMyPassword(session, body, meta) };
    }
    if (body.kind === "COMPANY_PROFILE") {
      return { data: await updateCompanyProfile(session, body, meta) };
    }
    if (body.kind === "BRANCH") {
      return { data: await saveBranch(session, body, meta) };
    }
    if (body.kind === "DIVISION") {
      return { data: await saveBrandDivision(session, body, meta) };
    }
    if (body.kind === "BRANDING_RULES") {
      return { data: await updateBrandingAndRules(session, body, meta) };
    }
    return { data: await updateMyProfile(session, body, meta) };
  });
}
