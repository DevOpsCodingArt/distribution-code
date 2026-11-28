import type { BuyerTier, ExpiryTier, UomLevel } from "@/lib/company/inventory/inventory-types";
import { refreshBellNow } from "@/lib/notifications/bell-store";
import { toast } from "@/lib/ui/toast";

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

export const EXPIRY_PILL_STYLES: Record<ExpiryTier, string> = {
  SHORT: "bg-warning-subtle text-warning border-warning-border",
  EXPIRED: "bg-destructive-subtle text-destructive border-destructive-border",
  LONG: "bg-success-subtle text-success border-success-border",
  NONE: "bg-muted text-muted-foreground border-border",
};

export function formatRs(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "Masked";
  const n = Number(value);
  if (!Number.isFinite(n)) return "Rs. 0.00";
  return `Rs. ${n.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatQty(value: string | number): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("en-PK", { maximumFractionDigits: 2 });
}

export async function storefrontApi<T>(url: string, init?: RequestInit): Promise<T> {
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

export async function runStorefrontAction(
  setBusy: (v: boolean) => void,
  action: () => Promise<string>
): Promise<{ ok: boolean; error?: string }> {
  setBusy(true);
  let out: { ok: boolean; error?: string } = { ok: false };
  try {
    const message = await action();
    toast.success(message);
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
