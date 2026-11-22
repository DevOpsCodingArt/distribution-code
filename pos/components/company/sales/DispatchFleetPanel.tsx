"use client";

import { useState, type ReactElement } from "react";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
import type { LoadSheetRowDto, SalesWorkspacePayload } from "@/lib/company/sales/sales-types";
import { CreateLoadSheetDrawer } from "./CreateLoadSheetDrawer";
import { EPOD_STATUS_META, formatLockCountdown, formatQty, formatRs } from "./sales-format";
import { SalesIcon } from "./SalesIcons";

function LoadSheetCard({
  sheet,
  canManageAllFleet,
  busy,
  onGateDispatch,
  onConfirmEpod,
}: {
  sheet: LoadSheetRowDto;
  canManageAllFleet: boolean;
  busy: boolean;
  onGateDispatch: (loadSheetId: string) => void;
  onConfirmEpod: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
}): ReactElement {
  const [epodInvId, setEpodInvId] = useState<string | null>(null);
  const [epodMode, setEpodMode] = useState<"DELIVERED_OTP_VERIFIED" | "DELIVERED_SIGNATURE_VERIFIED" | "REJECTED_AT_DOORSTEP">("DELIVERED_OTP_VERIFIED");
  const [otp, setOtp] = useState("");
  const [codRs, setCodRs] = useState("");
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  const [mediaBusy, setMediaBusy] = useState(false);

  async function submitEpod(e: React.FormEvent<HTMLFormElement>, invoiceId: string): Promise<void> {
    e.preventDefault();
    const res = await onConfirmEpod({
      action: "CONFIRM_EPOD",
      invoiceId,
      epodMode,
      deliveryOtpCode: otp || null,
      epodPhotoKey: photoKey,
      codCollectedRs: codRs || "0",
    });
    if (res.ok) {
      setEpodInvId(null);
      setOtp("");
      setCodRs("");
      setPhotoKey(null);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border-subtle bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-background/60 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <SalesIcon name="truck" className="h-4 w-4 text-primary" />
          <span className="font-mono text-sm font-bold text-foreground">{sheet.loadSheetNumber}</span>
          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${sheet.isDispatchedFromGate ? "border-primary/30 bg-primary-subtle text-primary" : "border-warning-border bg-warning-subtle text-warning"}`}>
            {sheet.isDispatchedFromGate ? "In Transit" : "Loading at Gate"}
          </span>
          {sheet.beatName && <span className="rounded-full bg-card-subtle px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{sheet.beatName}</span>}
        </div>
        {!sheet.isDispatchedFromGate && canManageAllFleet && (
          <button type="button" disabled={busy} onClick={() => onGateDispatch(sheet.id)} className="rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
            Finalize Gate Departure
          </button>
        )}
      </div>

      <div className="space-y-3 p-4">
        <p className="text-xs text-muted-foreground">
          Driver: <strong className="text-foreground">{sheet.driverName}</strong>
          {sheet.vehiclePlateNumber ? ` · Vehicle ${sheet.vehiclePlateNumber}` : ""} · {sheet.totalInvoicesCount} Stop(s) · COD Due: <strong className="font-mono text-foreground">{formatRs(sheet.totalCodDueRs)}</strong>
        </p>

        <div className="space-y-2">
          {sheet.stops.map((st, idx) => {
            const ep = EPOD_STATUS_META[st.epodStatus];
            return (
              <div key={st.invoiceId} className="rounded-xl border border-border-subtle bg-card-subtle/50 p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-subtle font-mono text-[11px] font-bold text-primary">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-foreground">{st.customerName}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {st.invoiceNumber} · {formatRs(st.netPayableAmount)} · {st.customerPhone}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ep.tone}`}>{ep.label}</span>
                    {st.epodStatus === "IN_TRANSIT" && (
                      <button
                        type="button"
                        onClick={() => { setEpodInvId(st.invoiceId); setCodRs(st.balanceDueOnKhata); }}
                        className="rounded-xl bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary-hover"
                      >
                        Confirm e-POD
                      </button>
                    )}
                  </div>
                </div>

                {epodInvId === st.invoiceId && (
                  <form onSubmit={(e) => void submitEpod(e, st.invoiceId)} className="mt-3 space-y-3 border-t border-border-subtle pt-3 text-xs">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <select aria-label="e-POD outcome" value={epodMode} onChange={(e) => setEpodMode(e.target.value as typeof epodMode)} className="rounded-xl border border-input bg-input-background px-2.5 py-2 text-xs text-foreground">
                        <option value="DELIVERED_OTP_VERIFIED">Delivered (OTP)</option>
                        <option value="DELIVERED_SIGNATURE_VERIFIED">Delivered (Photo / Sign)</option>
                        <option value="REJECTED_AT_DOORSTEP">Rejected at Doorstep</option>
                      </select>
                      <input aria-label="Delivery OTP" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="OTP (optional)" className="rounded-xl border border-input bg-input-background px-2.5 py-2 font-mono text-xs text-foreground" />
                      <input aria-label="COD Cash Collected" type="number" min="0" step="0.01" value={codRs} onChange={(e) => setCodRs(e.target.value)} placeholder="COD Cash Rs." className="rounded-xl border border-input bg-input-background px-2.5 py-2 font-mono text-xs text-foreground" />
                    </div>
                    <ImageUploadField id={`epod-${st.invoiceId}`} label="e-POD Signature / Doorstep Photo" category="EPOD_SIGNATURE" value={photoKey} onChange={setPhotoKey} onBusyChange={setMediaBusy} disabled={busy} captureEnvironment />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setEpodInvId(null)} className="rounded-xl border border-border px-3 py-1.5 text-xs font-semibold">Cancel</button>
                      <button type="submit" disabled={busy || mediaBusy} className="rounded-xl bg-success px-4 py-1.5 text-xs font-semibold text-success-foreground disabled:opacity-50">
                        Save e-POD
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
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
}: {
  data: SalesWorkspacePayload;
  busy: boolean;
  onCreateLoadSheet: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onDispatchAction: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
  onOrderAction: (orderId: string, action: "CANCEL_RELEASE" | "APPROVE_CREDIT_HOLD" | "PREEMPT_SOFT_LOCK") => void;
}): ReactElement {
  const [sheetDrawerOpen, setSheetDrawerOpen] = useState(false);
  const eligibleOrders = data.orders.filter(
    (o) => !o.creditGateStatus.startsWith("HELD_") && (o.fulfillmentStatus === "SOFT_LOCKED_PENDING" || o.fulfillmentStatus === "APPROVED_FOR_PICKING")
  );
  const lockedOrders = data.orders.filter((o) => o.fulfillmentStatus === "SOFT_LOCKED_PENDING" || o.creditGateStatus.startsWith("HELD_"));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center gap-3.5 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-primary"><SalesIcon name="receipt" className="h-5 w-5" /></div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Ready to Dispatch</p>
            <p className="font-mono text-lg font-bold text-foreground">{data.kpis.readyToDispatchOrdersCount} Orders</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning"><SalesIcon name="lock" className="h-5 w-5" /></div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Soft-Locked Stock</p>
            <p className="font-mono text-lg font-bold text-foreground">{formatQty(data.kpis.activeSoftLockUnits)} Units</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground"><SalesIcon name="truck" className="h-5 w-5" /></div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">In-Transit Vans</p>
            <p className="font-mono text-lg font-bold text-primary">{data.kpis.inTransitLoadSheetsCount} Active</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-success-subtle text-success"><SalesIcon name="cash" className="h-5 w-5" /></div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Pending e-POD COD</p>
            <p className="font-mono text-lg font-bold text-foreground">{formatRs(data.kpis.pendingEpodCodRs)}</p>
            <p className="text-[11px] text-muted-foreground">{data.kpis.pendingEpodStopsCount} stop(s)</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className={data.permissions.isDriverOnly ? "space-y-4 xl:col-span-12" : "space-y-4 xl:col-span-8"}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">Load Sheets &amp; Route Manifests ({data.loadSheets.length})</h2>
            {data.permissions.canManageAllFleet && (
              <button type="button" onClick={() => setSheetDrawerOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover">
                <SalesIcon name="plus" className="h-3.5 w-3.5" />
                Create Load Sheet
              </button>
            )}
          </div>

          {data.loadSheets.length === 0 ? (
            <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center text-xs text-muted-foreground">
              No dispatch load sheets assigned yet.
            </div>
          ) : (
            data.loadSheets.map((sheet) => (
              <LoadSheetCard
                key={sheet.id}
                sheet={sheet}
                canManageAllFleet={data.permissions.canManageAllFleet}
                busy={busy}
                onGateDispatch={(loadSheetId) => void onDispatchAction({ action: "GATE_DISPATCH", loadSheetId })}
                onConfirmEpod={onDispatchAction}
              />
            ))
          )}
        </div>

        {!data.permissions.isDriverOnly && (
          <div className="space-y-3 xl:col-span-4">
            <h2 className="text-sm font-bold text-foreground">Active Soft-Locks ({lockedOrders.length})</h2>
            {lockedOrders.length === 0 ? (
              <div className="rounded-2xl border border-border-subtle bg-card p-8 text-center text-xs text-muted-foreground">
                No active order stock locks right now.
              </div>
            ) : (
              lockedOrders.slice(0, 12).map((o) => {
                const isHeld = o.creditGateStatus.startsWith("HELD_");
                return (
                  <div key={o.id} className="space-y-2 rounded-2xl border border-border-subtle bg-card p-3.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs font-bold text-foreground">{o.orderNumber} · {o.customerName}</span>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${isHeld ? "border-destructive-border bg-destructive-subtle text-destructive" : "border-warning-border bg-warning-subtle text-warning"}`}>
                        {isHeld ? "Hold" : formatLockCountdown(o.earliestLockExpiresAt)}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{o.linesSummary || `${o.lineCount} SKUs`} · <strong className="font-mono text-foreground">{formatRs(o.netPayableAmount)}</strong></p>
                    <div className="flex flex-wrap gap-1.5">
                      {isHeld && data.permissions.canManageAllFleet && (
                        <button type="button" disabled={busy} onClick={() => onOrderAction(o.id, "APPROVE_CREDIT_HOLD")} className="rounded-lg bg-success px-2.5 py-1 text-[11px] font-semibold text-success-foreground">Approve</button>
                      )}
                      {data.permissions.canPreemptSoftLock && (
                        <button type="button" disabled={busy} onClick={() => onOrderAction(o.id, "PREEMPT_SOFT_LOCK")} className="rounded-lg border border-warning-border bg-warning-subtle px-2.5 py-1 text-[11px] font-semibold text-warning">Preempt</button>
                      )}
                      <button type="button" disabled={busy} onClick={() => onOrderAction(o.id, "CANCEL_RELEASE")} className="rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-destructive">Release</button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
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
