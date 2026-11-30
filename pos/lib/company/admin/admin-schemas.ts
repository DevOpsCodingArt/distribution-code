import { z } from "zod";
import { COMPANY_STAFF_ROLES } from "./admin-types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const PIN_RE = /^\d{4,6}$/;
const optAny = () => z.unknown().optional();

const reqTrimmed = (minLen: number, maxLen: number, label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length >= minLen && v.length <= maxLen, `${label} must be ${minLen}-${maxLen} characters.`);

const optTrimmed = (maxLen: number, label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length <= maxLen, `${label} exceeds ${maxLen} characters.`)
    .transform((v) => (v === "" ? null : v));

const reqUuid = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => UUID_RE.test(v), `Valid ${label} is required.`);

const optUuid = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
    .refine((v) => v === null || UUID_RE.test(v), `Invalid ${label}.`);

const optEmail = optAny()
  .transform((v) => (typeof v === "string" && v.trim() ? v.trim().toLowerCase() : null))
  .refine((v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Invalid email address.");

const optPin = optAny()
  .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
  .refine((v) => v === null || PIN_RE.test(v), "Manager Override PIN must be 4-6 digits.");

const optMediaKey = optAny()
  .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
  .refine(
    (v) => v === null || v.startsWith("public/") || v.startsWith("private/") || v.startsWith("/api/media"),
    "Invalid image key."
  );

export const onboardStaffSchema = z.object({
  fullName: reqTrimmed(2, 120, "Full Name"),
  phone: reqTrimmed(7, 30, "Phone Number"),
  email: optEmail,
  password: optTrimmed(120, "Password").refine((v) => v === null || v.length >= 6, "Password must be at least 6 characters."),
  roleType: z.enum(COMPANY_STAFF_ROLES),
  employeeCode: optTrimmed(50, "Employee Code"),
  branchId: optUuid("Branch"),
  brandDivisionId: optUuid("Brand Division"),
  permissionGroupId: optUuid("Permission Group"),
  managerOverridePin: optPin,
});

export const updateStaffSchema = z.object({
  membershipId: reqUuid("Membership"),
  fullName: reqTrimmed(2, 120, "Full Name"),
  email: optEmail,
  roleType: z.enum(COMPANY_STAFF_ROLES),
  employeeCode: optTrimmed(50, "Employee Code"),
  branchId: optUuid("Branch"),
  brandDivisionId: optUuid("Brand Division"),
  permissionGroupId: optUuid("Permission Group"),
  newPassword: optTrimmed(120, "Password").refine((v) => v === null || v.length >= 6, "New password must be at least 6 characters."),
  managerOverridePin: optPin,
});

export const toggleStaffStatusSchema = z.object({
  membershipId: reqUuid("Membership"),
  isActive: z.boolean(),
  reason: optTrimmed(240, "Reason"),
});

export const fieldAssignmentSchema = z.object({
  targetType: z.enum(["BEAT_ORDER_TAKER", "BEAT_DRIVER", "VEHICLE_DRIVER"]),
  targetId: reqUuid("Target"),
  userId: optUuid("Staff Member"),
});

export const permissionGroupSaveSchema = z.object({
  groupId: optUuid("Group").optional(),
  groupName: reqTrimmed(2, 100, "Role Name"),
  description: optTrimmed(240, "Description"),
  permissionSlugs: z.array(z.string().trim().min(3)),
});

export const assignGroupMembersSchema = z.object({
  groupId: reqUuid("Role"),
  membershipIds: z.array(reqUuid("Membership")),
});

export const directMemberAccessSchema = z.object({
  membershipId: reqUuid("Membership"),
  permissionSlugs: z.array(z.string().trim().min(3)),
  isActive: z.boolean(),
});

export const userOverridesSaveSchema = z.object({
  membershipId: reqUuid("Membership"),
  permissionGroupId: optUuid("Permission Group"),
  overrides: z.array(
    z.object({
      slug: z.string().trim().min(3),
      isGranted: z.boolean(),
      reason: optTrimmed(200, "Reason"),
    })
  ),
});

export const approvalDecisionSchema = z.object({
  approvalId: reqUuid("Approval Request"),
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: optTrimmed(240, "Reason"),
});

export const revokeSessionSchema = z.object({
  sessionId: optUuid("Session"),
  revokeAllForUserId: optUuid("User"),
}).refine((d) => Boolean(d.sessionId || d.revokeAllForUserId), "Specify sessionId or revokeAllForUserId.");

export const profileUpdateSchema = z.object({
  fullName: reqTrimmed(2, 120, "Full Name"),
  email: optEmail,
  preferredLocale: z.enum(["en", "ur"]).default("en"),
  avatarUrl: optMediaKey,
});

export const passwordChangeSchema = z
  .object({
    currentPassword: reqTrimmed(1, 120, "Current Password"),
    newPassword: reqTrimmed(8, 120, "New Password"),
    confirmPassword: reqTrimmed(8, 120, "Confirm Password"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "New password and confirmation do not match.",
  });

export const companyProfileSchema = z.object({
  tradeName: reqTrimmed(2, 200, "Trade Name"),
  legalName: reqTrimmed(2, 200, "Legal Name"),
  taxRegistrationNumber: optTrimmed(100, "NTN"),
  salesTaxNumber: optTrimmed(100, "STRN"),
});

export const branchSaveSchema = z.object({
  branchId: optUuid("Branch").optional(),
  branchCode: reqTrimmed(2, 50, "Branch Code"),
  branchName: reqTrimmed(2, 150, "Branch Name"),
  city: reqTrimmed(2, 100, "City"),
  address: optTrimmed(250, "Address"),
  phone: optTrimmed(30, "Phone"),
  isHeadOffice: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const divisionSaveSchema = z.object({
  divisionId: optUuid("Division").optional(),
  divisionCode: reqTrimmed(2, 50, "Division Code"),
  divisionName: reqTrimmed(2, 150, "Division Name"),
  description: optTrimmed(240, "Description"),
  isActive: z.boolean().default(true),
});

export const divisionCreateSchema = divisionSaveSchema;

export const brandingRulesSchema = z.object({
  displayBrandName: reqTrimmed(2, 200, "Display Brand Name"),
  primaryLogoUrl: optMediaKey,
  secondaryLogoUrl: optMediaKey,
  themePrimaryHex: optAny().transform((v) => (typeof v === "string" ? v.trim() : "")).refine((v) => HEX_RE.test(v), "Primary color must be a #RRGGBB hex code."),
  themeSecondaryHex: optAny().transform((v) => (typeof v === "string" ? v.trim() : "")).refine((v) => HEX_RE.test(v), "Secondary color must be a #RRGGBB hex code."),
  customDomain: optTrimmed(200, "Custom Domain"),
  defaultLocale: z.enum(["en", "ur"]).default("en"),
  enablePosCounter: z.boolean(),
  enableOrderTakerSfa: z.boolean(),
  enableB2bRetailerPortal: z.boolean(),
  enableB2cEndUserPortal: z.boolean(),
  enableCompanyDepotHub: z.boolean(),
  receiptHeaderText: optTrimmed(300, "Receipt Header"),
  receiptFooterText: optTrimmed(300, "Receipt Footer"),
  invoiceTermsText: optTrimmed(500, "Invoice Terms"),
  workflowRulesConfig: z.object({
    strictFefoEnabled: z.boolean(),
    allowNegativeStockBilling: z.boolean(),
    softLockExpiryMinutes: z.coerce.number().int().min(15).max(1440),
    instantSpotClaimThresholdRs: z.coerce.number().min(0).max(1_000_000),
    requireGeofenceForOrderTaker: z.boolean(),
    geofenceRadiusMeters: z.coerce.number().int().min(20).max(5000),
    creditLimitHardBlock: z.boolean(),
    countSelfServiceOrdersInSalesmanTarget: z.boolean(),
    schemeReturnPolicy: z.enum(["PRO_RATA_NET_REFUND", "CLAWBACK_FREE_GOODS"]),
    defaultCurrencyCode: z.string().trim().min(3).max(6).default("PKR"),
  }),
});

export function validateAdminSchema<T>(
  schema: z.ZodType<T>,
  input: unknown
): { ok: true; data: T } | { ok: false; fieldErrors: Record<string, string>; firstError: string } {
  const res = schema.safeParse(input);
  if (res.success) return { ok: true, data: res.data };
  const fieldErrors: Record<string, string> = {};
  for (const issue of res.error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return {
    ok: false,
    fieldErrors,
    firstError: res.error.issues[0]?.message ?? "Please fix validation errors.",
  };
}
