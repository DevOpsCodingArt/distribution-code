import type { TenantLifecycleStatus } from "@/lib/admin/admin-types";

export async function superAdminApi<T>(url: string, init?: RequestInit): Promise<T> {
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

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-PK", { day: "2-digit", month: "short", year: "numeric" });
}

export const TENANT_STATUS_TONES: Record<TenantLifecycleStatus, string> = {
  ACTIVE: "border-success-border bg-success-subtle text-success",
  TRIAL: "border-info-border bg-info-subtle text-info",
  SUSPENDED: "border-destructive-border bg-destructive-subtle text-destructive",
  ARCHIVED: "border-border bg-card-subtle text-muted-foreground",
};
