"use client";

import type { ReactElement } from "react";

export interface ScannedCartonItem {
  code: string;
  name: string;
  tierPrice: string;
  status: string;
}

interface ScanStatusCardProps {
  item: ScannedCartonItem;
}

export function ScanStatusCard({ item }: ScanStatusCardProps): ReactElement {
  return (
    <div
      className="absolute bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:w-64 rounded-md bg-sidebar text-sidebar-foreground border border-sidebar-border p-3 shadow-sm"
      style={{ transform: "translateZ(40px)" }}
    >
      <div className="flex items-center justify-between text-[11px] font-mono text-sidebar-muted">
        <span>{item.code}</span>
        <span className="text-success font-semibold">● SCANNED</span>
      </div>
      <div className="text-xs font-semibold text-sidebar-foreground mt-1">
        {item.name}
      </div>
      <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-sidebar-border">
        <span className="font-mono text-[10px] text-info">{item.status}</span>
        <span className="font-mono text-sm font-bold text-sidebar-foreground tabular-nums">
          {item.tierPrice}
        </span>
      </div>
    </div>
  );
}

