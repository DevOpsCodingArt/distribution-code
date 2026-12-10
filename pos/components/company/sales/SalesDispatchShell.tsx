"use client";

import { useRef, useState, type ReactElement } from "react";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import type {
  SalesWorkspacePayload,
  ShopCardDto,
  ShopInvoiceRowDto,
  ShopWorkspacePayload,
} from "@/lib/company/sales/sales-types";
import { toast } from "@/lib/ui/toast";
import type { CompletedSaleReceipt } from "./CheckoutTenderModal";
import { ManagerOverridePinModal } from "./ManagerOverridePinModal";
import { OrdersAndDispatchHub, type OrdersHubSubTab } from "./OrdersAndDispatchHub";
import { PosRegisterView } from "./PosRegisterView";
import { PosReturnModal } from "./PosReturnModal";
import { formatRs, loadShop360Payload, runSalesAction, salesApi } from "./sales-format";
import { HubTopBar, type HubMode } from "./SalesHubTopBar";
import { type PrintDocumentTarget, SalesPrintPreviewModal } from "./SalesPrintPreviewModal";
import { PosShiftDrawer, StockTransferDrawer } from "./ShiftAndTransferDrawers";
import { ShopSearchStage } from "./ShopSearchStage";

function resolveInitialHubState(
  requestedView: string | undefined,
  perms: SalesWorkspacePayload["permissions"]
): { mode: HubMode; subTab: OrdersHubSubTab } {
  if (perms.isDriverOnly) return { mode: "ORDERS", subTab: "DISPATCH" };
  if (requestedView === "dispatch" && perms.canDispatchFleet) return { mode: "ORDERS", subTab: "DISPATCH" };
  if (requestedView === "queue" || requestedView === "orders") return { mode: "ORDERS", subTab: "QUEUE" };
  return { mode: "DESK", subTab: "QUEUE" };
}

export function SalesDispatchShell({
  initialData,
  initialView,
}: {
  initialData: SalesWorkspacePayload;
  initialView?: string;
}): ReactElement {
  const initState = resolveInitialHubState(initialView, initialData.permissions);
  const initialApiUrl =
    initialView === "orders" || initialView === "queue" || initialView === "dispatch"
      ? "/api/company/sales?tab=ORDERS"
      : ROUTE_API_PREFETCH_MAP["/company/sales"];
  const { data, setData } = useWorkspaceQuery({
    apiUrl: initialApiUrl,
    initialData,
  });
  const [hubMode, setHubMode] = useState<HubMode>(() => initState.mode);
  const [ordersSubTab, setOrdersSubTab] = useState<OrdersHubSubTab>(() => initState.subTab);
  const ordersLoadedRef = useRef<boolean>(initState.mode === "ORDERS");
  const deskLoadedRef = useRef<boolean>(initState.mode === "DESK");
  const [openedShop, setOpenedShop] = useState<ShopWorkspacePayload | null>(null);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [printTarget, setPrintTarget] = useState<PrintDocumentTarget | null>(null);
  const [pinOrderId, setPinOrderId] = useState<string | null>(null);
  const [returnInvoice, setReturnInvoice] = useState<ShopInvoiceRowDto | null>(null);
  const [busy, setBusy] = useState(false);

  async function ensureHubSliceLoaded(mode: HubMode): Promise<void> {
    if (mode === "ORDERS" && !ordersLoadedRef.current) {
      ordersLoadedRef.current = true;
      const slice = await salesApi<SalesWorkspacePayload>("/api/company/sales?tab=ORDERS").catch(() => null);
      if (slice) {
        setData((prev) => ({ ...prev, kpis: slice.kpis, drivers: slice.drivers, orders: slice.orders, loadSheets: slice.loadSheets }));
      }
    } else if (mode === "DESK" && !deskLoadedRef.current) {
      deskLoadedRef.current = true;
      const slice = await salesApi<SalesWorkspacePayload>("/api/company/sales?tab=DESK").catch(() => null);
      if (slice) {
        setData((prev) => ({ ...prev, kpis: slice.kpis, shops: slice.shops }));
      }
    }
  }

  function handleSelectMode(nextMode: HubMode): void {
    setHubMode(nextMode);
    void ensureHubSliceLoaded(nextMode);
  }

  async function refreshAll(reloadShop?: { customerId: string | null; isWalkIn: boolean; warehouseId: string | null }): Promise<void> {
    const fresh = await salesApi<SalesWorkspacePayload>(`/api/company/sales?tab=${ordersLoadedRef.current && deskLoadedRef.current ? "ALL" : hubMode}`);
    setData((prev) => ({
      ...fresh,
      shops: fresh.shops.length > 0 || hubMode === "DESK" ? fresh.shops : prev.shops,
      orders: fresh.orders.length > 0 || hubMode === "ORDERS" ? fresh.orders : prev.orders,
      loadSheets: fresh.loadSheets.length > 0 || hubMode === "ORDERS" ? fresh.loadSheets : prev.loadSheets,
      drivers: fresh.drivers.length > 0 || hubMode === "ORDERS" ? fresh.drivers : prev.drivers,
    }));
    if (reloadShop) setOpenedShop(await loadShop360Payload(reloadShop));
  }

  function currentShopRef() {
    return openedShop
      ? { customerId: openedShop.shop?.id ?? null, isWalkIn: openedShop.isWalkIn, warehouseId: openedShop.selectedWarehouseId }
      : undefined;
  }

  function handleOpenShop(shop: ShopCardDto): void {
    void runSalesAction(setBusy, async () => {
      setOpenedShop(await loadShop360Payload({ customerId: shop.id, isWalkIn: false }));
      return `Opened ${shop.shopOrBuyerName} register.`;
    });
  }

  function handleOpenWalkIn(): void {
    void runSalesAction(setBusy, async () => {
      setOpenedShop(await loadShop360Payload({ customerId: null, isWalkIn: true }));
      return "Opened Walk-In Cash Desk (Strict MRP).";
    });
  }

  function handleChangeWarehouse(warehouseId: string): void {
    if (!openedShop) return;
    void runSalesAction(setBusy, async () => {
      setOpenedShop(await loadShop360Payload({ customerId: openedShop.shop?.id ?? null, isWalkIn: openedShop.isWalkIn, warehouseId }));
      return "Switched stock source warehouse.";
    });
  }

  async function handleCheckout(payload: Record<string, unknown>): Promise<{ ok: boolean; receipt?: CompletedSaleReceipt; error?: string }> {
    setBusy(true);
    let out: { ok: boolean; receipt?: CompletedSaleReceipt; error?: string } = { ok: false };
    try {
      const res = await salesApi<{ orderId: string; orderNumber: string; invoiceId: string | null; invoiceNumber: string | null; netPayableAmount: string }>("/api/company/sales", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const shopName = openedShop?.isWalkIn ? "Walk-In Customer" : (openedShop?.shop?.shopOrBuyerName ?? "Shop");
      await refreshAll(currentShopRef());
      toast.success(
        res.invoiceNumber ? `Invoice ${res.invoiceNumber} completed` : `Order ${res.orderNumber} booked`,
        {
          description: `${shopName} · ${formatRs(res.netPayableAmount)}`,
          durationMs: 10000,
          action: {
            label: res.invoiceNumber ? "Print Invoice" : "Print Order Copy",
            onClick: () => setPrintTarget({ orderId: res.orderId, invoiceId: res.invoiceId ?? undefined, defaultFormat: "A4" }),
          },
        }
      );
      out = {
        ok: true,
        receipt: {
          orderId: res.orderId,
          orderNumber: res.orderNumber,
          invoiceId: res.invoiceId,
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
      toast.error(msg);
      out = { ok: false, error: msg };
    }
    setBusy(false);
    return out;
  }

  function submitOrderAction(
    orderId: string,
    action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK",
    extra?: { managerOverridePin?: string; reason?: string }
  ): void {
    void runSalesAction(setBusy, async () => {
      const res = await salesApi<{ status: string; invoiceNumber?: string }>("/api/company/sales", {
        method: "PATCH",
        body: JSON.stringify({ orderId, action, ...extra }),
      });
      setPinOrderId(null);
      await refreshAll(currentShopRef());
      return res.invoiceNumber
        ? {
          title: `Converted to Desk Invoice ${res.invoiceNumber}`,
          action: { label: "Print Invoice", onClick: () => setPrintTarget({ orderId, defaultFormat: "A4" }) },
        }
        : `Order updated (${res.status.replaceAll("_", " ")}).`;
    });
  }

  function handleOrderAction(orderId: string, action: "CANCEL_RELEASE" | "CONVERT_TO_DESK_INVOICE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK"): void {
    if (action === "APPROVE_CREDIT_HOLD" && !data.permissions.canApproveCreditHold) {
      setPinOrderId(orderId);
      return;
    }
    submitOrderAction(orderId, action);
  }

  async function handleCounterReturn(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    const res = await runSalesAction(setBusy, async () => {
      const out = await salesApi<{ creditNoteNumber: string; refundAmountRs: string }>("/api/company/sales", { method: "PATCH", body: JSON.stringify(payload) });
      await refreshAll(currentShopRef());
      return `Return ${out.creditNoteNumber} issued (${formatRs(out.refundAmountRs)}).`;
    });
    if (res.ok) setReturnInvoice(null);
    return res;
  }

  async function handleCreateLoadSheet(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    return runSalesAction(setBusy, async () => {
      const res = await salesApi<{ loadSheetId: string; loadSheetNumber: string }>("/api/company/sales/dispatch", { method: "POST", body: JSON.stringify(payload) });
      await refreshAll();
      return {
        title: `Load Sheet ${res.loadSheetNumber} created`,
        description: "Reserved stock moved to In-Transit.",
        action: { label: "Print Load Sheet", onClick: () => setPrintTarget({ loadSheetId: res.loadSheetId, defaultFormat: "A4" }) },
      };
    });
  }

  async function handleDispatchAction(payload: Record<string, unknown>): Promise<{ ok: boolean }> {
    return runSalesAction(setBusy, async () => {
      const res = await salesApi<{ status: string }>("/api/company/sales/dispatch", { method: "PATCH", body: JSON.stringify(payload) });
      await refreshAll();
      return `Dispatch updated (${res.status.replaceAll("_", " ")}).`;
    });
  }

  const inActiveRegister = hubMode === "DESK" && openedShop !== null;
  const printKey = printTarget
    ? `${printTarget.orderId ?? ""}-${printTarget.invoiceId ?? ""}-${printTarget.loadSheetId ?? ""}-${printTarget.defaultFormat ?? "A4"}`
    : "closed";

  return (
    <section className="space-y-3.5">
      {!inActiveRegister && (
        <HubTopBar
          data={data}
          hubMode={hubMode}
          onSelectMode={handleSelectMode}
          onOpenShift={() => setShiftOpen(true)}
          onOpenTransfer={() => setTransferOpen(true)}
        />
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
              runSalesAction(setBusy, async () => {
                const out = await salesApi<{ result: { receiptNumber: string } }>("/api/company/khata", { method: "POST", body: JSON.stringify(payload) });
                await refreshAll(currentShopRef());
                return `Receipt ${out.result.receiptNumber} recorded.`;
              })
            }
            onCreateLoadSheet={handleCreateLoadSheet}
            onDispatchAction={handleDispatchAction}
            onReturnInvoice={setReturnInvoice}
            onPrintDoc={setPrintTarget}
          />
        ) : (
          <ShopSearchStage
            data={data}
            onOpenShop={handleOpenShop}
            onOpenWalkIn={handleOpenWalkIn}
            onOpenOrders={(sub) => {
              setOrdersSubTab(sub);
              handleSelectMode("ORDERS");
            }}
          />
        )
      )}

      {hubMode === "ORDERS" && (
        <OrdersAndDispatchHub
          key={ordersSubTab}
          data={data}
          initialSubTab={ordersSubTab}
          busy={busy}
          onOrderAction={handleOrderAction}
          onCreateLoadSheet={handleCreateLoadSheet}
          onDispatchAction={handleDispatchAction}
          onPrintDoc={setPrintTarget}
        />
      )}

      <SalesPrintPreviewModal key={`print-${printKey}`} target={printTarget} onClose={() => setPrintTarget(null)} />

      <ManagerOverridePinModal
        key={pinOrderId ? `pin-${pinOrderId}` : "pin-closed"}
        open={Boolean(pinOrderId)}
        title="Manager Override PIN Required"
        subtitle="Approving a credit-held order without Admin RBAC requires a verified Manager PIN."
        busy={busy}
        onClose={() => setPinOrderId(null)}
        onConfirm={(pin, reason) => {
          if (pinOrderId) submitOrderAction(pinOrderId, "APPROVE_CREDIT_HOLD", { managerOverridePin: pin, reason: reason || undefined });
        }}
      />

      <PosReturnModal
        invoice={returnInvoice}
        busy={busy}
        onClose={() => setReturnInvoice(null)}
        onSubmit={handleCounterReturn}
      />

      <PosShiftDrawer
        open={shiftOpen}
        activeShift={data.activeShift}
        warehouses={data.warehouses}
        busy={busy}
        onClose={() => setShiftOpen(false)}
        onOpenShift={(payload) =>
          runSalesAction(setBusy, async () => {
            const out = await salesApi<{ shiftNumber: string }>("/api/company/sales/shifts", { method: "POST", body: JSON.stringify(payload) });
            await refreshAll();
            return `Shift ${out.shiftNumber} opened.`;
          })
        }
        onCloseShift={(payload) =>
          runSalesAction(setBusy, async () => {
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
          runSalesAction(setBusy, async () => {
            await salesApi("/api/company/sales/dispatch", { method: "POST", body: JSON.stringify(payload) });
            await refreshAll(currentShopRef());
            return "FEFO stock transferred between warehouses.";
          })
        }
      />
    </section>
  );
}
