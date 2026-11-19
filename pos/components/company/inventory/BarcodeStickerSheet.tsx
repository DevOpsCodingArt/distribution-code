"use client";

import type { ReactElement } from "react";
import type { ProductDto } from "@/lib/company/inventory/types";

function encodePseudoBars(code: string): boolean[] {
  const bits: boolean[] = [true, false, true, false];
  for (let i = 0; i < code.length; i += 1) {
    const charCode = code.charCodeAt(i);
    for (let b = 0; b < 5; b += 1) {
      bits.push(((charCode >> b) & 1) === 1);
    }
    bits.push(false);
  }
  bits.push(true, false, true);
  return bits;
}

export function BarcodeStickerSheet({ product }: { product: ProductDto }): ReactElement {
  const targetUom = product.uoms.find((u) => u.barcodeEanUpc) ?? product.uoms[0];
  const barcodeText = targetUom?.barcodeEanUpc || product.skuCode;
  const bars = encodePseudoBars(barcodeText);

  return (
    <div className="rounded border border-border bg-card-subtle p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          Thermal Barcode Sticker Preview
        </span>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded border border-border bg-card px-2.5 py-1 text-[11px] font-semibold hover:bg-muted"
        >
          Print Label
        </button>
      </div>
      <div className="mx-auto max-w-xs rounded border border-border bg-background p-3 text-center text-foreground">
        <div className="truncate text-xs font-bold">{product.productName}</div>
        <svg
          viewBox={`0 0 ${bars.length * 2} 36`}
          className="mx-auto my-2 h-9 w-full max-w-[220px] text-foreground"
          role="img"
          aria-label={`Barcode ${barcodeText}`}
        >
          {bars.map((on, idx) =>
            on ? <rect key={idx} x={idx * 2} y={0} width={1.6} height={36} fill="currentColor" /> : null
          )}
        </svg>
        <div className="flex items-center justify-between font-mono text-[10px]">
          <span>{barcodeText}</span>
          <span>
            {targetUom?.uomName ?? product.baseUom} · {product.latestMrpPrice ? `MRP Rs.${product.latestMrpPrice}` : product.skuCode}
          </span>
        </div>
      </div>
    </div>
  );
}
