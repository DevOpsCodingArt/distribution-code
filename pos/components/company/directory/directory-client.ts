import type { B2bBuyerTier, B2cBuyerTier, CustomerChannelType } from "@/lib/company/directory/types";

export class DirectoryClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code = "REQUEST_FAILED", status = 400) {
    super(message);
    this.name = "DirectoryClientError";
    this.code = code;
    this.status = status;
  }
}

export async function directoryApiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });

  if (!response.ok) {
    const errPayload = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string } | null;
    } | null;
    throw new DirectoryClientError(
      errPayload?.error?.message ?? `Request failed (${response.status}).`,
      errPayload?.error?.code ?? "REQUEST_FAILED",
      response.status
    );
  }

  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: T | null;
    error?: { code?: string; message?: string } | null;
  } | null;

  if (!payload?.success || payload.data == null) {
    throw new DirectoryClientError(
      payload?.error?.message ?? `Invalid server response (${response.status}).`,
      payload?.error?.code ?? "REQUEST_FAILED",
      response.status
    );
  }

  return payload.data;
}

export async function runDirectoryWithBusy(
  setBusy: (v: boolean) => void,
  setBanner: (v: { text: string; isError: boolean } | null) => void,
  actionFn: () => Promise<string>
): Promise<boolean> {
  setBusy(true);
  setBanner(null);
  try {
    const msg = await actionFn();
    setBanner({ text: msg, isError: false });
    return true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Operation failed.";
    setBanner({ text: msg, isError: true });
    return false;
  } finally {
    setBusy(false);
  }
}

export const B2B_TIER_OPTIONS: Array<{ value: B2bBuyerTier; label: string }> = [
  { value: "BUSINESS_RETAILER", label: "Business Retailer" },
  { value: "WHOLESALER", label: "Wholesaler" },
  { value: "SUB_DISTRIBUTOR", label: "Sub-Distributor" },
  { value: "INSTITUTIONAL", label: "Institutional" },
];

export const B2C_TIER_OPTIONS: Array<{ value: B2cBuyerTier; label: string }> = [
  { value: "END_USER_MRP", label: "Standard Consumer (MRP)" },
  { value: "VIP_MEMBER", label: "VIP Member" },
];

export const CHANNEL_OPTIONS: Array<{ value: CustomerChannelType; label: string }> = [
  { value: "GENERAL_TRADE_KIRANA", label: "General Trade / Kirana" },
  { value: "WHOLESALE_SUB_DIST", label: "Wholesale / Sub-Dist" },
  { value: "MODERN_TRADE_SUPERMARKET", label: "Modern Trade / Mart" },
  { value: "PHARMACY", label: "Pharmacy" },
  { value: "HORECA", label: "Hotel / Restaurant (HoReCa)" },
  { value: "INSTITUTIONAL", label: "Institutional" },
];

export const WEEKDAY_OPTIONS: readonly string[] = [
  "DAILY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

export function formatRs(value: string | number | null | undefined): string {
  const num = Number(value ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `Rs ${safe.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function b2bTierBadgeClass(tier: B2bBuyerTier): string {
  if (tier === "WHOLESALER" || tier === "SUB_DISTRIBUTOR") {
    return "border-primary/30 bg-primary/10 text-primary";
  }
  if (tier === "INSTITUTIONAL") {
    return "border-info/30 bg-info/10 text-info";
  }
  return "border-border bg-card-subtle text-foreground";
}
