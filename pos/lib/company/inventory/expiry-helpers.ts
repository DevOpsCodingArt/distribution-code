import type { ExpiryTier } from "./inventory-types";

const DAY_MS = 86_400_000;

export function getTodayUtcYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export function diffDaysFromToday(expiryYmd: string | null | undefined, todayYmd = getTodayUtcYmd()): number | null {
  if (!expiryYmd || !/^\d{4}-\d{2}-\d{2}$/.test(expiryYmd)) return null;
  const expMs = Date.parse(`${expiryYmd}T00:00:00Z`);
  const todayMs = Date.parse(`${todayYmd}T00:00:00Z`);
  if (!Number.isFinite(expMs) || !Number.isFinite(todayMs)) return null;
  return Math.floor((expMs - todayMs) / DAY_MS);
}

export function classifyBatchExpiry(
  expiryYmd: string | null | undefined,
  minShelfPolicyDays: number,
  isExpiredBlocked = false,
  todayYmd = getTodayUtcYmd()
): { daysUntilExpiry: number | null; expiryTier: ExpiryTier } {
  const days = diffDaysFromToday(expiryYmd, todayYmd);
  if (isExpiredBlocked || (days !== null && days <= 0)) {
    return { daysUntilExpiry: days, expiryTier: "EXPIRED" };
  }
  if (days === null) {
    return { daysUntilExpiry: null, expiryTier: "NONE" };
  }
  const threshold = minShelfPolicyDays > 0 ? minShelfPolicyDays : 90;
  return {
    daysUntilExpiry: days,
    expiryTier: days < threshold ? "SHORT" : "LONG",
  };
}

export function formatExpiryBadge(tier: ExpiryTier, days: number | null): string {
  if (tier === "EXPIRED") {
    return days !== null && days < 0 ? `Expired (${Math.abs(days)}d ago)` : "Expired";
  }
  if (tier === "SHORT" && days !== null) return `Short Expiry · ${days}d left`;
  if (tier === "LONG" && days !== null) return `Long Expiry · ${days}d left`;
  return "No Expiry";
}
