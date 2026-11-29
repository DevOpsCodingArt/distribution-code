import { z } from "zod";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEC2_RE = /^\d+(\.\d{1,2})?$/;
const DEC4_RE = /^\d+(\.\d{1,4})?$/;
const optAny = () => z.unknown().optional();

const reqUuid = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => UUID_RE.test(v), `Valid ${label} is required.`);

const optUuid = (label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
    .refine((v) => v === null || UUID_RE.test(v), `Invalid ${label}.`);

const optTrimmed = (maxLen: number, label: string) =>
  optAny()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length <= maxLen, `${label} exceeds ${maxLen} characters.`)
    .transform((v) => (v === "" ? null : v));

const reqPosDec4 = (label: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null ? "" : String(v).trim()))
    .refine((v) => DEC4_RE.test(v) && Number(v) > 0, `${label} must be > 0.`)
    .transform((v) => Number(v).toFixed(4));

const optPosDec2 = (label: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim()))
    .refine((v) => v === null || (DEC2_RE.test(v) && Number(v) > 0), `${label} must be > Rs. 0.`)
    .transform((v) => (v === null ? null : Number(v).toFixed(2)));

const optNonNegDec2 = (label: string) =>
  optAny()
    .transform((v) => (v === undefined || v === null || String(v).trim() === "" ? "0.00" : String(v).trim()))
    .refine((v) => DEC2_RE.test(v) && Number(v) >= 0, `${label} must be >= 0.`)
    .transform((v) => Number(v).toFixed(2));

const UOM_LIST = ["PIECE", "DOZEN", "INNER_BOX", "MASTER_CARTON", "PALLET", "KG", "LITER", "METER"] as const;
const DISCOUNT_MODES = ["NONE", "FLAT_RS", "PERCENT"] as const;

export const createSaleOrOrderSchema = z.object({
  mode: z.enum(["DESK_SALE", "BOOK_ORDER", "VAN_SALE"]),
  customerId: optUuid("Customer"),
  isWalkIn: z.boolean().default(false),
  warehouseId: reqUuid("Source Warehouse"),
  cashPaidAmount: optNonNegDec2("Cash Paid"),
  cardOrQrPaidAmount: optNonNegDec2("Bank / QR Paid"),
  billDiscountType: z.enum(DISCOUNT_MODES).default("NONE"),
  billDiscountValue: optNonNegDec2("Bill Discount"),
  managerOverridePin: optTrimmed(12, "Manager PIN"),
  overrideReason: optTrimmed(240, "Override Reason"),
  allowPosPreempt: z.boolean().default(false),
  requestFloorApproval: z.boolean().default(false),
  lines: z
    .array(
      z.object({
        productId: reqUuid("Product"),
        orderedUom: z.enum(UOM_LIST).default("PIECE"),
        orderedQty: reqPosDec4("Quantity"),
        negotiatedUnitPrice: optPosDec2("Unit Price"),
        lineDiscountType: z.enum(DISCOUNT_MODES).default("NONE"),
        lineDiscountValue: optNonNegDec2("Line Discount"),
      })
    )
    .min(1, "Add at least one item to the cart."),
});

export const orderActionSchema = z.object({
  orderId: reqUuid("Sales Order"),
  action: z.enum(["CANCEL_RELEASE", "CONVERT_TO_DESK_INVOICE", "APPROVE_CREDIT_HOLD", "PREEMPT_SOFT_LOCK"]),
  cashPaidAmount: optNonNegDec2("Cash Paid"),
  cardOrQrPaidAmount: optNonNegDec2("Bank / QR Paid"),
  managerOverridePin: optTrimmed(12, "Manager PIN"),
  reason: optTrimmed(240, "Reason"),
});

export const counterReturnSchema = z.object({
  action: z.literal("COUNTER_RETURN_REFUND"),
  invoiceId: reqUuid("Invoice"),
  refundMode: z.enum(["CASH", "KHATA_CREDIT_NOTE"]),
  restockBucket: z.enum(["SALEABLE", "QUARANTINE_INSPECTION"]).default("SALEABLE"),
  reason: optTrimmed(240, "Return Reason"),
  lines: z
    .array(
      z.object({
        productId: reqUuid("Product"),
        returnBaseQty: reqPosDec4("Return Quantity"),
      })
    )
    .min(1, "Enter at least one returned SKU quantity."),
});

export const stockTransferSchema = z
  .object({
    fromWarehouseId: reqUuid("From Warehouse"),
    toWarehouseId: reqUuid("To Warehouse"),
    productId: reqUuid("Product"),
    qtyBase: reqPosDec4("Transfer Quantity"),
    notes: optTrimmed(240, "Notes"),
  })
  .refine((d) => d.fromWarehouseId !== d.toWarehouseId, {
    path: ["toWarehouseId"],
    message: "Source and destination warehouses must be different.",
  });

export const createLoadSheetSchema = z.object({
  warehouseId: reqUuid("Dispatch Warehouse"),
  driverUserId: reqUuid("Driver"),
  routeBeatId: optUuid("Route Beat"),
  vehiclePlateNumber: optTrimmed(50, "Vehicle Plate"),
  dispatchDate: optAny()
    .transform((v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : new Date().toISOString().slice(0, 10))),
  orderIds: z.array(reqUuid("Order")).min(1, "Select at least one order for the load sheet."),
});

export const dispatchActionSchema = z.object({
  action: z.enum(["GATE_DISPATCH", "CONFIRM_EPOD"]),
  loadSheetId: optUuid("Load Sheet"),
  invoiceId: optUuid("Invoice"),
  epodMode: z.enum([
    "DELIVERED_OTP_VERIFIED",
    "DELIVERED_SIGNATURE_VERIFIED",
    "PARTIAL_DELIVERY_EXCEPTION",
    "REJECTED_AT_DOORSTEP",
  ]).default("DELIVERED_OTP_VERIFIED"),
  deliveryOtpCode: optTrimmed(10, "OTP"),
  epodPhotoKey: optTrimmed(300, "e-POD Photo"),
  codCollectedRs: optNonNegDec2("COD Collected"),
  deliveredLines: z
    .array(
      z.object({
        productId: reqUuid("Product"),
        deliveredBaseQty: optAny()
          .transform((v) => (v === undefined || v === null || String(v).trim() === "" ? "0.0000" : String(v).trim()))
          .refine((v) => DEC4_RE.test(v) && Number(v) >= 0, "Delivered Qty must be >= 0.")
          .transform((v) => Number(v).toFixed(4)),
      })
    )
    .optional(),
});

export const shiftOpenSchema = z.object({
  warehouseStoreId: reqUuid("Counter Store Warehouse"),
  openingFloatCash: optNonNegDec2("Opening Float"),
});

export const shiftCloseSchema = z.object({
  shiftId: reqUuid("POS Shift"),
  physicalCountedCash: optNonNegDec2("Physical Counted Cash"),
});

export function validateSalesSchema<T>(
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
