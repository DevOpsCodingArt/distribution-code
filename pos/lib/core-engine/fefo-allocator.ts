import { fromScale4, toScale4 } from "./money";

const BI_ZERO = BigInt(0);

export interface FefoBatchCandidate {
  stockBalanceId: string;
  warehouseId: string;
  warehouseName: string;
  binCode: string | null;
  batchId: string;
  batchLotNumber: string;
  expiryDate: string | null;
  printedMrpPrice: string;
  availableBaseQty: string;
  isExpiredBlocked: boolean;
  isRecalledByPrincipal: boolean;
  createdAtIso: string;
}

export interface FefoAllocationSlice {
  stockBalanceId: string;
  batchId: string;
  batchLotNumber: string;
  warehouseName: string;
  binCode: string | null;
  expiryDate: string | null;
  printedMrpPrice: string;
  allocatedBaseQty: string;
}

export interface FefoAllocationResult {
  requestedBaseQty: string;
  allocatedBaseQty: string;
  shortfallBaseQty: string;
  hasMultipleMrps: boolean;
  distinctMrps: string[];
  slices: FefoAllocationSlice[];
}

export function allocateFefoBatches(
  candidates: readonly FefoBatchCandidate[],
  requestedBaseQtyRaw: string | number,
  strictFefoEnabled = true
): FefoAllocationResult {
  const requestedScale4 = toScale4(requestedBaseQtyRaw);
  const eligible = candidates.filter(
    (c) => !c.isExpiredBlocked && !c.isRecalledByPrincipal && toScale4(c.availableBaseQty) > BI_ZERO
  );

  eligible.sort((a, b) => {
    if (strictFefoEnabled) {
      if (a.expiryDate && b.expiryDate && a.expiryDate !== b.expiryDate) {
        return a.expiryDate.localeCompare(b.expiryDate);
      }
      if (a.expiryDate && !b.expiryDate) return -1;
      if (!a.expiryDate && b.expiryDate) return 1;
    }
    return a.createdAtIso.localeCompare(b.createdAtIso);
  });

  let remaining = requestedScale4;
  let allocated = BI_ZERO;
  const slices: FefoAllocationSlice[] = [];
  const mrps = new Set<string>();

  for (const row of eligible) {
    if (remaining <= BI_ZERO) break;
    const avail = toScale4(row.availableBaseQty);
    const take = avail < remaining ? avail : remaining;
    if (take <= BI_ZERO) continue;

    slices.push({
      stockBalanceId: row.stockBalanceId,
      batchId: row.batchId,
      batchLotNumber: row.batchLotNumber,
      warehouseName: row.warehouseName,
      binCode: row.binCode,
      expiryDate: row.expiryDate,
      printedMrpPrice: row.printedMrpPrice,
      allocatedBaseQty: fromScale4(take),
    });
    mrps.add(row.printedMrpPrice);
    allocated += take;
    remaining -= take;
  }

  return {
    requestedBaseQty: fromScale4(requestedScale4),
    allocatedBaseQty: fromScale4(allocated),
    shortfallBaseQty: fromScale4(remaining > BI_ZERO ? remaining : BI_ZERO),
    hasMultipleMrps: mrps.size > 1,
    distinctMrps: Array.from(mrps),
    slices,
  };
}
