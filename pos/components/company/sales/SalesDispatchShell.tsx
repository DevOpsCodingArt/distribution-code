"use client";

import { useState, type ReactElement } from "react";
import type {
  SalesWorkspacePayload,
  ShopCardDto,
  ShopWorkspacePayload,
} from "@/lib/company/sales/sales-types";
import type { CompletedSaleReceipt } from "./CheckoutTenderModal";
import { DispatchFleetPanel } from "./DispatchFleetPanel";
import { OrderQueuePanel } from "./OrderQueuePanel";
import { PosRegisterView } from "./PosRegisterView";
import { formatRs, loadShop360Payload, runSalesAction, salesApi } from "./sales-format";
import { SalesIcon, type SalesIconName } from "./SalesIcons";
import { PosShiftDrawer, StockTransferDrawer } from "./ShiftAndTransferDrawers";
import { ShopSearchStage } from "./ShopSearchStage";

type HubMode = "DESK" | "QUEUE" | "DISPATCH";

function resolveInitialHubMode(
  requestedView: string | undefined,
  perms: SalesWorkspacePayload["permissions"]
): HubMode {
  if (perms.isDriverOnly) return "DISPATCH";
  if (requestedView === "dispatch" && perms.canDispatchFleet) return "DISPATCH";
  if (requestedView === "queue") return "QUEUE";
  return "DESK";
}

function HubTopBar({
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
    { id: "QUEUE", label: "Orders", icon: "layers", count: data.kpis.readyToDispatchOrdersCount, visible: !data.permissions.isDriverOnly },
    { id: "DISPATCH", label: "Dispatch", icon: "truck", count: data.loadSheets.length, visible: data.permissions.canDispatchFleet },
  ];

  return (
    <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex flex-wrap items-center gap-3.5">
        <div className="flex items-center gap-2">
          <h1 className="typo-h1 text-foreground">Sales &amp; POS</h1>
          <kbd className="rounded-md border border-kbd-border bg-kbd-bg px-1.5 py-0.5 font-mono text-[11px] font-semibold text-kbd-foreground">F2</kbd>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-border-subtle bg-card p-1 shadow-sm">
          {tabs.filter((t) => t.visible).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectMode(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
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
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-sm transition ${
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground shadow-sm transition hover:bg-card-subtle"
          >
            <SalesIcon name="transfer" className="h-3.5 w-3.5" />
            Transfer Stock
          </button>
        )}
      </div>
    </div>
  );
}

export function SalesDispatchShell({
  initialData,
  initialView,
}: {
  initialData: SalesWorkspacePayload;
  initialView?: string;
}): ReactElement {
  const [data, setData] = useState<SalesWorkspacePayload>(() => initialData);
  const [hubMode, setHubMode] = useState<HubMode>(() => resolveInitialHubMode(initialView, initialData.permissions));
  const [openedShop, setOpenedShop] = useState<ShopWorkspacePayload | null>(null);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);

  async function refreshAll(reloadShop?: { customerId: string | null; isWalkIn: boolean; warehouseId: string | null }): Promise<void> {
    const fresh = await salesApi<SalesWorkspacePayload>("/api/company/sales");
    setData(fresh);
    if (reloadShop) setOpenedShop(await loadShop360Payload(reloadShop));
  }

  function currentShopRef() {
    return openedShop
      ? { customerId: openedShop.shop?.id ?? null, isWalkIn: openedShop.isWalkIn, warehouseId: openedShop.selectedWarehouseId }
      : undefined;
  }

  function handleOpenShop(shop: ShopCardDto): void {
    void runSalesAction(setBusy, setBanner, async () => {
      setOpenedShop(await loadShop360Payload({ customerId: shop.id, isWalkIn: false }));
      return `Opened ${shop.shopOrBuyerName} register.`;
    });
  }

  function handleOpenWalkIn(): void {
    void runSalesAction(setBusy, setBanner, async () => {
      setOpenedShop(await loadShop360Payload({ customerId: null, isWalkIn: true }));
      return "Opened Walk-In Cash Desk (Strict MRP).";
    });
  }

  function handleChangeWarehouse(warehouseId: string): void {
    if (!openedShop) return;
    void runSalesAction(setBusy, setBanner, async () => {
      setOpenedShop(await loadShop360Payload({ customerId: openedShop.shop?.id ?? null, isWalkIn: openedShop.isWalkIn, warehouseId }));
      return "Switched stock source warehouse.";
    });
  }

  async function handleCheckout(payload: Record<string, unknown>): Promise<{ ok: boolean; receipt?: CompletedSaleReceipt; error?: string }> {
    setBusy(true);
    setBanner(null);
    let out: { ok: boolean; receipt?: CompletedSaleReceipt; error?: string } = { ok: false };
    try {
      const res = await salesApi<{ orderNumber: string; invoiceNumber: string | null; netPayableAmount: string }>("/api/company/sales", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const shopName = openedShop?.isWalkIn ? "Walk-In Customer" : (openedShop?.shop?.shopOrBuyerName ?? "Shop");
      await refreshAll(currentShopRef());
      setBanner({
        text: res.invoiceNumber
          ? `Invoice ${res.invoiceNumber} completed (${formatRs(res.netPayableAmount)}).`
          : `Order ${res.orderNumber} booked with stock soft-lock (${formatRs(res.netPayableAmount)}).`,
        isError: false,
      });
      out = {
        ok: true,
        receipt: {
          orderNumber: res.orderNumber,
          invoiceNumber: res.invoiceNumber,
          netPayableAmount: res.netPayableAmount,
          cashPaidAmount: String(payload.cashPaidAmount ?? "0.00"),
          cardOrQrPaidAmount: String(payload.cardOrQrPaidAmount ?? "0.00"),
          changeDueRs: 0,
          shopName,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Checkout failed.";
      setBanner({ text: msg, isError: true });
      out = { ok: false, error: msg };
    }
    setBusy(false);
    return out;
  }

  function handleOrderAction(orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK"): void {
    void runSalesAction(setBusy, setBanner, async () => {
      const res = await salesApi<{ status: string; invoiceNumber?: string }>("/api/company/sales", {
        method: "PATCH",
        body: JSON.stringify({ orderId, action }),
      });
      await refreshAll(currentShopRef());
      return res.invoiceNumber ? `Converted to Desk Invoice ${res.invoiceNumber}.` : `Order updated (${res.status.replaceAll("_", " ")}).`;
    });
  }

  async function handleCreateLoadSheet(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    return runSalesAction(setBusy, setBanner, async () => {
      await salesApi("/api/company/sales/dispatch", { method: "POST", body: JSON.stringify(payload) });
      await refreshAll();
      return "Dispatch Load Sheet created and stock moved to In-Transit.";
    });
  }

  async function handleDispatchAction(payload: Record<string, unknown>): Promise<{ ok: boolean }> {
    return runSalesAction(setBusy, setBanner, async () => {
      const res = await salesApi<{ status: string }>("/api/company/sales/dispatch", { method: "PATCH", body: JSON.stringify(payload) });
      await refreshAll();
      return `Dispatch updated (${res.status.replaceAll("_", " ")}).`;
    });
  }

  const inActiveRegister = hubMode === "DESK" && openedShop !== null;

  return (
    <section className="space-y-3.5">
      {!inActiveRegister && (
        <HubTopBar
          data={data}
          hubMode={hubMode}
          onSelectMode={setHubMode}
          onOpenShift={() => setShiftOpen(true)}
          onOpenTransfer={() => setTransferOpen(true)}
        />
      )}

      {banner && (
        <div role={banner.isError ? "alert" : "status"} className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2 text-xs font-semibold ${banner.isError ? "border-destructive-border bg-destructive-subtle text-destructive" : "border-success-border bg-success-subtle text-success"}`}>
          <span>{banner.text}</span>
          <button type="button" aria-label="Dismiss message" onClick={() => setBanner(null)} className="rounded-md p-0.5 opacity-75 hover:opacity-100">
            <SalesIcon name="x" className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {hubMode === "DESK" && (
        openedShop ? (
          <PosRegisterView
            workspaceData={data}
            shopData={openedShop}
            busy={busy}
            onSwitchShop={() => setOpenedShop(null)}
            onChangeWarehouse={handleChangeWarehouse}
            onOpenShift={() => setShiftOpen(true)}
            onOpenTransfer={() => setTransferOpen(true)}
            onCheckout={handleCheckout}
            onOrderAction={handleOrderAction}
            onQuickCollection={(payload) =>
              runSalesAction(setBusy, setBanner, async () => {
                const out = await salesApi<{ result: { receiptNumber: string } }>("/api/company/khata", { method: "POST", body: JSON.stringify(payload) });
                await refreshAll(currentShopRef());
                return `Receipt ${out.result.receiptNumber} recorded.`;
              })
            }
            onCreateLoadSheet={handleCreateLoadSheet}
            onDispatchAction={handleDispatchAction}
          />
        ) : (
          <ShopSearchStage data={data} onOpenShop={handleOpenShop} onOpenWalkIn={handleOpenWalkIn} onNavigateTab={setHubMode} />
        )
      )}

      {hubMode === "QUEUE" && (
        <OrderQueuePanel orders={data.orders} permissions={data.permissions} busy={busy} onOrderAction={handleOrderAction} />
      )}

      {hubMode === "DISPATCH" && (
        <DispatchFleetPanel data={data} busy={busy} onCreateLoadSheet={handleCreateLoadSheet} onDispatchAction={handleDispatchAction} onOrderAction={handleOrderAction} />
      )}

      <PosShiftDrawer
        open={shiftOpen}
        activeShift={data.activeShift}
        warehouses={data.warehouses}
        busy={busy}
        onClose={() => setShiftOpen(false)}
        onOpenShift={(payload) =>
          runSalesAction(setBusy, setBanner, async () => {
            const out = await salesApi<{ shiftNumber: string }>("/api/company/sales/shifts", { method: "POST", body: JSON.stringify(payload) });
            await refreshAll();
            return `Shift ${out.shiftNumber} opened.`;
          })
        }
        onCloseShift={(payload) =>
          runSalesAction(setBusy, setBanner, async () => {
            const out = await salesApi<{ varianceRs: string }>("/api/company/sales/shifts", { method: "PATCH", body: JSON.stringify(payload) });
            await refreshAll();
            return `Shift closed (Variance: ${formatRs(out.varianceRs)}).`;
          })
        }
      />

      <StockTransferDrawer
        open={transferOpen}
        warehouses={data.warehouses}
        busy={busy}
        onClose={() => setTransferOpen(false)}
        onSubmit={(payload) =>
          runSalesAction(setBusy, setBanner, async () => {
            await salesApi("/api/company/sales/dispatch", { method: "POST", body: JSON.stringify(payload) });
            await refreshAll(currentShopRef());
            return "FEFO stock transferred between warehouses.";
          })
        }
      />
    </section>
  );
}
