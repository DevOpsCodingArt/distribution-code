import { customerChannelTypeEnum } from "@/db/schema/00-enums";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import {
  DirectoryDomainError,
  type B2bBuyerTier,
  type B2cBuyerTier,
  type CustomerChannelType,
} from "./types";

const B2B_TIERS = new Set<string>([
  "BUSINESS_RETAILER",
  "WHOLESALER",
  "SUB_DISTRIBUTOR",
  "INSTITUTIONAL",
]);

const B2C_TIERS = new Set<string>(["END_USER_MRP", "VIP_MEMBER"]);
const CHANNEL_SET = new Set<string>(customerChannelTypeEnum.enumValues);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export function assertManageB2bPermission(session: HydratedSessionPayload): void {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Buyer accounts cannot manage trade directory.");
  }
  const allowed =
    session.permissions.includes("customers.manage_b2b") ||
    session.permissions.includes("orders.scope_any_customer") ||
    session.permissions.includes("orders.soft_lock") ||
    session.permissions.includes("rbac.manage_users");
  if (!allowed) {
    throw new AuthError("FORBIDDEN", 403, "Missing permission to manage trade accounts.");
  }
}

export function assertManageB2cPermission(session: HydratedSessionPayload): void {
  if (session.permissions.includes("orders.scope_self_only")) {
    throw new AuthError("FORBIDDEN", 403, "Buyer accounts cannot manage direct consumers.");
  }
  const allowed =
    session.permissions.includes("customers.manage_b2c") ||
    session.permissions.includes("pos.counter_bill") ||
    session.permissions.includes("orders.scope_any_customer") ||
    session.permissions.includes("rbac.manage_users");
  if (!allowed) {
    throw new AuthError("FORBIDDEN", 403, "Missing permission to manage direct consumers.");
  }
}

export function requireText(value: unknown, fieldName: string, maxLen = 255): string {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s) {
    throw new DirectoryDomainError("VALIDATION_ERROR", `${fieldName} is required.`, 400);
  }
  if (s.length > maxLen) {
    throw new DirectoryDomainError("VALIDATION_ERROR", `${fieldName} exceeds ${maxLen} characters.`, 400);
  }
  return s;
}

export function optionalText(value: unknown, maxLen = 255): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s) return null;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export function normalizePhone(value: unknown, fieldName = "Phone"): string {
  const raw = requireText(value, fieldName, 30).replace(/[\s()-]/g, "");
  if (raw.length < 7) {
    throw new DirectoryDomainError("VALIDATION_ERROR", `${fieldName} must be at least 7 digits.`, 400);
  }
  return raw;
}

export function parseB2bTier(value: unknown, fallback: B2bBuyerTier = "BUSINESS_RETAILER"): B2bBuyerTier {
  if (value === undefined || value === null || value === "") return fallback;
  const s = typeof value === "string" ? value.trim() : "";
  if (!B2B_TIERS.has(s)) {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Invalid B2B buyer tier.", 400);
  }
  return s as B2bBuyerTier;
}

export function parseB2cTier(value: unknown, fallback: B2cBuyerTier = "END_USER_MRP"): B2cBuyerTier {
  if (value === undefined || value === null || value === "") return fallback;
  const s = typeof value === "string" ? value.trim() : "";
  if (!B2C_TIERS.has(s)) {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Consumer tier must be END_USER_MRP or VIP_MEMBER.", 400);
  }
  return s as B2cBuyerTier;
}

export function parseChannelType(
  value: unknown,
  fallback: CustomerChannelType = "GENERAL_TRADE_KIRANA"
): CustomerChannelType {
  if (value === undefined || value === null || value === "") return fallback;
  const s = typeof value === "string" ? value.trim() : "";
  if (!CHANNEL_SET.has(s)) {
    throw new DirectoryDomainError("VALIDATION_ERROR", "Invalid customer channelType.", 400);
  }
  return s as CustomerChannelType;
}

export function parseDecimal2(value: unknown, fieldName: string, fallback = "0.00"): string {
  if (value === undefined || value === null || value === "") return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new DirectoryDomainError("VALIDATION_ERROR", `${fieldName} must be a non-negative number.`, 400);
  }
  return num.toFixed(2);
}

export function parseBoundedInt(
  value: unknown,
  fieldName: string,
  min: number,
  max: number,
  fallback: number
): number {
  if (value === undefined || value === null || value === "") return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || Math.trunc(num) < min || Math.trunc(num) > max) {
    throw new DirectoryDomainError("VALIDATION_ERROR", `${fieldName} must be between ${min} and ${max}.`, 400);
  }
  return Math.trunc(num);
}
