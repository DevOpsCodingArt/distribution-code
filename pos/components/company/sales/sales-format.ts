import type { CustomerKhataRowDto } from "@/lib/company/finance/finance-types";
import type {
  BuyerTier,
  EpodStatus,
  OrderFulfillmentStatus,
  SalesCatalogProductDto,
  SalesProductUomDto,
  ShopCardDto,
  ShopWorkspacePayload,
  UomLevel,
} from "@/lib/company/sales/sales-types";
import { refreshBellNow } from "@/lib/notifications/bell-store";
import { toast, type ToastAction } from "@/lib/ui/toast";

export type DiscountMode = "NONE" | "FLAT_RS" | "PERCENT";

export interface CartItemDraft {
  productId: string;
  productName: string;
  skuCode: string;
  uoms: SalesProductUomDto[];
  orderedUom: UomLevel;
  uomFactor: number;
  orderedQty: number;
  standardUnitPrice: number;
  discountType: DiscountMode;
  discountValue: string;
  floorPrice: number | null;
  readyBaseQty: number;
  lockedBaseQty: number;
}

function roundMoney2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function calcLinePricing(line: CartItemDraft): {
  baseUnits: number;
  lineGross: number;
  lineDiscount: number;
  lineNet: number;
  effectiveUnitRate: number;
  exceedsStock: boolean;
  invalidDiscount: boolean;
} {
  const baseUnits = line.orderedQty * line.uomFactor;
  const lineGross = roundMoney2(line.standardUnitPrice * baseUnits);
  const rawVal = Math.max(0, Number(line.discountValue) || 0);
  const rawDisc =
    line.discountType === "PERCENT"
      ? roundMoney2((lineGross * Math.min(100, rawVal)) / 100)
      : line.discountType === "FLAT_RS"
        ? roundMoney2(rawVal)
        : 0;
  const invalidDiscount = rawDisc >= lineGross && lineGross > 0;
  const lineDiscount = invalidDiscount ? Math.max(0, roundMoney2(lineGross - 0.01)) : rawDisc;
  const lineNet = roundMoney2(lineGross - lineDiscount);
  const effectiveUnitRate = baseUnits > 0 ? lineNet / baseUnits : line.standardUnitPrice;
  return {
    baseUnits,
    lineGross,
    lineDiscount,
    lineNet,
    effectiveUnitRate,
    exceedsStock: baseUnits > line.readyBaseQty,
    invalidDiscount,
  };
}

export function calcCartTotals(
  cart: CartItemDraft[],
  billDiscountType: DiscountMode,
  billDiscountValue: string,
  isWalkIn: boolean
): {
  baseUnits: number;
  grossTotal: number;
  itemDiscountTotal: number;
  subtotalAfterItems: number;
  billDiscount: number;
  totalDiscount: number;
  netTotal: number;
  hasFloorBreach: boolean;
  hasInvalidDiscount: boolean;
} {
  let baseUnits = 0;
  let grossTotal = 0;
  let itemDiscountTotal = 0;
  let subtotalAfterItems = 0;
  let hasInvalidDiscount = false;

  const lines = cart.map((l) => {
    const p = calcLinePricing(l);
    baseUnits += p.baseUnits;
    grossTotal = roundMoney2(grossTotal + p.lineGross);
    itemDiscountTotal = roundMoney2(itemDiscountTotal + p.lineDiscount);
    subtotalAfterItems = roundMoney2(subtotalAfterItems + p.lineNet);
    if (p.invalidDiscount) hasInvalidDiscount = true;
    return { line: l, pricing: p };
  });

  const rawBillVal = Math.max(0, Number(billDiscountValue) || 0);
  const rawBillDisc =
    billDiscountType === "PERCENT"
      ? roundMoney2((subtotalAfterItems * Math.min(100, rawBillVal)) / 100)
      : billDiscountType === "FLAT_RS"
        ? roundMoney2(rawBillVal)
        : 0;
  const billInvalid = subtotalAfterItems > 0 && rawBillDisc >= subtotalAfterItems;
  if (billInvalid) hasInvalidDiscount = true;
  const billDiscount = billInvalid ? Math.max(0, roundMoney2(subtotalAfterItems - 0.01)) : rawBillDisc;
  const totalDiscount = roundMoney2(itemDiscountTotal + billDiscount);
  const netTotal = roundMoney2(grossTotal - totalDiscount);

  const hasFloorBreach =
    !isWalkIn &&
    lines.some(({ line, pricing }) => {
      if (line.floorPrice === null || pricing.baseUnits <= 0) return false;
      const proRataBill = subtotalAfterItems > 0 ? roundMoney2((billDiscount * pricing.lineNet) / subtotalAfterItems) : 0;
      const effNet = pricing.lineNet - proRataBill;
      const effUnit = effNet / pricing.baseUnits;
      return effUnit < line.floorPrice - 0.0001;
    });

  return {
    baseUnits,
    grossTotal,
    itemDiscountTotal,
    subtotalAfterItems,
    billDiscount,
    totalDiscount,
    netTotal,
    hasFloorBreach,
    hasInvalidDiscount,
  };
}

export const TIER_LABELS: Record<BuyerTier, string> = {
  END_USER_MRP: "Walk-In MRP",
  VIP_MEMBER: "VIP Member",
  BUSINESS_RETAILER: "Retailer",
  WHOLESALER: "Wholesaler",
  SUB_DISTRIBUTOR: "Sub-Distributor",
  INSTITUTIONAL: "Institutional",
};

export const ORDER_STATUS_META: Record<OrderFulfillmentStatus, { label: string; tone: string }> = {
  DRAFT_PARKED: { label: "Parked", tone: "border-border bg-muted text-muted-foreground" },
  SOFT_LOCKED_PENDING: { label: "Soft-Locked", tone: "border-warning-border bg-warning-subtle text-warning" },
  PRICE_VARIANCE_HOLD: { label: "Price Hold", tone: "border-destructive-border bg-destructive-subtle text-destructive" },
  APPROVED_FOR_PICKING: { label: "Ready to Pick", tone: "border-primary/30 bg-primary-subtle text-primary" },
  PACKED_ON_LOAD_SHEET: { label: "Loading at Gate", tone: "border-warning-border bg-warning-subtle text-warning" },
  INVOICED_DISPATCHED: { label: "In Transit", tone: "border-primary/30 bg-primary-subtle text-primary" },
  DELIVERED_FULL: { label: "Delivered", tone: "border-success-border bg-success-subtle text-success" },
  DELIVERED_PARTIAL: { label: "Partial Drop", tone: "border-warning-border bg-warning-subtle text-warning" },
  BACKORDERED_SHORT_STOCK: { label: "Backordered", tone: "border-destructive-border bg-destructive-subtle text-destructive" },
  CANCELLED_OR_REJECTED: { label: "Cancelled", tone: "border-border bg-muted text-muted-foreground" },
};

export const EPOD_STATUS_META: Record<EpodStatus, { label: string; tone: string }> = {
  COUNTER_HANDOVER: { label: "Desk Handover", tone: "border-success-border bg-success-subtle text-success" },
  IN_TRANSIT: { label: "In Transit", tone: "border-primary/30 bg-primary-subtle text-primary" },
  DELIVERED_OTP_VERIFIED: { label: "Delivered (OTP)", tone: "border-success-border bg-success-subtle text-success" },
  DELIVERED_SIGNATURE_VERIFIED: { label: "Delivered (e-POD)", tone: "border-success-border bg-success-subtle text-success" },
  PARTIAL_DELIVERY_EXCEPTION: { label: "Partial", tone: "border-warning-border bg-warning-subtle text-warning" },
  REJECTED_AT_DOORSTEP: { label: "Rejected", tone: "border-destructive-border bg-destructive-subtle text-destructive" },
};

export function formatRs(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "Rs. 0.00";
  const n = Number(value);
  if (!Number.isFinite(n)) return "Rs. 0.00";
  return `${n < 0 ? "-Rs. " : "Rs. "}${Math.abs(n).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatQty(value: string | number): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("en-PK", { maximumFractionDigits: 2 });
}

export function formatLockCountdown(iso: string | null): string {
  if (!iso) return "No lock";
  const diffMin = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (diffMin <= 0) return "Expired";
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return hrs > 0 ? `${hrs}h ${mins}m left` : `${mins}m left`;
}

export function computeCreditPct(balance: string, limit: string): number {
  const lim = Number(limit);
  if (!Number.isFinite(lim) || lim <= 0) return 0;
  const bal = Number(balance);
  if (!Number.isFinite(bal) || bal <= 0) return 0;
  return Math.min(100, Math.round((bal / lim) * 100));
}

export async function salesApi<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const errJson = (await res.json().catch(() => null)) as { error?: { message?: string } | null } | null;
    throw new Error(errJson?.error?.message ?? `Request failed (${res.status}).`);
  }
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    error?: { message?: string } | null;
  } | null;
  if (!json?.success || json.data === undefined) {
    throw new Error(json?.error?.message ?? `Request failed (${res.status}).`);
  }
  return json.data;
}

export async function runSalesAction(
  setBusy: (v: boolean) => void,
  action: () => Promise<string | { title: string; description?: string; action?: ToastAction }>
): Promise<{ ok: boolean; error?: string }> {
  setBusy(true);
  let out: { ok: boolean; error?: string } = { ok: false };
  try {
    const res = await action();
    if (typeof res === "string") toast.success(res);
    else toast.success(res.title, { description: res.description, action: res.action });
    if (typeof window !== "undefined") window.setTimeout(() => refreshBellNow(), 400);
    out = { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Operation failed.";
    toast.error(msg);
    out = { ok: false, error: msg };
  }
  setBusy(false);
  return out;
}

export async function loadShop360Payload(params: {
  customerId: string | null;
  isWalkIn: boolean;
  warehouseId?: string | null;
}): Promise<ShopWorkspacePayload> {
  const qs = new URLSearchParams();
  if (params.isWalkIn) qs.set("walkIn", "1");
  else if (params.customerId) qs.set("shopId", params.customerId);
  if (params.warehouseId) qs.set("warehouseId", params.warehouseId);
  return salesApi<ShopWorkspacePayload>(`/api/company/sales?${qs.toString()}`);
}

export function toKhataCustomer(shop: ShopCardDto): CustomerKhataRowDto {
  return {
    id: shop.id,
    customerCode: shop.customerCode,
    shopOrBuyerName: shop.shopOrBuyerName,
    phone: shop.phone,
    whatsappPhone: shop.whatsappPhone,
    buyerTier: shop.buyerTier,
    allowCreditBilling: shop.allowCreditBilling,
    allowChequePayment: true,
    creditLimitAmount: shop.creditLimitAmount,
    creditAgingLimitDays: shop.creditAgingLimitDays,
    currentOutstandingBalance: shop.currentOutstandingBalance,
    pendingPdcAmount: "0.00",
    openUnpaidBillsCount: shop.openUnpaidBillsCount,
    overdueBillsCount: shop.overdueBillsCount,
    hasChequeBounceLock: shop.hasChequeBounceLock,
    isVerifiedActive: true,
  };
}

export function buildCartLine(product: SalesCatalogProductDto, uom: UomLevel, factor: number): CartItemDraft {
  return {
    productId: product.id,
    productName: product.productName,
    skuCode: product.skuCode,
    uoms: product.uoms,
    orderedUom: uom,
    uomFactor: factor,
    orderedQty: 1,
    standardUnitPrice: Number(product.tierUnitPrice),
    discountType: "NONE",
    discountValue: "",
    floorPrice: product.floorPrice ? Number(product.floorPrice) : null,
    readyBaseQty: Number(product.readyBaseQty),
    lockedBaseQty: Number(product.lockedBaseQty),
  };
}

export function upsertQuickCart(
  prev: CartItemDraft[],
  product: SalesCatalogProductDto,
  uom: UomLevel,
  factor: number
): CartItemDraft[] {
  const ex = prev.find((i) => i.productId === product.id);
  if (ex) return prev.map((i) => (i.productId === product.id ? { ...i, orderedQty: i.orderedQty + 1 } : i));
  return [...prev, buildCartLine(product, uom, factor)];
}
