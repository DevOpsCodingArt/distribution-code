"use client";

import type { ReactElement } from "react";
import type {
  CustomerKhataRowDto,
  PendingCollectionDto,
  ReturnableAssetRowDto,
  SupplierKhataRowDto,
} from "@/lib/company/finance/finance-types";
import { computeCreditPct, formatRs, formatShortDate } from "../finance/finance-format";
import type { KhataTabMode } from "./KhataTablesPanel";

export function KhataMobileCards({
  activeTab,
  customers,
  suppliers,
  pendingCollections,
  returnableAssets,
  canPaySupplier,
  onCollectCustomer,
  onOpenCustomerStatement,
  onPaySupplier,
  onEditSupplier,
  onToggleSupplierActive,
  onOpenSupplierStatement,
}: {
  activeTab: KhataTabMode;
  customers: CustomerKhataRowDto[];
  suppliers: SupplierKhataRowDto[];
  pendingCollections: PendingCollectionDto[];
  returnableAssets: ReturnableAssetRowDto[];
  canPaySupplier: boolean;
  onCollectCustomer: (c: CustomerKhataRowDto) => void;
  onOpenCustomerStatement: (c: CustomerKhataRowDto) => void;
  onPaySupplier: (s: SupplierKhataRowDto) => void;
  onEditSupplier: (s: SupplierKhataRowDto) => void;
  onToggleSupplierActive: (s: SupplierKhataRowDto) => void;
  onOpenSupplierStatement: (s: SupplierKhataRowDto) => void;
}): ReactElement | null {
  if (activeTab === "SUPPLIERS") {
    if (suppliers.length === 0) return null;
    return (
      <div className="space-y-2.5 md:hidden">
        {suppliers.map((s) => (
          <div key={s.id} className="space-y-2.5 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">{s.supplierName}</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {s.supplierCode}{s.phone ? ` · ${s.phone}` : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[10px] uppercase text-muted-foreground">Payable</p>
                <p className="font-mono text-sm font-bold tabular-nums text-foreground">
                  {formatRs(s.currentPayableBalance)}
                </p>
              </div>
            </div>

            <p className="font-mono text-[11px] text-muted-foreground">
              Terms: {s.creditDaysTerm}d · Limit {formatRs(s.creditLimitGrantedBySupplier)}
            </p>

            <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-2.5">
              <button
                type="button"
                onClick={() => onOpenSupplierStatement(s)}
                className="min-h-11 flex-1 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground active:bg-card-subtle"
              >
                Statement
              </button>
              {canPaySupplier ? (
                <>
                  <button type="button" onClick={() => onEditSupplier(s)} className="min-h-11 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground">
                    Edit
                  </button>
                  <button type="button" onClick={() => onToggleSupplierActive(s)} className="min-h-11 rounded-xl border border-border bg-card-subtle px-3 text-xs font-semibold text-muted-foreground">
                    {s.isActive ? "Pause" : "Enable"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onPaySupplier(s)}
                    className="min-h-11 flex-1 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground"
                  >
                    Pay Supplier
                  </button>
                </>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (activeTab === "PENDING") {
    if (pendingCollections.length === 0) return null;
    return (
      <div className="space-y-2.5 md:hidden">
        {pendingCollections.map((r) => (
          <div key={r.id} className="space-y-2 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-bold text-foreground">{r.provisionalReceiptNumber}</p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">{r.customerName}</p>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-foreground">
                {formatRs(r.amountCollected)}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>By {r.collectedByName} · {formatShortDate(r.collectedAt)}</span>
              <span className="rounded-full border border-warning-border bg-warning-subtle px-2 py-0.5 text-[10px] font-semibold text-warning">
                {r.paymentMode.replaceAll("_", " ")}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (activeTab === "CRATES") {
    if (returnableAssets.length === 0) return null;
    return (
      <div className="space-y-2.5 md:hidden">
        {returnableAssets.map((r) => (
          <div key={r.id} className="space-y-2 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">{r.customerName}</p>
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                  {r.productName} · <span className="font-mono">{r.skuCode}</span>
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-warning-subtle px-2.5 py-0.5 font-mono text-xs font-bold text-warning">
                Held: {r.runningUnreturnedBalance}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-card-subtle/60 px-3 py-2 font-mono text-[11px]">
              <div><p className="font-sans text-[10px] text-muted-foreground">Issued</p><p className="font-semibold text-foreground">{r.totalQtyIssued}</p></div>
              <div><p className="font-sans text-[10px] text-muted-foreground">Returned</p><p className="font-semibold text-foreground">{r.totalQtyReturned}</p></div>
              <div><p className="font-sans text-[10px] text-muted-foreground">Deposit</p><p className="font-semibold text-foreground">{formatRs(r.securityDepositHeldRs)}</p></div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (customers.length === 0) return null;
  return (
    <div className="space-y-2.5 md:hidden">
      {customers.map((c) => {
        const pct = computeCreditPct(c.currentOutstandingBalance, c.creditLimitAmount);
        const barTone = c.hasChequeBounceLock || pct >= 90 ? "bg-destructive" : pct >= 70 ? "bg-warning" : "bg-primary";
        const balNum = Number(c.currentOutstandingBalance);
        const pdcNum = Number(c.pendingPdcAmount);

        return (
          <div key={c.id} className="space-y-2.5 rounded-2xl border border-border-subtle bg-card p-3.5 text-xs shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">{c.shopOrBuyerName}</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {c.customerCode} · <a href={`tel:${c.phone}`} className="underline">{c.phone}</a>
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[10px] uppercase text-muted-foreground">Receivable</p>
                <p className={`font-mono text-sm font-bold tabular-nums ${balNum > 0 ? "text-foreground" : "text-success"}`}>
                  {formatRs(c.currentOutstandingBalance)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {c.hasChequeBounceLock && (
                <span className="rounded-full border border-destructive-border bg-destructive-subtle px-2 py-0.5 text-[10px] font-semibold text-destructive">
                  Bounce Locked
                </span>
              )}
              {c.overdueBillsCount > 0 && (
                <span className="rounded-full border border-warning-border bg-warning-subtle px-2 py-0.5 text-[10px] font-semibold text-warning">
                  {c.overdueBillsCount} Overdue
                </span>
              )}
              {pdcNum > 0 && (
                <span className="rounded-full bg-warning-subtle px-2 py-0.5 font-mono text-[10px] font-semibold text-warning">
                  PDC {formatRs(c.pendingPdcAmount)}
                </span>
              )}
              <span className="font-mono text-[11px] text-muted-foreground">
                {c.openUnpaidBillsCount} open bill(s)
              </span>
            </div>

            <div>
              <div className="flex justify-between font-mono text-[11px] text-muted-foreground">
                <span>{formatRs(c.currentOutstandingBalance)} / {formatRs(c.creditLimitAmount)}</span>
                <span className="font-semibold text-foreground">{pct}%</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div className={`h-full rounded-full ${barTone}`} style={{ width: `${pct}%` }} />
              </div>
            </div>

            <div className="flex items-center gap-2 border-t border-border-subtle pt-2.5">
              <button
                type="button"
                onClick={() => onOpenCustomerStatement(c)}
                className="min-h-11 flex-1 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground active:bg-card-subtle"
              >
                Statement
              </button>
              <button
                type="button"
                onClick={() => onCollectCustomer(c)}
                className="min-h-11 flex-1 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground"
              >
                Collect Cash
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
