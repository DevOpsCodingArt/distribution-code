import type { PersonaRoleType } from "@/lib/auth/permissions-catalog";
import type { ApprovalStatus, MakerCheckerActionType } from "@/lib/company/admin/admin-types";
import { refreshBellNow } from "@/lib/notifications/bell-store";
import { toast } from "@/lib/ui/toast";

export const ROLE_LABELS: Record<PersonaRoleType, string> = {
  SAAS_SUPER_ADMIN: "Super Admin",
  OWNER_CEO: "Owner / CEO",
  OPERATIONS_MANAGER: "Operations Manager",
  BILLING_OPERATOR_POS: "POS Cashier",
  PROCUREMENT_OFFICER: "Procurement Officer",
  WAREHOUSE_MANAGER: "Warehouse Manager",
  ORDER_TAKER_SFA: "Order Taker (SFA)",
  VAN_SALESMAN: "Van Salesman",
  DELIVERY_DRIVER: "Delivery Driver",
  CLAIMS_INSPECTOR: "Claims Inspector",
  FINANCE_CASHIER: "Finance Cashier",
  B2B_RETAILER_BUYER: "B2B Retailer",
  B2C_END_USER_BUYER: "B2C Consumer",
  SUPPLIER_PRINCIPAL_REP: "Principal Rep",
};

export const APPROVAL_ACTION_LABELS: Record<MakerCheckerActionType, string> = {
  FLOOR_PRICE_BARGAIN_OVERRIDE: "Floor Price Override",
  SOFT_LOCK_POS_PRIORITY_OVERRIDE: "Soft-Lock Preempt",
  CREDIT_GATE_HOLD_OVERRIDE: "Credit Gate Override",
  STOCK_VARIANCE_WRITE_OFF: "Stock Write-Off",
  HIGH_VALUE_CLAIM_APPROVAL: "High-Value Claim",
  OFFLINE_PRICE_VARIANCE_APPROVAL: "Offline Price Variance",
};

export const APPROVAL_STATUS_TONES: Record<ApprovalStatus, string> = {
  PENDING: "border-warning-border bg-warning-subtle text-warning",
  APPROVED: "border-success-border bg-success-subtle text-success",
  REJECTED: "border-destructive-border bg-destructive-subtle text-destructive",
  EXPIRED: "border-border bg-muted text-muted-foreground",
};

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  return d.toLocaleString("en-PK", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export async function adminApi<T>(url: string, init?: RequestInit): Promise<T> {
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

export async function runAdminAction(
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
