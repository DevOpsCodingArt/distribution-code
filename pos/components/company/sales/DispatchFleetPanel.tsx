"use client";

import { useState, type ReactElement } from "react";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
import type { LoadSheetRowDto, SalesWorkspacePayload } from "@/lib/company/sales/sales-types";
import { CreateLoadSheetDrawer } from "./CreateLoadSheetDrawer";
import { EPOD_STATUS_META, formatLockCountdown, formatQty, formatRs } from "./sales-format";
import { SalesIcon } from "./SalesIcons";
import type { PrintDocumentTarget } from "./SalesPrintPreviewModal";

function LoadSheetInspector({
  sheet,
  canManageAllFleet,
  busy,
  onGateDispatch,
  onConfirmEpod,
  onPrintDoc,
}: {
  sheet: LoadSheetRowDto | null;
  canManageAllFleet: boolean;
  busy: boolean;
  onGateDispatch: (loadSheetId: string) => void;
  onConfirmEpod: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
  onPrintDoc: (target: PrintDocumentTarget) => void;
}): ReactElement {
  const [epodInvId, setEpodInvId] = useState<string | null>(null);
  const [epodMode, setEpodMode] = useState<"DELIVERED_OTP_VERIFIED" | "DELIVERED_SIGNATURE_VERIFIED" | "PARTIAL_DELIVERY_EXCEPTION" | "REJECTED_AT_DOORSTEP">("DELIVERED_OTP_VERIFIED");
  const [otp, setOtp] = useState("");
  const [codRs, setCodRs] = useState("");
  const [partialQtyByProd, setPartialQtyByProd] = useState<Record<string, string>>({});
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  const [mediaBusy, setMediaBusy] = useState(false);

  if (!sheet) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
        <SalesIcon name="truck" className="h-8 w-8 text-muted-foreground/50" />
        <p className="mt-2 text-sm font-semibold text-foreground">No Load Sheet Selected</p>
        <p className="mt-1 text-xs text-muted-foreground">Select a load sheet on the left or create a new route manifest.</p>
      </div>
    );
  }

  async function submitEpod(e: React.FormEvent<HTMLFormElement>, stop: NonNullable<LoadSheetRowDto["stops"]>[number]): Promise<void> {
    e.preventDefault();
    const res = await onConfirmEpod({
      action: "CONFIRM_EPOD",
      invoiceId: stop.invoiceId,
      epodMode,
      deliveryOtpCode: otp || null,
      epodPhotoKey: photoKey,
      codCollectedRs: codRs || "0",
      ...(epodMode === "PARTIAL_DELIVERY_EXCEPTION"
        ? {
            deliveredLines: (stop.items ?? []).map((it) => ({
              productId: it.productId,
              deliveredBaseQty: partialQtyByProd[it.productId] ?? it.orderedBaseQty,
            })),
          }
        : {}),
    });
    if (res.ok) {
      setEpodInvId(null);
      setOtp("");
      setCodRs("");
      setPartialQtyByProd({});
      setPhotoKey(null);
    }
  }

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-3.5 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-base font-bold text-foreground">{sheet.loadSheetNumber}</h2>
            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${sheet.isDispatchedFromGate ? "border-primary/30 bg-primary-subtle text-primary" : "border-warning-border bg-warning-subtle text-warning"}`}>
              {sheet.isDispatchedFromGate ? "In Transit" : "Loading at Gate"}
            </span>
            {sheet.beatName && <span className="rounded-full bg-card-subtle px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{sheet.beatName}</span>}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Driver: <strong className="text-foreground">{sheet.driverName}</strong>
            {sheet.vehiclePlateNumber ? ` · Vehicle ${sheet.vehiclePlateNumber}` : ""} · COD Due: <strong className="font-mono text-foreground">{formatRs(sheet.totalCodDueRs)}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onPrintDoc({ loadSheetId: sheet.id, defaultFormat: "A4" })}
            className="inline-flex min-h-11 md:min-h-0 items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-card-subtle"
          >
            <SalesIcon name="printer" className="h-3.5 w-3.5" />
            Print Load Sheet
          </button>
          {!sheet.isDispatchedFromGate && canManageAllFleet && (
            <button type="button" disabled={busy} onClick={() => onGateDispatch(sheet.id)} className="min-h-11 md:min-h-0 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
              Finalize Gate Departure
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        {sheet.stops.map((st, idx) => {
          const ep = EPOD_STATUS_META[st.epodStatus];
          return (
            <div key={st.invoiceId} className="rounded-xl border border-border-subtle bg-card-subtle/40 p-3.5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-subtle font-mono text-[11px] font-bold text-primary">{idx + 1}</span>
                  <div>
                    <p className="text-xs font-bold text-foreground">{st.customerName}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{st.invoiceNumber} · {formatRs(st.netPayableAmount)} · {st.customerPhone}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ep.tone}`}>{ep.label}</span>
                  <button
                    type="button"
                    onClick={() => onPrintDoc({ invoiceId: st.invoiceId, defaultFormat: "A4" })}
                    className="inline-flex min-h-11 md:min-h-0 items-center gap-1 rounded-lg border border-border bg-background px-3 md:px-2 py-1 text-[11px] font-semibold text-foreground hover:bg-card-subtle"
                  >
                    <SalesIcon name="printer" className="h-3 w-3" />
                    Slip
                  </button>
                  {st.epodStatus === "IN_TRANSIT" && (
                    <button
                      type="button"
                      onClick={() => {
                        setEpodInvId(st.invoiceId);
                        setCodRs(st.balanceDueOnKhata);
                        setPartialQtyByProd(Object.fromEntries((st.items ?? []).map((it) => [it.productId, it.orderedBaseQty])));
                      }}
                      className="min-h-11 md:min-h-0 rounded-xl bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary-hover"
                    >
                      Confirm e-POD
                    </button>
                  )}
                </div>
              </div>

              {epodInvId === st.invoiceId && (
                <form onSubmit={(e) => void submitEpod(e, st)} className="mt-3 space-y-3 border-t border-border-subtle pt-3 text-xs">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select aria-label="e-POD outcome" value={epodMode} onChange={(e) => setEpodMode(e.target.value as typeof epodMode)} className="min-h-11 md:min-h-0 rounded-xl border border-input bg-input-background px-2.5 py-2 text-xs text-foreground">
                      <option value="DELIVERED_OTP_VERIFIED">Delivered (OTP)</option>
                      <option value="DELIVERED_SIGNATURE_VERIFIED">Delivered (Photo / Sign)</option>
                      <option value="PARTIAL_DELIVERY_EXCEPTION">Partial Delivery (Return Balance)</option>
                      <option value="REJECTED_AT_DOORSTEP">Rejected at Doorstep</option>
                    </select>
                    <input
                      aria-label="Delivery OTP"
                      inputMode="numeric"
                      required={epodMode === "DELIVERED_OTP_VERIFIED"}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder={epodMode === "DELIVERED_OTP_VERIFIED" ? "6-digit Delivery OTP *" : "OTP (optional)"}
                      className="min-h-11 md:min-h-0 rounded-xl border border-input bg-input-background px-2.5 py-2 font-mono text-xs text-foreground"
                    />
                    <input aria-label="COD Cash Collected" type="number" inputMode="decimal" min="0" step="0.01" value={codRs} onChange={(e) => setCodRs(e.target.value)} placeholder="COD Cash Rs." className="min-h-11 md:min-h-0 rounded-xl border border-input bg-input-background px-2.5 py-2 font-mono text-xs text-foreground" />
                  </div>
                  {epodMode === "PARTIAL_DELIVERY_EXCEPTION" && (st.items?.length ?? 0) > 0 && (
                    <div className="space-y-2 rounded-xl border border-border-subtle bg-background p-2.5">
                      <p className="text-[11px] font-semibold text-muted-foreground">Delivered Qty per SKU (Undelivered returns to Saleable stock):</p>
                      {(st.items ?? []).map((it) => (
                        <div key={it.productId} className="flex items-center justify-between gap-2">
                          <span className="truncate text-foreground">{it.productName} <span className="font-mono text-muted-foreground">(Ord: {formatQty(it.orderedBaseQty)} {it.baseUom})</span></span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max={it.orderedBaseQty}
                            step="0.0001"
                            value={partialQtyByProd[it.productId] ?? it.orderedBaseQty}
                            onChange={(e) => setPartialQtyByProd((prev) => ({ ...prev, [it.productId]: e.target.value }))}
                            className="w-24 rounded-lg border border-input bg-input-background px-2 py-1 font-mono text-xs text-foreground"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                  <ImageUploadField id={`epod-${st.invoiceId}`} label="e-POD Signature / Doorstep Photo" category="EPOD_SIGNATURE" value={photoKey} onChange={setPhotoKey} onBusyChange={setMediaBusy} disabled={busy} captureEnvironment />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setEpodInvId(null)} className="min-h-11 md:min-h-0 rounded-xl border border-border px-3.5 py-1.5 text-xs font-semibold">Cancel</button>
                    <button type="submit" disabled={busy || mediaBusy} className="min-h-11 md:min-h-0 rounded-xl bg-success px-4 py-1.5 text-xs font-semibold text-success-foreground disabled:opacity-50">Save e-POD</button>
                  </div>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DispatchFleetPanel({
  data,
  busy,
  onCreateLoadSheet,
  onDispatchAction,
  onOrderAction,
  onPrintDoc,
}: {
  data: SalesWorkspacePayload;
  busy: boolean;
  onCreateLoadSheet: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onDispatchAction: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
}): ReactElement {
  const [sheetDrawerOpen, setSheetDrawerOpen] = useState(false);
  const [leftTab, setLeftTab] = useState<"SHEETS" | "LOCKS">("SHEETS");
  const [selectedSheetId, setSelectedSheetId] = useState<string | null>(null);

  const eligibleOrders = data.orders.filter(
    (o) => !o.creditGateStatus.startsWith("HELD_") && (o.fulfillmentStatus === "SOFT_LOCKED_PENDING" || o.fulfillmentStatus === "APPROVED_FOR_PICKING")
  );
  const lockedOrders = data.orders.filter((o) => o.fulfillmentStatus === "SOFT_LOCKED_PENDING" || o.creditGateStatus.startsWith("HELD_"));
  const activeSheet = data.loadSheets.find((s) => s.id === selectedSheetId) ?? data.loadSheets[0] ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-primary"><SalesIcon name="receipt" className="h-5 w-5" /></div>
          <div><p className="text-[11px] text-muted-foreground">Ready to Dispatch</p><p className="font-mono text-base font-bold text-foreground">{data.kpis.readyToDispatchOrdersCount} Orders</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning"><SalesIcon name="lock" className="h-5 w-5" /></div>
          <div><p className="text-[11px] text-muted-foreground">Soft-Locked Stock</p><p className="font-mono text-base font-bold text-foreground">{formatQty(data.kpis.activeSoftLockUnits)} Units</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground"><SalesIcon name="truck" className="h-5 w-5" /></div>
          <div><p className="text-[11px] text-muted-foreground">In-Transit Vans</p><p className="font-mono text-base font-bold text-primary">{data.kpis.inTransitLoadSheetsCount} Active</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-subtle text-success"><SalesIcon name="cash" className="h-5 w-5" /></div>
          <div><p className="text-[11px] text-muted-foreground">Pending e-POD COD</p><p className="font-mono text-base font-bold text-foreground">{formatRs(data.kpis.pendingEpodCodRs)}</p></div>
        </div>
      </div>

      <div className="flex min-h-[430px] flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:flex-row">
        <div className="flex w-full shrink-0 flex-col border-b border-border lg:w-[360px] lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-2 border-b border-border-subtle bg-card-subtle/30 px-3 py-2.5">
            <div className="flex items-center gap-1 text-xs font-semibold">
              <button type="button" onClick={() => setLeftTab("SHEETS")} className={`min-h-11 md:min-h-0 rounded-lg px-3 md:px-2.5 py-1 ${leftTab === "SHEETS" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                Sheets ({data.loadSheets.length})
              </button>
              {!data.permissions.isDriverOnly && (
                <button type="button" onClick={() => setLeftTab("LOCKS")} className={`min-h-11 md:min-h-0 rounded-lg px-3 md:px-2.5 py-1 ${leftTab === "LOCKS" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                  Locks ({lockedOrders.length})
                </button>
              )}
            </div>
            {data.permissions.canManageAllFleet && (
              <button type="button" onClick={() => setSheetDrawerOpen(true)} className="inline-flex min-h-11 md:min-h-0 items-center gap-1 rounded-lg bg-primary px-3 md:px-2.5 py-1.5 text-[11px] font-semibold text-primary-foreground hover:bg-primary-hover">
                <SalesIcon name="plus" className="h-3 w-3" />
                Sheet
              </button>
            )}
          </div>

          <div className="flex-1 divide-y divide-border-subtle overflow-y-auto">
            {leftTab === "SHEETS" ? (
              data.loadSheets.length === 0 ? (
                <p className="p-8 text-center text-xs text-muted-foreground">No load sheets yet.</p>
              ) : (
                data.loadSheets.map((s) => {
                  const sel = activeSheet?.id === s.id;
                  return (
                    <button key={s.id} type="button" onClick={() => setSelectedSheetId(s.id)} className={`flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition ${sel ? "bg-primary text-primary-foreground" : "hover:bg-card-subtle/60"}`}>
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-bold">{s.loadSheetNumber} · {s.driverName}</p>
                        <p className={`mt-0.5 truncate text-[11px] ${sel ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                          {s.isDispatchedFromGate ? "In Transit" : "Loading at Gate"} · {s.totalInvoicesCount} stop(s)
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-bold tabular-nums">{formatRs(s.totalCodDueRs)}</span>
                    </button>
                  );
                })
              )
            ) : lockedOrders.length === 0 ? (
              <p className="p-8 text-center text-xs text-muted-foreground">No active soft-locks right now.</p>
            ) : (
              lockedOrders.slice(0, 15).map((o) => {
                const isHeld = o.creditGateStatus.startsWith("HELD_");
                return (
                  <div key={o.id} className="space-y-1.5 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono font-bold text-foreground">{o.orderNumber} · {o.customerName}</span>
                      <span className={`font-mono text-[10px] font-semibold ${isHeld ? "text-destructive" : "text-warning"}`}>{isHeld ? "Hold" : formatLockCountdown(o.earliestLockExpiresAt)}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {isHeld && (data.permissions.canApproveCreditHold || data.permissions.canManageAllFleet) && (
                        <button type="button" disabled={busy} onClick={() => onOrderAction(o.id, "APPROVE_CREDIT_HOLD")} className="min-h-11 md:min-h-0 rounded-lg bg-success px-3 md:px-2 py-1 text-[11px] md:text-[10px] font-semibold text-success-foreground">
                          {data.permissions.canApproveCreditHold ? "Approve" : "Approve (PIN)"}
                        </button>
                      )}
                      {data.permissions.canPreemptSoftLock && <button type="button" disabled={busy} onClick={() => onOrderAction(o.id, "PREEMPT_SOFT_LOCK")} className="min-h-11 md:min-h-0 rounded-lg border border-warning-border bg-warning-subtle px-3 md:px-2 py-1 text-[11px] md:text-[10px] font-semibold text-warning">Preempt</button>}
                      <button type="button" disabled={busy} onClick={() => onOrderAction(o.id, "CANCEL_RELEASE")} className="min-h-11 md:min-h-0 rounded-lg border border-border px-3 md:px-2 py-1 text-[11px] md:text-[10px] font-semibold text-destructive">Release</button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <LoadSheetInspector
          sheet={activeSheet}
          canManageAllFleet={data.permissions.canManageAllFleet}
          busy={busy}
          onGateDispatch={(loadSheetId) => void onDispatchAction({ action: "GATE_DISPATCH", loadSheetId })}
          onConfirmEpod={onDispatchAction}
          onPrintDoc={onPrintDoc}
        />
      </div>

      {sheetDrawerOpen && (
        <CreateLoadSheetDrawer
          open={sheetDrawerOpen}
          data={data}
          eligibleOrders={eligibleOrders}
          busy={busy}
          onClose={() => setSheetDrawerOpen(false)}
          onSubmit={async (payload) => {
            const res = await onCreateLoadSheet(payload);
            if (res.ok) setSheetDrawerOpen(false);
            return res;
          }}
        />
      )}
    </div>
  );
}
