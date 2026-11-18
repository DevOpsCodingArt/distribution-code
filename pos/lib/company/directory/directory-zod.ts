import { z } from "zod";

const B2B_TIERS = ["BUSINESS_RETAILER", "WHOLESALER", "SUB_DISTRIBUTOR", "INSTITUTIONAL"] as const;
const B2C_TIERS = ["END_USER_MRP", "VIP_MEMBER"] as const;
const CHANNELS = [
  "GENERAL_TRADE_KIRANA",
  "WHOLESALE_SUB_DIST",
  "MODERN_TRADE_SUPERMARKET",
  "PHARMACY",
  "HORECA",
  "INSTITUTIONAL",
  "WALK_IN_END_USER",
] as const;

const PHONE_RE = /^\+?[0-9]{7,15}$/;
const TAX_RE = /^[A-Za-z0-9-]{4,40}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeDigitsPhone(val: unknown): string {
  return typeof val === "string" ? val.trim().replace(/[\s()-]/g, "") : "";
}

const optAny = () => z.unknown().optional();

const requiredPhoneSchema = optAny()
  .transform(normalizeDigitsPhone)
  .refine((v) => v.length > 0, "Mobile phone number is required.")
  .refine((v) => PHONE_RE.test(v), "Phone must be 7-15 digits (optional + prefix).");

const optionalPhoneSchema = optAny()
  .transform(normalizeDigitsPhone)
  .refine((v) => v === "" || PHONE_RE.test(v), "WhatsApp phone must be 7-15 digits (or leave blank).")
  .transform((v) => (v === "" ? null : v));

const optionalTrimmedText = (maxLen: number, label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length <= maxLen, `${label} cannot exceed ${maxLen} characters.`)
    .transform((v) => (v === "" ? null : v));

const optionalTaxNoSchema = optAny()
  .transform((v) => (typeof v === "string" ? v.trim() : ""))
  .refine((v) => v === "" || TAX_RE.test(v), "CNIC / NTN must be 4-40 alphanumeric or hyphen characters.")
  .transform((v) => (v === "" ? null : v));

const optionalEmailSchema = optAny()
  .transform((v) => (typeof v === "string" ? v.trim().toLowerCase() : ""))
  .refine((v) => v.length <= 255, "Portal email exceeds 255 characters.")
  .refine((v) => v === "" || EMAIL_RE.test(v), "Enter a valid portal email address.")
  .transform((v) => (v === "" ? null : v));

const optionalMediaKeySchema = optAny()
  .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
  .refine(
    (v) => v === null || v.startsWith("public/") || v.startsWith("private/") || v.startsWith("/api/media"),
    "Invalid stored image reference."
  );

const boundedDecimalSchema = (label: string, max: number, fallback: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null || v === "" ? fallback : String(v).trim()))
    .refine((v) => /^-?\d+(\.\d{1,4})?$/.test(v), `${label} must be a valid number.`)
    .transform((v) => Number(v))
    .refine((n) => Number.isFinite(n) && n >= 0 && n <= max, `${label} must be between 0 and ${max}.`)
    .transform((n) => n.toFixed(2));

const boundedIntSchema = (label: string, min: number, max: number, fallback: number) =>
  optAny()
    .transform((v) => (v === undefined || v === null || v === "" ? fallback : Number(String(v).trim())))
    .refine((n) => Number.isFinite(n) && Number.isInteger(n) && n >= min && n <= max, `${label} must be a whole number from ${min} to ${max}.`);

const sharedCreditAndPortalFields = {
  taxRegistrationNo: optionalTaxNoSchema,
  isTaxFiler: z.boolean().default(false),
  allowCreditBilling: z.boolean().default(false),
  allowChequePayment: z.boolean().default(false),
  creditLimitAmount: boundedDecimalSchema("Credit Limit (Rs)", 999_999_999.99, "0.00"),
  creditAgingLimitDays: boundedIntSchema("Credit Aging Days", 0, 365, 15),
  maxOpenUnpaidBills: boundedIntSchema("Max Open Unpaid Bills", 0, 100, 3),
  maxAnnualDamageReturnPct: boundedDecimalSchema("Return Cap (%)", 100, "1.50"),
  hasChequeBounceLock: z.boolean().optional(),
  isVerifiedActive: z.boolean().default(false),
  documentPhotoUrl: optionalMediaKeySchema,
  createPortalLogin: z.boolean().default(false),
  portalEmail: optionalEmailSchema,
  portalPassword: optAny().transform((v) => (typeof v === "string" ? v : "")),
  portalAvatarUrl: optionalMediaKeySchema,
  hasPortalLogin: z.boolean().optional(),
};

function applyCrossFieldRules(
  data: {
    allowCreditBilling: boolean;
    creditLimitAmount: string;
    createPortalLogin: boolean;
    portalPassword: string;
    hasPortalLogin?: boolean;
  },
  ctx: z.RefinementCtx
): void {
  if (data.allowCreditBilling && Number(data.creditLimitAmount) <= 0) {
    ctx.addIssue({
      code: "custom",
      path: ["creditLimitAmount"],
      message: "Credit Limit must be greater than 0 when Allow Credit Billing is checked.",
    });
  }
  if (data.createPortalLogin) {
    const pw = data.portalPassword.trim();
    if (!data.hasPortalLogin && pw.length < 6) {
      ctx.addIssue({
        code: "custom",
        path: ["portalPassword"],
        message: "Initial portal password must be at least 6 characters.",
      });
    } else if (data.hasPortalLogin && pw.length > 0 && pw.length < 6) {
      ctx.addIssue({
        code: "custom",
        path: ["portalPassword"],
        message: "New password must be at least 6 characters (or leave blank to keep existing).",
      });
    } else if (pw.length > 100) {
      ctx.addIssue({
        code: "custom",
        path: ["portalPassword"],
        message: "Portal password cannot exceed 100 characters.",
      });
    }
  }
}

export const tradeAccountFormSchema = z
  .object({
    shopOrBuyerName: optAny()
      .transform((v) => (typeof v === "string" ? v.trim() : ""))
      .refine((v) => v.length >= 2 && v.length <= 255, "Business / Shop Name must be 2-255 characters."),
    ownerContactName: optionalTrimmedText(150, "Owner / Contact Name"),
    phone: requiredPhoneSchema,
    whatsappPhone: optionalPhoneSchema,
    address: optionalTrimmedText(500, "Address"),
    buyerTier: z.enum(B2B_TIERS, { message: "Select a valid B2B buyer tier." }).default("BUSINESS_RETAILER"),
    channelType: z.enum(CHANNELS, { message: "Select a valid channel type." }).default("GENERAL_TRADE_KIRANA"),
    assignedRouteBeatId: optAny()
      .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
      .refine((v) => v === null || UUID_RE.test(v), "Invalid Route Beat selection."),
    visitSequenceOrder: boundedIntSchema("Visit Sequence Order", 1, 9999, 1),
    shopPhotoUrl: optionalMediaKeySchema,
    ...sharedCreditAndPortalFields,
  })
  .superRefine(applyCrossFieldRules);

export const directConsumerFormSchema = z
  .object({
    fullName: optAny()
      .transform((v) => (typeof v === "string" ? v.trim() : ""))
      .refine((v) => v.length >= 2 && v.length <= 255, "Full Name must be 2-255 characters."),
    phone: requiredPhoneSchema,
    whatsappPhone: optionalPhoneSchema,
    address: optionalTrimmedText(500, "Delivery Address"),
    buyerTier: z.enum(B2C_TIERS, { message: "Consumer tier must be END_USER_MRP or VIP_MEMBER." }).default("END_USER_MRP"),
    loyaltyPointsBalance: boundedIntSchema("Loyalty Points", 0, 1_000_000, 0),
    photoUrl: optionalMediaKeySchema,
    ...sharedCreditAndPortalFields,
  })
  .superRefine(applyCrossFieldRules);

export type ValidatedTradeAccountInput = z.infer<typeof tradeAccountFormSchema>;
export type ValidatedDirectConsumerInput = z.infer<typeof directConsumerFormSchema>;

export function validateWithSchema<T>(
  schema: z.ZodType<T>,
  input: unknown
): { ok: true; data: T } | { ok: false; fieldErrors: Record<string, string>; firstError: string } {
  const res = schema.safeParse(input);
  if (res.success) return { ok: true, data: res.data };
  const fieldErrors: Record<string, string> = {};
  for (const issue of res.error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  const firstError = res.error.issues[0]?.message ?? "Please fix highlighted validation errors.";
  return { ok: false, fieldErrors, firstError };
}
