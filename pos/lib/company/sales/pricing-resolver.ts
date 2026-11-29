import { roundDivHalfUp, toCents } from "@/lib/core-engine/money";
import type { BuyerTier } from "./sales-types";
import { SalesDomainError } from "./sales-types";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

export function computeDiscountCents(
  baseCents: bigint,
  mode: "NONE" | "FLAT_RS" | "PERCENT",
  valueStr: string,
  label: string
): bigint {
  if (mode === "NONE") return BI_ZERO;
  const valCents = toCents(valueStr);
  if (valCents <= BI_ZERO) return BI_ZERO;
  if (mode === "PERCENT") {
    if (valCents > BI_SCALE4) throw new SalesDomainError("VALIDATION_ERROR", `${label} % cannot exceed 100%.`, 400);
    return roundDivHalfUp(baseCents * valCents, BI_SCALE4);
  }
  return valCents;
}

export interface PricingTierRuleInput {
  buyerTier: BuyerTier;
  standardUnitPrice: string;
  minFloorPrice: string;
}

export interface SpecialCustomerRateInput {
  agreedNetUnitPrice: string;
  minFloorPriceOverride: string | null;
}

export interface SaleableBatchPricingInput {
  expiryDate: string | null;
  printedMrpPrice: string;
  batchRetailerPriceOverride: string | null;
  availableBaseQty: string;
  isExpiredBlocked: boolean;
  isRecalledByPrincipal: boolean;
}

export interface ResolvedSellPricing {
  mrpPrice: string;
  baseTierUnitPrice: string;
  clearancePrice: string | null;
  effectiveUnitPrice: string;
  floorPrice: string | null;
}

export function resolveProductSellPricing(params: {
  buyerTier: BuyerTier;
  isWalkIn: boolean;
  canViewWholesale: boolean;
  canViewFloor: boolean;
  tiers: readonly PricingTierRuleInput[];
  specialRate: SpecialCustomerRateInput | null;
  activeBatches: readonly SaleableBatchPricingInput[];
}): ResolvedSellPricing {
  const tierMap = new Map(params.tiers.map((t) => [t.buyerTier, t]));

  let batchMrp: string | null = null;
  let batchClearance: string | null = null;
  for (const b of params.activeBatches) {
    if (b.isExpiredBlocked || b.isRecalledByPrincipal || Number(b.availableBaseQty) <= 0) {
      continue;
    }
    if (!batchMrp && toCents(b.printedMrpPrice) > BI_ZERO) {
      batchMrp = b.printedMrpPrice;
    }
    if (
      !batchClearance &&
      b.batchRetailerPriceOverride &&
      toCents(b.batchRetailerPriceOverride) > BI_ZERO
    ) {
      batchClearance = b.batchRetailerPriceOverride;
    }
  }

  const mrpPrice = tierMap.get("END_USER_MRP")?.standardUnitPrice ?? batchMrp ?? "0.00";
  const isEndUser = params.isWalkIn || params.buyerTier === "END_USER_MRP";

  if (isEndUser) {
    return {
      mrpPrice,
      baseTierUnitPrice: mrpPrice,
      clearancePrice: null,
      effectiveUnitPrice: mrpPrice,
      floorPrice: null,
    };
  }

  const fallbackTier =
    tierMap.get(params.buyerTier) ??
    tierMap.get("BUSINESS_RETAILER") ??
    tierMap.get("WHOLESALER") ??
    tierMap.get("END_USER_MRP");

  const resolvedTierPrice = params.specialRate
    ? params.specialRate.agreedNetUnitPrice
    : params.canViewWholesale && fallbackTier
      ? fallbackTier.standardUnitPrice
      : mrpPrice;

  const rawFloor = params.specialRate?.minFloorPriceOverride ?? fallbackTier?.minFloorPrice ?? null;
  const clearancePrice = params.canViewWholesale && batchClearance ? batchClearance : null;

  const effectiveUnitPrice =
    clearancePrice && toCents(clearancePrice) < toCents(resolvedTierPrice)
      ? clearancePrice
      : resolvedTierPrice;

  let floorPrice = params.canViewFloor && rawFloor ? rawFloor : null;
  if (floorPrice && clearancePrice && toCents(clearancePrice) < toCents(floorPrice)) {
    floorPrice = clearancePrice;
  }

  return {
    mrpPrice,
    baseTierUnitPrice: resolvedTierPrice,
    clearancePrice,
    effectiveUnitPrice,
    floorPrice,
  };
}
