import { fromScale4, roundDivHalfUp, toScale4 } from "./money";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

export interface UomFactorEntry {
  uomName: string;
  conversionToBaseQty: string;
}

const UOM_SHORT_LABELS: Record<string, string> = {
  PALLET: "Plt",
  MASTER_CARTON: "Ctn",
  INNER_BOX: "Box",
  DOZEN: "Dzn",
  PIECE: "Pc",
  KG: "Kg",
  LITER: "Ltr",
  METER: "Mtr",
};

export function shortUomLabel(uomName: string): string {
  return UOM_SHORT_LABELS[uomName] ?? uomName;
}

export function convertToBaseQty(enteredQty: string | number, conversionToBaseQty: string | number): string {
  const qtyScale4 = toScale4(enteredQty);
  const factorScale4 = toScale4(conversionToBaseQty);
  if (qtyScale4 < BI_ZERO || factorScale4 <= BI_ZERO) {
    throw new Error("UOM conversion quantities must be non-negative with positive factor.");
  }
  const baseScale4 = roundDivHalfUp(qtyScale4 * factorScale4, BI_SCALE4);
  return fromScale4(baseScale4);
}

export function formatBaseQtyBreakdown(
  totalBaseQty: string | number,
  uoms: readonly UomFactorEntry[],
  baseUomName = "PIECE"
): string {
  let rem = toScale4(totalBaseQty);
  if (rem <= BI_ZERO) return `0 ${shortUomLabel(baseUomName)}`;

  const sorted = [...uoms]
    .map((u) => ({ uomName: u.uomName, factorScale4: toScale4(u.conversionToBaseQty) }))
    .filter((u) => u.factorScale4 > BI_ZERO)
    .sort((a, b) => (a.factorScale4 === b.factorScale4 ? 0 : a.factorScale4 > b.factorScale4 ? -1 : 1));

  if (sorted.length === 0) {
    return `${fromScale4(rem).replace(/\.0000$/, "")} ${shortUomLabel(baseUomName)}`;
  }

  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const entry = sorted[i];
    const isSmallest = i === sorted.length - 1 || entry.factorScale4 <= BI_SCALE4;
    if (isSmallest && entry.factorScale4 === BI_SCALE4) {
      if (rem > BI_ZERO || parts.length === 0) {
        const display = fromScale4(rem).replace(/\.?0+$/, "");
        parts.push(`${display} ${shortUomLabel(entry.uomName)}`);
        rem = BI_ZERO;
      }
      break;
    }
    const wholeCount = rem / entry.factorScale4;
    if (wholeCount > BI_ZERO) {
      parts.push(`${wholeCount.toString()} ${shortUomLabel(entry.uomName)}`);
      rem -= wholeCount * entry.factorScale4;
    }
  }

  if (rem > BI_ZERO) {
    const display = fromScale4(rem).replace(/\.?0+$/, "");
    parts.push(`${display} ${shortUomLabel(baseUomName)}`);
  }

  return parts.length > 0 ? parts.join(" + ") : `0 ${shortUomLabel(baseUomName)}`;
}
