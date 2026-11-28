"use client";

import { useState, type ReactElement } from "react";
import type { SalesWorkspacePayload } from "@/lib/company/sales/sales-types";
import { DispatchFleetPanel } from "./DispatchFleetPanel";
import { OrderQueuePanel } from "./OrderQueuePanel";
import { SalesIcon } from "./SalesIcons";
import type { PrintDocumentTarget } from "./SalesPrintPreviewModal";

export type OrdersHubSubTab = "QUEUE" | "DISPATCH";

export function OrdersAndDispatchHub({
  data,
  initialSubTab = "QUEUE",
  busy,
  onOrderAction,
  onCreateLoadSheet,
  onDispatchAction,
  onPrintDoc,
}: {
  data: SalesWorkspacePayload;
  initialSubTab?: OrdersHubSubTab;
  busy: boolean;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
  onCreateLoadSheet: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onDispatchAction: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
  onPrintDoc: (target: PrintDocumentTarget) => void;
}): ReactElement {
  const [subTab, setSubTab] = useState<OrdersHubSubTab>(() =>
    data.permissions.isDriverOnly ? "DISPATCH" : initialSubTab
  );

  const activeTab: OrdersHubSubTab = data.permissions.isDriverOnly ? "DISPATCH" : subTab;

  return (
    <div className="flex min-h-0 flex-1 flex-col space-y-3.5">
      {!data.permissions.isDriverOnly && data.permissions.canDispatchFleet && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-border-subtle bg-card p-1 shadow-sm no-scrollbar">
            <button
              type="button"
              onClick={() => setSubTab("QUEUE")}
              className={`inline-flex min-h-11 md:min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === "QUEUE" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-card-subtle hover:text-foreground"
              }`}
            >
              <SalesIcon name="layers" className="h-3.5 w-3.5" />
              Order Queue &amp; Locks
              <span className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${activeTab === "QUEUE" ? "bg-primary-foreground/20" : "bg-card-subtle"}`}>
                {data.kpis.readyToDispatchOrdersCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab("DISPATCH")}
              className={`inline-flex min-h-11 md:min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === "DISPATCH" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-card-subtle hover:text-foreground"
              }`}
            >
              <SalesIcon name="truck" className="h-3.5 w-3.5" />
              Dispatch &amp; Load Sheets
              <span className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${activeTab === "DISPATCH" ? "bg-primary-foreground/20" : "bg-card-subtle"}`}>
                {data.loadSheets.length}
              </span>
            </button>
          </div>
        </div>
      )}

      {activeTab === "DISPATCH" ? (
        <DispatchFleetPanel
          data={data}
          busy={busy}
          onCreateLoadSheet={onCreateLoadSheet}
          onDispatchAction={onDispatchAction}
          onOrderAction={onOrderAction}
          onPrintDoc={onPrintDoc}
        />
      ) : (
        <OrderQueuePanel
          orders={data.orders}
          permissions={data.permissions}
          busy={busy}
          onOrderAction={onOrderAction}
          onPrintDoc={onPrintDoc}
        />
      )}
    </div>
  );
}
