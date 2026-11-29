import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { pgClient } from "@/db/client";
import { apiError, apiSuccess } from "@/lib/api-response";
import { isRateLimited, recordAuthFailure } from "@/lib/auth/rate-limit";
import { writeStandaloneAuditSafe } from "@/lib/company/admin/standalone-audit";
import { dispatchNotificationSafe } from "@/lib/notifications/dispatch";

const CONTACT_WINDOW_MS = 15 * 60_000;
const MAX_IP_SUBMISSIONS = 12;

const contactSchema = z.object({
  contactName: z.string().trim().min(2, "Your Name must be at least 2 characters.").max(120),
  contactPhone: z.string().trim().min(5, "Valid phone number is required.").max(40),
  companyName: z.string().trim().min(2, "Company Name must be at least 2 characters.").max(150),
  contactMessage: z.string().trim().max(1000).optional().default(""),
  tenantSlug: z.string().trim().regex(/^[a-z0-9-]{2,64}$/i).optional(),
});

export async function POST(request: NextRequest) {
  const tenantSlug =
    request.headers.get("x-tenant-slug") ??
    process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ??
    "al-meezan";

  try {
    const reqIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";
    const ipKey = `contact:ip:${reqIp}`;
    const lim = isRateLimited(ipKey, MAX_IP_SUBMISSIONS);
    if (lim.limited) {
      return apiError(
        "RATE_LIMITED",
        `Too many workspace requests submitted. Try again in ${lim.retryAfterSeconds}s.`,
        429,
        tenantSlug
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = contactSchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid inquiry details.",
        400,
        tenantSlug
      );
    }

    recordAuthFailure(ipKey, CONTACT_WINDOW_MS);
    const v = parsed.data;
    const effectiveSlug = v.tenantSlug?.toLowerCase() ?? tenantSlug;
    const reqAgent = request.headers.get("user-agent")?.slice(0, 120) ?? "Landing Form";

    const [tenantRow] = await pgClient<Array<{ id: string; slug: string }>>`
      SELECT id, slug
      FROM tenants
      WHERE status = 'ACTIVE'
      ORDER BY (slug = ${effectiveSlug}) DESC, created_at ASC
      LIMIT 1
    `;

    const leadId = randomUUID();
    if (tenantRow) {
      await Promise.all([
        writeStandaloneAuditSafe({
          tenantId: tenantRow.id,
          actorUserId: null,
          moduleName: "notifications",
          actionType: "WORKSPACE_INQUIRY_SUBMITTED",
          entityTable: "in_app_notifications",
          entityId: leadId,
          newValues: {
            contactName: v.contactName,
            contactPhone: v.contactPhone,
            companyName: v.companyName,
            contactMessage: v.contactMessage,
          },
          ipAddress: reqIp,
          deviceInfo: reqAgent,
        }),
        dispatchNotificationSafe({
          tenantId: tenantRow.id,
          eventType: "SYSTEM_BROADCAST",
          severity: "INFO",
          title: `New Workspace Inquiry: ${v.companyName}`,
          message: `${v.contactName} (${v.contactPhone}) requested workspace setup.${v.contactMessage ? ` "${v.contactMessage}"` : ""}`,
          targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER"],
          entityType: "WORKSPACE_INQUIRY",
          entityId: leadId,
          actionUrl: "/company/logs",
        }),
      ]);
    }

    return apiSuccess(
      { inquiryId: leadId, received: true },
      201,
      tenantRow?.slug ?? effectiveSlug
    );
  } catch (err) {
    console.error("[public/contact] Request error:", err);
    return apiError("INTERNAL_ERROR", "Unable to submit request right now.", 500, tenantSlug);
  }
}
