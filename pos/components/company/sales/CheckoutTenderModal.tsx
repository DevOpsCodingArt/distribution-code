"use client";

import { useState, type ReactElement } from "react";
import type { SalesPermissionsDto, SalesWarehouseDto, ShopCardDto } from "@/lib/company/sales/sales-types";
import { formatRs } from "./sales-format";
import { SalesIcon } from "./SalesIcons";
import type { PrintDocumentTarget } from "./SalesPrintPreviewModal";

type TenderTab = "CASH" | "BANK" | "CREDIT" | "SPLIT";

export interface CompletedSaleReceipt {
  orderId: string;
  orderNumber: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  netPayableAmount: string;
  cashPaidAmount: string;
  cardOrQrPaidAmount: string;
  changeDueRs: number;
  shopName: string;
}

interface CheckoutTenderModalProps {
  open: boolean;
  isWalkIn: boolean;
  shop: ShopCardDto | null;
  warehouse: SalesWarehouseDto | null;
  permissions: SalesPermissionsDto;
  grossTotal?: number;
  totalDiscount?: number;
  netTotal: number;
  hasFloorBreach: boolean;
  busy: boolean;
  onClose: () => void;
  onPrintDoc: (target: PrintDocumentTarget) => void;
  onConfirm: (payload: {
    mode: "DESK_SALE" | "VAN_SALE";
    cashPaidAmount: string;
    cardOrQrPaidAmount: string;
    managerOverridePin: string;
    allowPosPreempt: boolean;
  }) => Promise<{ ok: boolean; receipt?: CompletedSaleReceipt; error?: string }>;
}

function isCreditBlocked(shop: ShopCardDto | null, isWalkIn: boolean, creditDue: number): boolean {
  if (isWalkIn || !shop || creditDue <= 0.005) return false;
  return (
    shop.hasChequeBounceLock ||
    !shop.allowCreditBilling ||
    Number(shop.currentOutstandingBalance) + creditDue > Number(shop.creditLimitAmount) ||
    shop.overdueBillsCount > 0 ||
    shop.openUnpaidBillsCount >= shop.maxOpenUnpaidBills
  );
}

function computeTenderBreakdown(tab: TenderTab, netTotal: number, cashInput: string, bankInput: string) {
  if (tab === "BANK") return { bankVal: netTotal, appliedCash: 0, creditDue: 0, changeDue: 0 };
  if (tab === "CREDIT") return { bankVal: 0, appliedCash: 0, creditDue: netTotal, changeDue: 0 };
  if (tab === "CASH") {
    const raw = cashInput.trim() === "" ? 0 : Math.max(0, Number(cashInput) || 0);
    const appliedCash = Math.min(netTotal, raw);
    return { bankVal: 0, appliedCash, creditDue: Math.max(0, netTotal - appliedCash), changeDue: 0 };
  }
  const bankVal = Math.min(netTotal, bankInput.trim() === "" ? 0 : Math.max(0, Number(bankInput) || 0));
  const maxCash = Math.max(0, netTotal - bankVal);
  const cashVal = cashInput.trim() === "" ? 0 : Math.max(0, Number(cashInput) || 0);
  const appliedCash = Math.min(maxCash, cashVal);
  return { bankVal, appliedCash, creditDue: Math.max(0, netTotal - bankVal - appliedCash), changeDue: 0 };
}

function ReceiptConfirmationView({
  receipt,
  onPrint,
  onDone,
}: {
  receipt: CompletedSaleReceipt;
  onPrint: (format: "A4" | "THERMAL_80MM") => void;
  onDone: () => void;
}): ReactElement {
  return (
    <div className="space-y-5 p-6 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-subtle text-success">
        <SalesIcon name="check" className="h-7 w-7" />
      </div>
      <div className="space-y-3 rounded-2xl border border-receipt-border bg-receipt-paper p-4 text-left text-xs text-receipt-ink">
        <div className="border-b border-dashed border-receipt-border pb-2 text-center">
          <p className="text-sm font-bold text-receipt-ink">Sale Completed</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {receipt.shopName} · <span className="font-mono font-semibold text-receipt-ink">{receipt.invoiceNumber ?? receipt.orderNumber}</span>
          </p>
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between"><span className="text-muted-foreground">Net Bill Total</span><span className="font-mono font-bold">{formatRs(receipt.netPayableAmount)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Cash Received</span><span className="font-mono font-semibold">{formatRs(receipt.cashPaidAmount)}</span></div>
          {Number(receipt.cardOrQrPaidAmount) > 0 && (
            <div className="flex justify-between"><span className="text-muted-foreground">Bank / QR Paid</span><span className="font-mono font-semibold">{formatRs(receipt.cardOrQrPaidAmount)}</span></div>
          )}
          {receipt.changeDueRs > 0.005 && (
            <div className="flex justify-between border-t border-dashed border-receipt-border pt-2 text-sm">
              <span className="font-semibold text-success">Change to Return</span>
              <span className="font-mono font-bold text-success">{formatRs(receipt.changeDueRs)}</span>
            </div>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onPrint("THERMAL_80MM")} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-card-subtle">
          <SalesIcon name="printer" className="h-3.5 w-3.5" />
          80mm Slip
        </button>
        <button type="button" onClick={() => onPrint("A4")} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-card-subtle">
          <SalesIcon name="printer" className="h-3.5 w-3.5" />
          A4 Challan
        </button>
      </div>
      <button type="button" onClick={onDone} className="min-h-11 w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover">
        Done · Next Sale
      </button>
    </div>
  );
}

function TenderInputsSection({
  tab,
  isWalkIn,
  netTotal,
  cashInput,
  bankInput,
  onTabChange,
  onCashChange,
  onBankChange,
  onQuickCash,
}: {
  tab: TenderTab;
  isWalkIn: boolean;
  netTotal: number;
  cashInput: string;
  bankInput: string;
  onTabChange: (t: TenderTab) => void;
  onCashChange: (v: string) => void;
  onBankChange: (v: string) => void;
  onQuickCash: (v: "EXACT" | number) => void;
}): ReactElement {
  const modes: Array<{ id: TenderTab; label: string }> = isWalkIn
    ? [{ id: "CASH", label: "Cash" }, { id: "BANK", label: "Bank / QR" }, { id: "SPLIT", label: "Split" }]
    : [{ id: "CASH", label: "Cash" }, { id: "BANK", label: "Bank / QR" }, { id: "CREDIT", label: "Khata Credit" }, { id: "SPLIT", label: "Split" }];

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-4 gap-1 rounded-xl border border-border-subtle bg-card-subtle p-1">
        {modes.map((m) => (
            <button key={m.id} type="button" onClick={() => onTabChange(m.id)} className={`min-h-11 md:min-h-0 rounded-lg px-2 py-2 text-xs font-semibold transition ${tab === m.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"} ${isWalkIn && m.id === "SPLIT" ? "col-span-2" : ""}`}>
              {m.label}
            </button>
        ))}
          </div>

      {(tab === "CASH" || tab === "SPLIT") && (
            <div className="space-y-2">
              <label htmlFor="tender-cash" className="block text-xs font-semibold text-foreground">
                Cash Tendered (Rs.) {!isWalkIn && <span className="font-normal text-muted-foreground">· Leave blank for Khata credit</span>}
              </label>
              <input
                id="tender-cash"
                type="number"
                inputMode="decimal"
                min="0"
                max={netTotal.toFixed(2)}
                step="0.01"
                value={cashInput}
                placeholder={isWalkIn ? netTotal.toFixed(2) : "0.00 (blank = credit)"}
                onChange={(e) => onCashChange(e.target.value)}
                className="w-full rounded-xl border border-input bg-input-background px-3.5 py-2.5 font-mono text-base font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
              />
              {tab === "CASH" && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => onQuickCash("EXACT")} className="min-h-10 md:min-h-0 rounded-lg border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:bg-card-subtle">Exact</button>
                  {[500, 1000, 5000].map((amt) => (
                    <button key={amt} type="button" onClick={() => onQuickCash(amt)} className="min-h-10 md:min-h-0 rounded-lg border border-border bg-background px-3 py-1 font-mono text-xs font-semibold text-foreground hover:bg-card-subtle">+{amt}</button>
                  ))}
                </div>
              )}
            </div>
          )}

        {tab === "SPLIT" && (
          <div>
            <label htmlFor="tender-bank" className="block text-xs font-semibold text-foreground">Bank / QR Transfer (Rs.)</label>
            <input id="tender-bank" type="number" inputMode="decimal" min="0" max={netTotal.toFixed(2)} step="0.01" value={bankInput} placeholder="0.00" onChange={(e) => onBankChange(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3.5 py-2.5 font-mono text-base font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-ring/25" />
          </div>
        )}
      </div>
      );
}

      function TenderGuardrails({
        isWalkIn,
        shop,
        changeDue,
        creditDue,
        blocked,
        needsPin,
        canPreempt,
        managerPin,
        allowPreempt,
        onPinChange,
        onPreemptChange,
}: {
        isWalkIn: boolean;
      shop: ShopCardDto | null;
      changeDue: number;
      creditDue: number;
      blocked: boolean;
      needsPin: boolean;
      canPreempt: boolean;
      managerPin: string;
      allowPreempt: boolean;
  onPinChange: (v: string) => void;
  onPreemptChange: (v: boolean) => void;
}): ReactElement {
  const gateText = blocked
      ? (shop?.hasChequeBounceLock ? "HOLD · Bounce Locked" : "HOLD · Limit / Aging")
      : `PASSED · Avail ${formatRs(shop?.availableCreditRs)}`;

      return (
      <div className="space-y-3">
        <div className="space-y-1.5 rounded-xl border border-border-subtle bg-card-subtle/60 px-3.5 py-3 text-xs">
          {changeDue > 0.005 && <div className="flex items-center justify-between"><span className="font-semibold text-success">Change Return</span><span className="font-mono text-base font-bold text-success">{formatRs(changeDue)}</span></div>}
          {!isWalkIn && <div className="flex items-center justify-between"><span className="text-muted-foreground">Remaining to Khata</span><span className="font-mono font-bold text-foreground">{formatRs(creditDue)}</span></div>}
          {!isWalkIn && shop && <div className="flex items-center justify-between"><span className="text-muted-foreground">Credit Gate</span><span className={`font-semibold ${blocked ? "text-destructive" : "text-success"}`}>{gateText}</span></div>}
        </div>

        {needsPin && (
          <div>
            <label htmlFor="tender-pin" className="block text-xs font-semibold text-destructive">Manager Override PIN (Hold / Floor)</label>
            <input id="tender-pin" type="password" inputMode="numeric" maxLength={6} value={managerPin} onChange={(e) => onPinChange(e.target.value)} placeholder="4–6 digit manager PIN" className="mt-1 w-full rounded-xl border border-destructive-border bg-input-background px-3 py-2 font-mono text-sm text-foreground" />
          </div>
        )}

        {canPreempt && (
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={allowPreempt} onChange={(e) => onPreemptChange(e.target.checked)} className="accent-primary" />
            Allow POS priority preemption if stock is soft-locked
          </label>
        )}
      </div>
      );
}

      export function CheckoutTenderModal({
        open,
        isWalkIn,
        shop,
        warehouse,
        permissions,
        grossTotal,
        totalDiscount = 0,
        netTotal,
        hasFloorBreach,
        busy,
        onClose,
        onPrintDoc,
        onConfirm,
}: CheckoutTenderModalProps): ReactElement | null {
  const [tab, setTab] = useState<TenderTab>("CASH");
        const [cashInput, setCashInput] = useState("");
        const [bankInput, setBankInput] = useState("");
        const [managerPin, setManagerPin] = useState("");
        const [allowPreempt, setAllowPreempt] = useState(false);
        const [errorMsg, setErrorMsg] = useState<string | null>(null);
        const [receipt, setReceipt] = useState<CompletedSaleReceipt | null>(null);

        if (!open) return null;

        const t = computeTenderBreakdown(tab, netTotal, cashInput, bankInput);
        const blocked = isCreditBlocked(shop, isWalkIn, t.creditDue);
        const isVan = warehouse?.warehouseType === "VAN_VEHICLE";
        const subtitle = `${isWalkIn ? "Walk-In Cash Desk" : (shop?.shopOrBuyerName ?? "Shop")} · ${warehouse?.warehouseName ?? "Counter"}`;

        function handleCashChange(raw: string): void {
          if (raw.trim() === "") {
            setCashInput("");
            return;
          }
          const num = Number(raw);
          if (!Number.isFinite(num) || num < 0) return;
          const bankUsed = tab === "SPLIT" ? Math.min(netTotal, Math.max(0, Number(bankInput) || 0)) : 0;
          const maxAllowed = Math.max(0, Number((netTotal - bankUsed).toFixed(2)));
          setCashInput(num > maxAllowed ? maxAllowed.toFixed(2) : raw);
        }

        function handleBankChange(raw: string): void {
          if (raw.trim() === "") {
            setBankInput("");
            return;
          }
          const num = Number(raw);
          if (!Number.isFinite(num) || num < 0) return;
          const clampedBank = num > netTotal ? netTotal : num;
          setBankInput(num > netTotal ? netTotal.toFixed(2) : raw);
          const cashNum = Number(cashInput) || 0;
          const remainingForCash = Math.max(0, Number((netTotal - clampedBank).toFixed(2)));
          if (cashInput.trim() !== "" && cashNum > remainingForCash) {
            setCashInput(remainingForCash > 0 ? remainingForCash.toFixed(2) : "");
          }
        }

        function handleQuickCash(deltaOrExact: "EXACT" | number): void {
          const next = deltaOrExact === "EXACT" ? netTotal : Math.min(netTotal, (Number(cashInput) || 0) + deltaOrExact);
          setCashInput(next.toFixed(2));
        }

        async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
          e.preventDefault();
          setErrorMsg(null);
    if (isWalkIn && t.creditDue > 0.005) {
            setErrorMsg("Walk-In cash sales must be settled in full (Cash or Bank/QR).");
          return;
    }
          const res = await onConfirm({
            mode: isVan ? "VAN_SALE" : "DESK_SALE",
          cashPaidAmount: t.appliedCash.toFixed(2),
          cardOrQrPaidAmount: t.bankVal.toFixed(2),
          managerOverridePin: managerPin,
          allowPosPreempt: allowPreempt,
    });
          if (res.ok && res.receipt) setReceipt({...res.receipt, changeDueRs: t.changeDue });
          else if (!res.ok) setErrorMsg(res.error ?? "Checkout failed.");
  }

          return (
          <div className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center md:p-4">
            <button type="button" aria-label="Close payment modal" disabled={busy} onClick={() => !busy && onClose()} className="fixed inset-0 bg-foreground/40" />
            <dialog open aria-label="Checkout and Tender" className="relative z-10 m-0 flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border-t border-border bg-card p-0 text-foreground shadow-xl md:max-h-[90dvh] md:rounded-2xl md:border">
              {receipt ? (
                <div className="overflow-y-auto pb-safe">
                  <ReceiptConfirmationView
                    receipt={receipt}
                    onPrint={(fmt) => {
                      onClose();
                      onPrintDoc({ orderId: receipt.orderId, invoiceId: receipt.invoiceId ?? undefined, defaultFormat: fmt });
                    }}
                    onDone={onClose}
                  />
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                  <div className="shrink-0 flex items-start justify-between border-b border-border-subtle px-5 py-3.5">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">{subtitle}</p>
                      <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-foreground">{formatRs(netTotal)}</p>
                      {totalDiscount > 0 && grossTotal !== undefined && (
                        <p className="mt-0.5 font-mono text-[10px] font-semibold text-success">
                          Gross {formatRs(grossTotal)} − Discount {formatRs(totalDiscount)}
                        </p>
                      )}
                    </div>
                    <button type="button" disabled={busy} onClick={onClose} aria-label="Close" className="inline-flex min-h-11 min-w-11 md:min-h-8 md:min-w-8 items-center justify-center rounded-xl border border-border bg-card-subtle text-foreground hover:bg-muted">
                      <SalesIcon name="x" className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
                    {errorMsg && <p className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 text-xs font-medium text-destructive">{errorMsg}</p>}
                    <TenderInputsSection tab={tab} isWalkIn={isWalkIn} netTotal={netTotal} cashInput={cashInput} bankInput={bankInput} onTabChange={setTab} onCashChange={handleCashChange} onBankChange={handleBankChange} onQuickCash={handleQuickCash} />
                    <TenderGuardrails isWalkIn={isWalkIn} shop={shop} changeDue={t.changeDue} creditDue={t.creditDue} blocked={blocked} needsPin={hasFloorBreach || blocked} canPreempt={permissions.canPreemptSoftLock} managerPin={managerPin} allowPreempt={allowPreempt} onPinChange={setManagerPin} onPreemptChange={setAllowPreempt} />
                  </div>

                  <div className="shrink-0 flex items-center gap-2.5 border-t border-border-subtle bg-card px-5 pt-3 pb-safe-bar sm:py-3.5">
                    <button type="button" disabled={busy} onClick={onClose} className="min-h-11 rounded-xl border border-border bg-background px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-card-subtle">Cancel</button>
                    <button type="submit" disabled={busy} className="min-h-11 flex-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover disabled:opacity-50">
                      {isVan ? "Complete Van Sale" : "Confirm & Complete Sale"}
                    </button>
                  </div>
                </form>
              )}
            </dialog>
          </div>
          );
}
