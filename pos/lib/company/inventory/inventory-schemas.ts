import { z } from "zod";

const UOM_LEVELS = ["PIECE", "DOZEN", "INNER_BOX", "MASTER_CARTON", "PALLET", "KG", "LITER", "METER"] as const;
const BUYER_TIERS = ["END_USER_MRP", "VIP_MEMBER", "BUSINESS_RETAILER", "WHOLESALER", "SUB_DISTRIBUTOR", "INSTITUTIONAL"] as const;
const OWNERSHIP_TYPES = ["DISTRIBUTOR_OWN", "COMPANY_DEPOT_CONSIGNMENT"] as const;
const WAREHOUSE_TYPES = ["MAIN_GODOWN", "RETAIL_POS_STORE", "VAN_VEHICLE", "COLD_STORAGE", "QUARANTINE_ZONE"] as const;
const STOCK_BUCKETS = [
  "SALEABLE",
  "SOFT_LOCKED_RESERVED",
  "PROMO_QUOTA_HOLD",
  "QUARANTINE_INSPECTION",
  "DAMAGED_SUPPLIER_CLAIM",
  "FREE_PROMO_POOL",
  "IN_TRANSIT_GIT",
] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const BARCODE_RE = /^[A-Za-z0-9._-]+$/;
const DEC2_RE = /^\d+(\.\d{1,2})?$/;
const DEC4_RE = /^\d+(\.\d{1,4})?$/;
const optAny = () => z.unknown().optional();

const optTrimmed = (maxLen: number, label: string, minLen = 0) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length <= maxLen, `${label} exceeds ${maxLen} characters.`)
    .refine((v) => v === "" || v.length >= minLen, `${label} must be at least ${minLen} characters.`)
    .transform((v) => (v === "" ? null : v));

const optUuid = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
    .refine((v) => v === null || UUID_RE.test(v), `Invalid ${label}.`);

const reqUuid = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => UUID_RE.test(v), `Valid ${label} is required.`);

const optBarcode = optAny()
  .transform((v) => (typeof v === "string" ? v.trim() : ""))
  .refine((v) => v.length <= 100, "Barcode exceeds 100 characters.")
  .refine((v) => v === "" || (v.length >= 2 && BARCODE_RE.test(v)), "Barcode must be 2-100 chars without spaces.")
  .transform((v) => (v === "" ? null : v));

const optPrice2 = (label: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null ? "" : String(v).trim()))
    .refine((v) => v === "" || DEC2_RE.test(v), `${label} must be a valid amount (max 2 decimals).`)
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((n) => n === null || (Number.isFinite(n) && n >= 0 && n <= 999_999_999.99), `${label} must be 0-999,999,999.99.`)
    .transform((n) => (n === null ? null : n.toFixed(2)));

const reqDec2 = (label: string, fallback: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null || String(v).trim() === "" ? fallback : String(v).trim()))
    .refine((v) => DEC2_RE.test(v), `${label} must be a valid amount.`)
    .transform((v) => Number(v))
    .refine((n) => Number.isFinite(n) && n >= 0 && n <= 999_999_999.99, `${label} out of range.`)
    .transform((n) => n.toFixed(2));

const dec4 = (label: string, min: number, max: number, fallback: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null || String(v).trim() === "" ? fallback : String(v).trim()))
    .refine((v) => DEC4_RE.test(v), `${label} must be a valid number.`)
    .transform((v) => Number(v))
    .refine((n) => Number.isFinite(n) && n >= min && n <= max, `${label} must be ${min}-${max}.`)
    .transform((n) => n.toFixed(4));

const intRange = (label: string, min: number, max: number, fallback: number) =>
  optAny()
    .transform((v) => (v === undefined || v === null || String(v).trim() === "" ? fallback : Number(String(v).trim())))
    .refine((n) => Number.isFinite(n) && Number.isInteger(n) && n >= min && n <= max, `${label} must be ${min}-${max}.`);

const optDate = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v === "" || DATE_RE.test(v), `${label} must be YYYY-MM-DD.`)
    .transform((v) => (v === "" ? null : v));

const optMediaKey = optAny()
  .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
  .refine((v) => v === null || v.startsWith("public/") || v.startsWith("private/") || v.startsWith("/api/media"), "Invalid media key.");

export const productSaveSchema = z
  .object({
    productName: optAny()
      .transform((v) => (typeof v === "string" ? v.trim() : ""))
      .refine((v) => v.length >= 2 && v.length <= 255, "Product Name must be 2-255 characters."),
    categoryName: optTrimmed(120, "Category", 2),
    brandDivisionId: optUuid("Brand Division"),
    baseUom: z.enum(UOM_LEVELS, { message: "Select a valid Base Unit." }).default("PIECE"),
    primaryBarcode: optBarcode,
    retailMrpPrice: optPrice2("Selling Price (MRP)"),
    wholesalePrice: optPrice2("Wholesale Price"),
    trackBatchAndExpiry: z.boolean().default(false),
    minShelfLifePolicyDays: intRange("Shelf-Life Policy Days", 0, 3650, 90),
    trackSerialImei: z.boolean().default(false),
    imageUrl: optMediaKey,
    isActive: z.boolean().default(false),
  })
  .superRefine((d, ctx) => {
    if (d.retailMrpPrice !== null && d.wholesalePrice !== null && Number(d.retailMrpPrice) > 0 && Number(d.wholesalePrice) > Number(d.retailMrpPrice)) {
      ctx.addIssue({ code: "custom", path: ["wholesalePrice"], message: "Wholesale Price cannot exceed Selling Price (MRP)." });
    }
  });

export const batchReceiveSchema = z
  .object({
    warehouseId: reqUuid("Warehouse"),
    binId: optUuid("Bin"),
    productId: reqUuid("Product"),
    batchLotNumber: optAny()
      .transform((v) => (typeof v === "string" ? v.trim() : ""))
      .refine((v) => v.length >= 2 && v.length <= 100, "Lot # must be 2-100 characters."),
    uomName: z.enum(UOM_LEVELS).default("PIECE"),
    enteredQty: dec4("Quantity", 0.0001, 10_000_000, "1.0000"),
    manufacturingDate: optDate("Mfg Date"),
    expiryDate: optDate("Expiry Date"),
    ownershipType: z.enum(OWNERSHIP_TYPES).default("DISTRIBUTOR_OWN"),
    intakeMode: z.enum(["SUPPLIER_PURCHASE", "OPENING_STOCK"]).default("SUPPLIER_PURCHASE"),
    ownerSupplierId: optUuid("Supplier"),
    stockBucket: z.enum(STOCK_BUCKETS).default("SALEABLE"),
    purchaseUnitCost: dec4("Purchase Cost", 0, 999_999_999, "0.0000"),
    landedUnitCost: dec4("Landed Cost", 0, 999_999_999, "0.0000"),
    printedMrpPrice: reqDec2("Batch MRP (Rs)", "0.00"),
    clearanceRate: optPrice2("Clearance Rate (Rs)"),
    shortExpiryDecision: z.enum(["NORMAL", "ACCEPT_SALEABLE", "HOLD_QUARANTINE"]).default("NORMAL"),
  })
  .superRefine((d, ctx) => {
    if (d.ownershipType === "COMPANY_DEPOT_CONSIGNMENT" && !d.ownerSupplierId) {
      ctx.addIssue({ code: "custom", path: ["ownerSupplierId"], message: "Select Principal Supplier for Depot stock." });
    }
    if (d.ownershipType === "DISTRIBUTOR_OWN" && d.intakeMode === "SUPPLIER_PURCHASE" && !d.ownerSupplierId) {
      ctx.addIssue({ code: "custom", path: ["ownerSupplierId"], message: "Select Supplier for Purchase intake, or switch Intake Mode to Opening Stock." });
    }
    if (d.manufacturingDate && d.expiryDate && d.expiryDate <= d.manufacturingDate) {
      ctx.addIssue({ code: "custom", path: ["expiryDate"], message: "Expiry Date must be after Mfg Date." });
    }
  });

export const batchActionSchema = z.object({
  batchId: reqUuid("Batch"),
  action: z.enum(["BLOCK_EXPIRED", "UNBLOCK_EXPIRED", "UPDATE_CLEARANCE_RATE", "REQUEST_WRITE_OFF"]),
  clearanceRate: optPrice2("Clearance Rate (Rs)"),
  writeOffQty: optAny()
    .transform((v) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim()))
    .refine((v) => v === null || (DEC4_RE.test(v) && Number(v) > 0), "Write-off quantity must be > 0.")
    .transform((v) => (v === null ? null : Number(v).toFixed(4))),
  reason: optTrimmed(240, "Reason"),
});

export const uomSaveSchema = z.object({
  productId: reqUuid("Product"),
  uomName: z.enum(UOM_LEVELS),
  conversionToBaseQty: dec4("Units per Pack", 0.0001, 1_000_000, "1.0000"),
  barcodeEanUpc: optBarcode,
});

export const priceRuleSaveSchema = z
  .object({
    productId: reqUuid("Product"),
    buyerTier: z.enum(BUYER_TIERS),
    uomName: z.enum(UOM_LEVELS).default("PIECE"),
    standardTierUnitPrice: reqDec2("Standard Rate (Rs)", "0.00"),
    minSellingFloorPrice: reqDec2("Floor MSP (Rs)", "0.00"),
    isActive: z.boolean().default(false),
  })
  .superRefine((d, ctx) => {
    if (Number(d.standardTierUnitPrice) < Number(d.minSellingFloorPrice)) {
      ctx.addIssue({ code: "custom", path: ["standardTierUnitPrice"], message: "Standard Rate cannot be lower than Floor MSP." });
    }
  });

export const quickWarehouseSchema = z.object({
  warehouseName: optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length >= 2 && v.length <= 255, "Warehouse Name must be 2-255 characters."),
  warehouseType: z.enum(WAREHOUSE_TYPES).default("MAIN_GODOWN"),
  branchId: optUuid("Branch"),
  vehiclePlateNumber: optTrimmed(50, "Vehicle Plate"),
  assignedVehicleUserId: optUuid("Assigned Driver"),
});

export function validateSchema<T>(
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
  return {
    ok: false,
    fieldErrors,
    firstError: res.error.issues[0]?.message ?? "Please fix highlighted validation errors.",
  };
}
