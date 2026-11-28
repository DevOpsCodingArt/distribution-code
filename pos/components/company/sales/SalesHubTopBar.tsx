"use client";

import type { ReactElement } from "react";
import type { SalesWorkspacePayload } from "@/lib/company/sales/sales-types";
import { formatRs } from "./sales-format";
import { SalesIcon, type SalesIconName } from "./SalesIcons";

export type HubMode = "DESK" | "ORDERS";

export function HubTopBar({
  data,
  hubMode,
  onSelectMode,
  onOpenShift,
  onOpenTransfer,
}: {
  data: SalesWorkspacePayload;
  hubMode: HubMode;
  onSelectMode: (m: HubMode) => void;
  onOpenShift: () => void;
  onOpenTransfer: () => void;
}): ReactElement {
  const tabs: Array<{ id: HubMode; label: string; icon: SalesIconName; count: number | null; visible: boolean }> = [
    { id: "DESK", label: "Sell", icon: "store", count: null, visible: !data.permissions.isDriverOnly },
    { id: "ORDERS", label: "Orders & Dispatch", icon: "layers", count: data.kpis.readyToDispatchOrdersCount + data.kpis.inTransitLoadSheetsCount, visible: true },
  ];

  return (
    <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">Sales &amp; POS</h1>
            <kbd className="hidden md:inline-block rounded-md border border-kbd-border bg-kbd-bg px-1.5 py-0.5 font-mono text-[11px] font-semibold text-kbd-foreground">F2</kbd>
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-border-subtle bg-card p-1 shadow-sm no-scrollbar">
          {tabs.filter((t) => t.visible).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectMode(t.id)}
              className={`inline-flex min-h-11 md:min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                hubMode === t.id ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-card-subtle hover:text-foreground"
              }`}
            >
              <SalesIcon name={t.icon} className="h-3.5 w-3.5" />
              {t.label}
              {t.count !== null && (
                <span className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${hubMode === t.id ? "bg-primary-foreground/20" : "bg-card-subtle"}`}>
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {data.permissions.canDeskBill && (
          <button
            type="button"
            onClick={onOpenShift}
            className={`inline-flex min-h-11 md:min-h-0 flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-sm transition ${
              data.activeShift ? "border-success-border bg-success-subtle text-success" : "border-border bg-card text-foreground hover:bg-card-subtle"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${data.activeShift ? "bg-success" : "bg-muted-foreground"}`} />
            {data.activeShift ? `${data.activeShift.shiftNumber} · ${formatRs(data.activeShift.systemExpectedCash)}` : "Open POS Shift"}
          </button>
        )}
        {data.permissions.canTransferStock && (
          <button
            type="button"
            onClick={onOpenTransfer}
            className="inline-flex min-h-11 md:min-h-0 flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground shadow-sm transition hover:bg-card-subtle"
          >
            <SalesIcon name="transfer" className="h-3.5 w-3.5" />
            Transfer Stock
          </button>
        )}
      </div>
    </div>
  );
}
