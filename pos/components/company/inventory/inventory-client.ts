import type { BuyerTier, IndustryPreset, StockBucket, UomLevel } from "@/lib/company/inventory/types";

export const UOM_OPTIONS: Array<{ value: UomLevel; label: string }> = [
  { value: "PIECE", label: "Piece (Pc)" },
  { value: "DOZEN", label: "Dozen (12)" },
  { value: "INNER_BOX", label: "Inner Box" },
  { value: "MASTER_CARTON", label: "Master Carton" },
  { value: "PALLET", label: "Pallet" },
  { value: "KG", label: "Kilogram (Kg)" },
  { value: "LITER", label: "Liter (Ltr)" },
  { value: "METER", label: "Meter (Mtr)" },
];

export const BUYER_TIER_OPTIONS: Array<{ value: BuyerTier; label: string }> = [
  { value: "END_USER_MRP", label: "End User (MRP)" },
  { value: "VIP_MEMBER", label: "VIP Member" },
  { value: "BUSINESS_RETAILER", label: "Business Retailer" },
  { value: "WHOLESALER", label: "Wholesaler" },
  { value: "SUB_DISTRIBUTOR", label: "Sub-Distributor" },
  { value: "INSTITUTIONAL", label: "Institutional" },
];

export const STOCK_BUCKET_META: Record<
  StockBucket,
  { label: string; short: string; badgeClass: string; barClass: string }
> = {
  SALEABLE: {
    label: "Saleable",
    short: "Ready Stock",
    badgeClass: "border-success/30 bg-success/10 text-success",
    barClass: "bg-success",
  },
  SOFT_LOCKED_RESERVED: {
    label: "Soft-Locked",
    short: "Order Lock",
    badgeClass: "border-info/30 bg-info/10 text-info",
    barClass: "bg-info",
  },
  FREE_PROMO_POOL: {
    label: "Free Promo Pool",
    short: "Scheme Bonus",
    badgeClass: "border-primary/30 bg-primary/10 text-primary",
    barClass: "bg-primary",
  },
  PROMO_QUOTA_HOLD: {
    label: "Promo Quota Hold",
    short: "Quota Hold",
    badgeClass: "border-secondary/40 bg-secondary/10 text-secondary-foreground",
    barClass: "bg-secondary",
  },
  QUARANTINE_INSPECTION: {
    label: "Quarantine",
    short: "Inspection",
    badgeClass: "border-warning/30 bg-warning/10 text-warning",
    barClass: "bg-warning",
  },
  DAMAGED_SUPPLIER_CLAIM: {
    label: "Damaged / Claim",
    short: "Supplier Claim",
    badgeClass: "border-destructive/30 bg-destructive/10 text-destructive",
    barClass: "bg-destructive",
  },
  IN_TRANSIT_GIT: {
    label: "In Transit (GIT)",
    short: "Moving",
    badgeClass: "border-border bg-muted text-muted-foreground",
    barClass: "bg-muted-foreground",
  },
};

export const PRESET_DESCRIPTIONS: Record<IndustryPreset, string> = {
  FMCG_PHARMA: "FMCG & Pharma (Batch/FEFO & Expiry Shelf-Life)",
  ELECTRONICS_IMEI: "Electronics & Appliances (IMEI/Serial & Warranty)",
  APPAREL_MATRIX: "Apparel & Lifestyle (Size/Color Matrix)",
  GENERAL_WHOLESALE: "General Distribution & Wholesale",
};

export function formatRs(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "Masked";
  const num = Number(value);
  if (!Number.isFinite(num)) return "Rs. 0.00";
  return `Rs. ${num.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatQtyNum(value: string | number): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("en-PK", { maximumFractionDigits: 2 });
}

export async function inventoryApiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });

  if (!res.ok) {
    const errJson = (await res.json().catch(() => null)) as {
      error?: { message?: string } | null;
    } | null;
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

export async function runInventoryWithBusy(
  setBusy: (v: boolean) => void,
  setBanner: (b: { text: string; isError: boolean } | null) => void,
  action: () => Promise<string>
): Promise<boolean> {
  setBusy(true);
  setBanner(null);
  let ok = false;
  try {
    const message = await action();
    setBanner({ text: message, isError: false });
    ok = true;
  } catch (err) {
    setBanner({
      text: err instanceof Error ? err.message : "Unable to complete inventory operation.",
      isError: true,
    });
  }
  setBusy(false);
  return ok;
}
