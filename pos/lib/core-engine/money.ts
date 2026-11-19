const BI_ZERO = BigInt(0);
const BI_ONE = BigInt(1);
const BI_TWO = BigInt(2);
const BI_HUNDRED = BigInt(100);
const BI_TEN_THOUSAND = BigInt(10000);

function parseDecimalToScaledInt(raw: string | number, scaleDigits: number): bigint {
  const str = String(raw ?? "0").trim();
  if (!str) return BI_ZERO;
  const negative = str.startsWith("-");
  const clean = negative ? str.slice(1) : str;
  const parts = clean.split(".");
  if (parts.length > 2) throw new Error(`Invalid numeric value: "${str}"`);
  const intPart = parts[0] || "0";
  const fracRaw = parts[1] || "";
  if (!/^\d+$/.test(intPart) || (fracRaw && !/^\d+$/.test(fracRaw))) {
    throw new Error(`Invalid numeric format: "${str}"`);
  }
  const padded = fracRaw.padEnd(scaleDigits + 1, "0");
  const keep = padded.slice(0, scaleDigits);
  const roundDigit = Number(padded[scaleDigits] ?? "0");
  const mult = BigInt(10) ** BigInt(scaleDigits);
  let scaled = BigInt(intPart) * mult + BigInt(keep || "0");
  if (roundDigit >= 5) scaled += BI_ONE;
  return negative ? -scaled : scaled;
}

function formatScaledInt(value: bigint, scaleDigits: number): string {
  const negative = value < BI_ZERO;
  const abs = negative ? -value : value;
  const mult = BigInt(10) ** BigInt(scaleDigits);
  const intPart = abs / mult;
  const fracPart = (abs % mult).toString().padStart(scaleDigits, "0");
  return `${negative ? "-" : ""}${intPart.toString()}.${fracPart}`;
}

export function toCents(raw: string | number): bigint {
  return parseDecimalToScaledInt(raw, 2);
}

export function fromCents(cents: bigint): string {
  return formatScaledInt(cents, 2);
}

export function toScale4(raw: string | number): bigint {
  return parseDecimalToScaledInt(raw, 4);
}

export function fromScale4(scaled: bigint): string {
  return formatScaledInt(scaled, 4);
}

export function roundDivHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator === BI_ZERO) throw new Error("Division by zero in fixed-point math.");
  const neg = (numerator < BI_ZERO) !== (denominator < BI_ZERO);
  const absNum = numerator < BI_ZERO ? -numerator : numerator;
  const absDen = denominator < BI_ZERO ? -denominator : denominator;
  const q = absNum / absDen;
  const rem = absNum % absDen;
  const rounded = rem * BI_TWO >= absDen ? q + BI_ONE : q;
  return neg ? -rounded : rounded;
}

export function multiplyScale4ByPriceCents(qtyScale4: bigint, unitCostScale4: bigint): bigint {
  return roundDivHalfUp(qtyScale4 * unitCostScale4, BigInt(1000000));
}

export function computePercentCents(amountCents: bigint, pctRaw: string | number): bigint {
  const pctScaled2 = toCents(pctRaw);
  return roundDivHalfUp(amountCents * pctScaled2, BI_TEN_THOUSAND);
}

export function computeWeightedAvgScale4(
  existingQtyScale4: bigint,
  existingCostScale4: bigint,
  incomingQtyScale4: bigint,
  incomingCostScale4: bigint
): bigint {
  const totalQty = existingQtyScale4 + incomingQtyScale4;
  if (totalQty <= BI_ZERO) return incomingCostScale4;
  const existingValue = existingQtyScale4 > BI_ZERO ? existingQtyScale4 * existingCostScale4 : BI_ZERO;
  const incomingValue = incomingQtyScale4 > BI_ZERO ? incomingQtyScale4 * incomingCostScale4 : BI_ZERO;
  return roundDivHalfUp(existingValue + incomingValue, totalQty);
}

export function allocateRemainderPaisa(totalCents: bigint, weights: bigint[]): bigint[] {
  if (weights.length === 0) return [];
  if (totalCents === BI_ZERO) return weights.map(() => BI_ZERO);
  const sumWeights = weights.reduce((acc, w) => acc + (w > BI_ZERO ? w : BI_ZERO), BI_ZERO);
  if (sumWeights <= BI_ZERO) {
    const equalCount = BigInt(weights.length);
    const base = totalCents / equalCount;
    let rem = totalCents % equalCount;
    return weights.map(() => {
      const extra = rem > BI_ZERO ? BI_ONE : BI_ZERO;
      if (rem > BI_ZERO) rem -= BI_ONE;
      return base + extra;
    });
  }

  const shares = weights.map((w) => {
    const positive = w > BI_ZERO ? w : BI_ZERO;
    const raw = totalCents * positive;
    const floor = raw / sumWeights;
    const remainder = raw % sumWeights;
    return { floor, remainder };
  });

  let leftover = totalCents - shares.reduce((acc, s) => acc + s.floor, BI_ZERO);
  const order = shares
    .map((s, idx) => ({ idx, remainder: s.remainder }))
    .sort((a, b) => (a.remainder === b.remainder ? a.idx - b.idx : a.remainder > b.remainder ? -1 : 1));

  const out = shares.map((s) => s.floor);
  let ptr = 0;
  while (leftover > BI_ZERO && ptr < order.length) {
    out[order[ptr].idx] += BI_ONE;
    leftover -= BI_ONE;
    ptr += 1;
  }
  return out;
}

export function centsToDisplayScale4(cents: bigint): string {
  return formatScaledInt(cents * BI_HUNDRED, 4);
}
