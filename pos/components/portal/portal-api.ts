import type { OrderFulfillmentStatus } from "@/lib/company/sales/sales-types";
import type { PortalClaimCategory } from "@/lib/portal/portal-types";

export async function portalApi<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    error?: { message?: string };
  } | null;
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message ?? `Request failed (${res.status}).`);
  }
  return json.data as T;
}

export function formatRs(val: string | number | null | undefined): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return "Rs. 0";
  return `Rs. ${n.toLocaleString("en-PK", {
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatQty(val: string | number | null | undefined): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return "0";
  return n % 1 === 0 ? String(Math.round(n)) : n.toFixed(2).replace(/\.?0+$/, "");
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-PK", { day: "2-digit", month: "short", year: "numeric" });
}

export const PORTAL_ORDER_STATUS_META: Record<
  OrderFulfillmentStatus,
  { label: string; tone: string; step: number }
> = {
  DRAFT_PARKED: { label: "Draft", tone: "border-border bg-card-subtle text-muted-foreground", step: 0 },
  SOFT_LOCKED_PENDING: { label: "Order Reserved", tone: "border-warning-border bg-warning-subtle text-warning", step: 1 },
  PRICE_VARIANCE_HOLD: { label: "Under Review", tone: "border-warning-border bg-warning-subtle text-warning", step: 1 },
  APPROVED_FOR_PICKING: { label: "Approved", tone: "border-info-border bg-info-subtle text-info", step: 2 },
  PACKED_ON_LOAD_SHEET: { label: "Packed for Dispatch", tone: "border-primary/30 bg-primary-subtle text-primary", step: 3 },
  INVOICED_DISPATCHED: { label: "In Transit", tone: "border-primary/40 bg-primary-subtle text-primary", step: 3 },
  DELIVERED_FULL: { label: "Delivered", tone: "border-success-border bg-success-subtle text-success", step: 4 },
  DELIVERED_PARTIAL: { label: "Partially Delivered", tone: "border-warning-border bg-warning-subtle text-warning", step: 4 },
  BACKORDERED_SHORT_STOCK: { label: "Backordered", tone: "border-warning-border bg-warning-subtle text-warning", step: 1 },
  CANCELLED_OR_REJECTED: { label: "Cancelled / Rejected", tone: "border-destructive-border bg-destructive-subtle text-destructive", step: -1 },
};

export const CLAIM_CATEGORY_LABELS: Record<PortalClaimCategory, string> = {
  TRANSIT_DAMAGE_LEAKAGE: "Transit Damage / Leakage",
  SHORT_DELIVERY: "Short Delivery",
  WRONG_SKU_OR_BATCH: "Wrong SKU or Batch",
  EXPIRED_OR_NEAR_EXPIRY: "Expired / Near-Expiry",
  MANUFACTURING_DEFECT: "Manufacturing Defect",
  PRODUCT_RECALL: "Product Recall",
  POS_COUNTER_EXCHANGE: "Counter Exchange",
  RATE_OR_SCHEME_OMISSION: "Rate / Scheme Omission",
};

export const PORTAL_CART_EVENT = "nexapos:portal-cart-count";

export function emitPortalCartCount(count: number): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<number>(PORTAL_CART_EVENT, { detail: count }));
}
