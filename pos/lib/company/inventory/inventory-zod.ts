import { z } from "zod";

const UOM_LEVELS = ["PIECE", "DOZEN", "INNER_BOX", "MASTER_CARTON", "PALLET", "KG", "LITER", "METER"] as const;
const BUYER_TIERS = ["END_USER_MRP", "VIP_MEMBER", "BUSINESS_RETAILER", "WHOLESALER", "SUB_DISTRIBUTOR", "INSTITUTIONAL"] as const;
const WAREHOUSE_TYPES = ["MAIN_GODOWN", "RETAIL_POS_STORE", "VAN_VEHICLE", "COLD_STORAGE", "QUARANTINE_ZONE"] as const;
const OWNERSHIP_TYPES = ["DISTRIBUTOR_OWN", "COMPANY_DEPOT_CONSIGNMENT"] as const;
const STOCK_BUCKETS = [
  "SALEABLE",
  "SOFT_LOCKED_RESERVED",
  "PROMO_QUOTA_HOLD",
  "QUARANTINE_INSPECTION",
  "DAMAGED_SUPPLIER_CLAIM",
  "FREE_PROMO_POOL",
  "IN_TRANSIT_GIT",
] as const;
const ABC_CLASSES = ["A", "B", "C"] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const BARCODE_RE = /^[A-Za-z0-9._-]+$/;
const DEC2_RE = /^\d+(\.\d{1,2})?$/;
const optAny = () => z.unknown().optional();

const optTrimmed = (maxLen: number, label: string, minLen = 0) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length <= maxLen, `${label} exceeds ${maxLen} characters.`)
    .refine((v) => v === "" || v.length >= minLen, `${label} must be at least ${minLen} characters.`)
    .transform((v) => (v === "" ? null : v));

const optBarcode = optAny()
  .transform((v) => (typeof v === "string" ? v.trim() : ""))
  .refine((v) => v.length <= 100, "Barcode exceeds 100 characters.")
  .refine((v) => v === "" || (v.length >= 2 && BARCODE_RE.test(v)), "Barcode must be 2-100 letters/digits/.-_ without spaces.")
  .transform((v) => (v === "" ? null : v));

const optPrice2 = (label: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null ? "" : String(v).trim()))
    .refine((v) => v === "" || DEC2_RE.test(v), `${label} must be a valid amount (max 2 decimals).`)
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((n) => n === null || (Number.isFinite(n) && n >= 0 && n <= 999_999_999.99), `${label} must be between 0 and 999,999,999.99.`)
    .transform((n) => (n === null ? null : n.toFixed(2)));

const optUuid = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
    .refine((v) => v === null || UUID_RE.test(v), `Invalid ${label}.`);

const reqUuid = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => UUID_RE.test(v), `Valid ${label} is required.`);

const optMediaKey = optAny()
  .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
  .refine(
    (v) => v === null || v.startsWith("public/") || v.startsWith("private/") || v.startsWith("/api/media"),
    "Invalid media key."
  );

export const dec2Schema = (label: string, max: number, fallback: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null || v === "" ? fallback : String(v).trim()))
    .refine((v) => /^-?\d+(\.\d{1,4})?$/.test(v), `${label} must be a valid number.`)
    .transform((v) => Number(v))
    .refine((n) => Number.isFinite(n) && n >= 0 && n <= max, `${label} must be between 0 and ${max}.`)
    .transform((n) => n.toFixed(2));

export const dec4Schema = (label: string, min: number, max: number, fallback: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null || v === "" ? fallback : String(v).trim()))
    .refine((v) => /^-?\d+(\.\d{1,6})?$/.test(v), `${label} must be a valid number.`)
    .transform((v) => Number(v))
    .refine((n) => Number.isFinite(n) && n >= min && n <= max, `${label} must be between ${min} and ${max}.`)
    .transform((n) => n.toFixed(4));

const intSchema = (label: string, min: number, max: number, fallback: number) =>
  optAny()
    .transform((v) => (v === undefined || v === null || v === "" ? fallback : Number(String(v).trim())))
    .refine((n) => Number.isFinite(n) && Number.isInteger(n) && n >= min && n <= max, `${label} must be ${min}-${max}.`);

const optDateSchema = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v === "" || DATE_RE.test(v), `${label} must be YYYY-MM-DD.`)
    .transform((v) => (v === "" ? null : v));

export const productFormSchema = z
  .object({
    productName: optAny()
      .transform((v) => (typeof v === "string" ? v.trim() : ""))
      .refine((v) => v.length >= 2 && v.length <= 255, "Product Name must be 2-255 characters."),
    productNameUrdu: optTrimmed(255, "Urdu Name"),
    categoryName: optTrimmed(120, "Category", 2),
    brandDivisionId: optUuid("Brand Division"),
    baseUom: z.enum(UOM_LEVELS, { message: "Select a valid Base Unit." }).default("PIECE"),
    primaryBarcode: optBarcode,
    quickRetailMrpPrice: optPrice2("Retail Price (MRP)"),
    quickWholesalePrice: optPrice2("Wholesale Price"),
    trackBatchAndExpiry: z.boolean().default(false),
    trackSerialImei: z.boolean().default(false),
    hasMatrixVariants: z.boolean().default(false),
    isComboKitBundle: z.boolean().default(false),
    isReturnableEmptyAsset: z.boolean().default(false),
    linkedReturnableEmptyProductId: optUuid("Returnable Empty Product"),
    returnableEmptyRatioPerBaseUnit: dec4Schema("Empty Ratio", 0, 1000, "0.0000"),
    warrantyMonths: intSchema("Warranty Months", 0, 240, 0),
    minRemainingShelfLifeDaysAtGrn: intSchema("Min Shelf-Life Days", 0, 3650, 90),
    abcVelocityClass: z.enum(ABC_CLASSES).default("A"),
    isMustSellFocusSku: z.boolean().default(false),
    defaultTaxRatePct: dec2Schema("GST Tax %", 100, "0.00"),
    hsnOrTaxCode: optTrimmed(50, "HSN / Tax Code"),
    unitWeightKg: dec4Schema("Unit Weight (Kg)", 0, 50000, "0.0000"),
    imageUrl: optMediaKey,
    isActive: z.boolean().default(false),
  })
  .superRefine((d, ctx) => {
    if (
      d.quickRetailMrpPrice !== null &&
      d.quickWholesalePrice !== null &&
      Number(d.quickRetailMrpPrice) > 0 &&
      Number(d.quickWholesalePrice) > Number(d.quickRetailMrpPrice)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["quickWholesalePrice"],
        message: "Wholesale price cannot exceed Retail Price (MRP).",
      });
    }
  });

export const uomFormSchema = z.object({
  productId: reqUuid("Product"),
  uomName: z.enum(UOM_LEVELS),
  conversionToBaseQty: dec4Schema("Conversion Factor", 0.0001, 1000000, "1.0000"),
  barcodeEanUpc: optBarcode,
  isDefaultPurchaseUom: z.boolean().default(false),
  isDefaultWholesaleUom: z.boolean().default(false),
  isDefaultRetailPosUom: z.boolean().default(false),
});

export const variantFormSchema = z
  .object({
    productId: reqUuid("Product"),
    sizeLabel: optTrimmed(40, "Size", 1),
    colorLabel: optTrimmed(40, "Color", 1),
    styleLabel: optTrimmed(60, "Style", 1),
    barcodeEanUpc: optBarcode,
    isActive: z.boolean().default(false),
  })
  .superRefine((d, ctx) => {
    if (!d.sizeLabel && !d.colorLabel && !d.styleLabel) {
      ctx.addIssue({
        code: "custom",
        path: ["sizeLabel"],
        message: "Enter at least Size or Color for the variant.",
      });
    }
  });

export const bundleFormSchema = z
  .object({
    parentBundleProductId: reqUuid("Parent Product"),
    componentProductId: reqUuid("Component Product"),
    componentBaseQty: dec4Schema("Component Qty", 0.0001, 10000, "1.0000"),
  })
  .superRefine((d, ctx) => {
    if (d.parentBundleProductId === d.componentProductId) {
      ctx.addIssue({
        code: "custom",
        path: ["componentProductId"],
        message: "Select a different component product.",
      });
    }
  });

export const priceTierFormSchema = z
  .object({
    productId: reqUuid("Product"),
    buyerTier: z.enum(BUYER_TIERS),
    uomName: z.enum(UOM_LEVELS).default("PIECE"),
    minSlabBaseQty: dec4Schema("Min Slab Base Qty", 0.0001, 1000000, "1.0000"),
    standardTierUnitPrice: dec2Schema("Standard Rate (Rs)", 999_999_999.99, "0.00"),
    minSellingFloorPrice: dec2Schema("Floor MSP (Rs)", 999_999_999.99, "0.00"),
    cashPaymentDiscountPct: dec2Schema("Cash Discount %", 100, "0.00"),
    effectiveFrom: optDateSchema("Effective From").transform((v) => v ?? new Date().toISOString().slice(0, 10)),
    effectiveTo: optDateSchema("Effective To"),
    isActive: z.boolean().default(false),
  })
  .superRefine((d, ctx) => {
    if (Number(d.standardTierUnitPrice) < Number(d.minSellingFloorPrice)) {
      ctx.addIssue({
        code: "custom",
        path: ["standardTierUnitPrice"],
        message: "Standard Rate cannot be lower than Minimum Selling Floor Price.",
      });
    }
    if (d.effectiveTo && d.effectiveTo < d.effectiveFrom) {
      ctx.addIssue({ code: "custom", path: ["effectiveTo"], message: "Effective To must be >= Effective From." });
    }
  });

export const warehouseFormSchema = z.object({
  branchId: reqUuid("Branch"),
  warehouseName: optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length >= 2 && v.length <= 255, "Warehouse Name must be 2-255 characters."),
  warehouseType: z.enum(WAREHOUSE_TYPES).default("MAIN_GODOWN"),
  assignedVehicleUserId: optUuid("Vehicle Driver"),
  vehiclePlateNumber: optTrimmed(50, "Vehicle Plate #"),
  maxCapacityWeightKg: dec2Schema("Max Capacity Kg", 1_000_000, "0.00"),
  isActive: z.boolean().default(false),
});

export const openingStockFormSchema = z
  .object({
    warehouseId: reqUuid("Warehouse"),
    binId: optUuid("Bin"),
    productId: reqUuid("Product"),
    batchLotNumber: optAny()
      .transform((v) => (typeof v === "string" ? v.trim() : ""))
      .refine((v) => v.length >= 2 && v.length <= 100, "Batch / Lot # must be 2-100 characters."),
    manufacturingDate: optDateSchema("Mfg Date"),
    expiryDate: optDateSchema("Expiry Date"),
    uomName: z.enum(UOM_LEVELS).default("PIECE"),
    enteredQty: dec4Schema("Quantity", 0.0001, 10_000_000, "1.0000"),
    ownershipType: z.enum(OWNERSHIP_TYPES).default("DISTRIBUTOR_OWN"),
    ownerSupplierId: optUuid("Owner Supplier"),
    stockBucket: z.enum(STOCK_BUCKETS).default("SALEABLE"),
    purchaseUnitCost: dec4Schema("Purchase Unit Cost", 0, 999_999_999, "0.0000"),
    landedUnitCost: dec4Schema("Landed Unit Cost", 0, 999_999_999, "0.0000"),
    printedMrpPrice: dec2Schema("Printed MRP (Rs)", 999_999_999.99, "0.00"),
    serialCodesRaw: optAny().transform((v) => (typeof v === "string" ? v : "")),
  })
  .superRefine((d, ctx) => {
    if (d.ownershipType === "COMPANY_DEPOT_CONSIGNMENT" && !d.ownerSupplierId) {
      ctx.addIssue({
        code: "custom",
        path: ["ownerSupplierId"],
        message: "Select Owner Supplier for Company Depot Consignment stock.",
      });
    }
    if (d.manufacturingDate && d.expiryDate && d.expiryDate <= d.manufacturingDate) {
      ctx.addIssue({ code: "custom", path: ["expiryDate"], message: "Expiry Date must be after Mfg Date." });
    }
  });

export function validateInventorySchema<T>(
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
