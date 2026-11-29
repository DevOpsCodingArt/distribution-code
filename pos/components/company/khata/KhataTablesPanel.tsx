"use client";

import type { ReactElement } from "react";
import type {
  CustomerKhataRowDto,
  PendingCollectionDto,
  ReturnableAssetRowDto,
  SupplierKhataRowDto,
} from "@/lib/company/finance/finance-types";
import { computeCreditPct, formatRs, formatShortDate } from "../finance/finance-format";
import { KhataMobileCards } from "./KhataMobileCards";

export type KhataTabMode = "CUSTOMERS" | "SUPPLIERS" | "PENDING" | "CRATES";

function EmptyState({ title, note }: { title: string; note: string }): ReactElement {
  return (
    <div className="rounded-2xl border border-border-subtle bg-card p-10 text-center shadow-sm">
      <p className="text-sm font-bold text-foreground">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function CustomerRow({
  c,
  onCollect,
  onStatement,
}: {
  c: CustomerKhataRowDto;
  onCollect: (c: CustomerKhataRowDto) => void;
  onStatement: (c: CustomerKhataRowDto) => void;
}): ReactElement {
  const pct = computeCreditPct(c.currentOutstandingBalance, c.creditLimitAmount);
  const barTone = c.hasChequeBounceLock || pct >= 90 ? "bg-destructive" : pct >= 70 ? "bg-warning" : "bg-primary";
  const balNum = Number(c.currentOutstandingBalance);
  const pdcNum = Number(c.pendingPdcAmount);

  return (
    <tr className="border-t border-border-subtle transition-colors hover:bg-card-subtle">
      <td className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onStatement(c)}
            className="text-left text-sm font-semibold text-foreground hover:text-primary"
          >
            {c.shopOrBuyerName}
          </button>
          {c.hasChequeBounceLock && (
            <span className="rounded-full border border-destructive-border bg-destructive-subtle px-2 py-0.5 text-[11px] font-semibold text-destructive">
              Bounce Locked
            </span>
          )}
          {c.overdueBillsCount > 0 && (
            <span className="rounded-full border border-warning-border bg-warning-subtle px-2 py-0.5 text-[11px] font-semibold text-warning">
              {c.overdueBillsCount} Overdue
            </span>
          )}
        </div>
        <p className="mt-0.5 font-mono text-xs text-muted-foreground">
          {c.customerCode} · {c.phone}
        </p>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono text-muted-foreground">{formatRs(c.creditLimitAmount)}</span>
          <span className="font-mono font-semibold text-foreground">{pct}%</span>
        </div>
        <div className="mt-1.5 h-1.5 w-36 overflow-hidden rounded-full bg-muted">
          <div className={`h-full rounded-full ${barTone}`} style={{ width: `${pct}%` }} />
        </div>
      </td>
      <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">
        {c.openUnpaidBillsCount}
      </td>
      <td className="px-4 py-3 text-right">
        <p className={`font-mono text-sm font-bold ${balNum > 0 ? "text-foreground" : "text-success"}`}>
          {formatRs(c.currentOutstandingBalance)}
        </p>
        {pdcNum > 0 && (
          <p className="mt-0.5 font-mono text-[11px] text-warning">
            Pending PDC: {formatRs(c.pendingPdcAmount)}
          </p>
        )}
      </td>
      <td className="px-4 py-3 text-right">
        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            onClick={() => onStatement(c)}
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-subtle"
          >
            Statement
          </button>
          <button
            type="button"
            onClick={() => onCollect(c)}
            className="rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            Collect
          </button>
        </div>
      </td>
    </tr>
  );
}

function KhataTableCard({
  headers,
  children,
}: {
  headers: Array<{ label: string; right?: boolean }>;
  children: ReactElement | ReactElement[];
}): ReactElement {
  return (
    <div className="hidden md:block overflow-x-auto rounded-2xl border border-border-subtle bg-card shadow-sm">
      <table className="w-full text-left">
        <thead className="bg-card-subtle text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          <tr>
            {headers.map((h) => (
              <th key={h.label} className={`px-4 py-2.5${h.right ? " text-right" : ""}`}>
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function CustomersTable({
  customers,
  onCollect,
  onStatement,
}: {
  customers: CustomerKhataRowDto[];
  onCollect: (c: CustomerKhataRowDto) => void;
  onStatement: (c: CustomerKhataRowDto) => void;
}): ReactElement {
  if (customers.length === 0) {
    return <EmptyState title="No customer ledgers found" note="Adjust your search or status filter to view Khata parties." />;
  }
  return (
    <KhataTableCard
      headers={[
        { label: "Shop / Party" },
        { label: "Credit Limit" },
        { label: "Open Bills", right: true },
        { label: "Khata Balance", right: true },
        { label: "Actions", right: true },
      ]}
    >
      {customers.map((c) => (
        <CustomerRow key={c.id} c={c} onCollect={onCollect} onStatement={onStatement} />
      ))}
    </KhataTableCard>
  );
}

function SuppliersTable({
  suppliers,
  canPay,
  onPay,
  onEdit,
  onToggleActive,
  onStatement,
}: {
  suppliers: SupplierKhataRowDto[];
  canPay: boolean;
  onPay: (s: SupplierKhataRowDto) => void;
  onEdit: (s: SupplierKhataRowDto) => void;
  onToggleActive: (s: SupplierKhataRowDto) => void;
  onStatement: (s: SupplierKhataRowDto) => void;
}): ReactElement {
  if (suppliers.length === 0) {
    return <EmptyState title="No supplier payables found" note="Use + Supplier to add principals, mills, or vendors." />;
  }
  return (
    <KhataTableCard
      headers={[
        { label: "Supplier" },
        { label: "Contact" },
        { label: "Credit Terms", right: true },
        { label: "Payable Balance", right: true },
        { label: "Actions", right: true },
      ]}
    >
      {suppliers.map((s) => (
        <tr key={s.id} className="border-t border-border-subtle transition-colors hover:bg-card-subtle">
          <td className="px-4 py-3">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => onStatement(s)} className="text-left text-sm font-semibold text-foreground hover:text-primary">
                {s.supplierName}
              </button>
              {!s.isActive && (
                <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">Inactive</span>
              )}
            </div>
            <p className="font-mono text-xs text-muted-foreground">{s.supplierCode}</p>
          </td>
          <td className="px-4 py-3 text-xs text-muted-foreground">
            {s.contactPerson ?? "-"} · {s.phone ?? "-"}
          </td>
          <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">
            {s.creditDaysTerm}d · {formatRs(s.creditLimitGrantedBySupplier)}
          </td>
          <td className="px-4 py-3 text-right font-mono text-sm font-bold text-foreground">
            {formatRs(s.currentPayableBalance)}
          </td>
          <td className="px-4 py-3 text-right">
            <div className="flex justify-end gap-1.5">
              <button type="button" onClick={() => onStatement(s)} className="rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-card-subtle">
                Stmt
              </button>
              {canPay && (
                <>
                  <button type="button" onClick={() => onEdit(s)} className="rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-card-subtle">
                    Edit
                  </button>
                  <button type="button" onClick={() => onToggleActive(s)} className="rounded-full border border-border bg-card-subtle px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground">
                    {s.isActive ? "Pause" : "Enable"}
                  </button>
                  <button type="button" onClick={() => onPay(s)} className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary-hover">
                    Pay
                  </button>
                </>
              )}
            </div>
          </td>
        </tr>
      ))}
    </KhataTableCard>
  );
}

function PendingCollectionsTable({ rows }: { rows: PendingCollectionDto[] }): ReactElement {
  if (rows.length === 0) {
    return <EmptyState title="All field collections reconciled" note="No provisional salesman receipts are waiting for EOD cash handover." />;
  }
  return (
    <KhataTableCard
      headers={[
        { label: "Receipt #" },
        { label: "Customer" },
        { label: "Field Staff" },
        { label: "Mode" },
        { label: "Collected" },
        { label: "Amount", right: true },
      ]}
    >
      {rows.map((r) => (
        <tr key={r.id} className="border-t border-border-subtle transition-colors hover:bg-card-subtle">
          <td className="px-4 py-3 font-mono text-xs font-semibold text-foreground">{r.provisionalReceiptNumber}</td>
          <td className="px-4 py-3 text-sm font-medium text-foreground">
            {r.customerName} <span className="font-mono text-xs text-muted-foreground">({r.customerCode})</span>
          </td>
          <td className="px-4 py-3 text-xs text-foreground">{r.collectedByName}</td>
          <td className="px-4 py-3">
            <span className="rounded-full border border-warning-border bg-warning-subtle px-2.5 py-0.5 text-[11px] font-semibold text-warning">
              {r.paymentMode.replaceAll("_", " ")}
            </span>
          </td>
          <td className="px-4 py-3 text-xs text-muted-foreground">{formatShortDate(r.collectedAt)}</td>
          <td className="px-4 py-3 text-right font-mono text-sm font-bold text-foreground">{formatRs(r.amountCollected)}</td>
        </tr>
      ))}
    </KhataTableCard>
  );
}

function ReturnableCratesTable({ rows }: { rows: ReturnableAssetRowDto[] }): ReactElement {
  if (rows.length === 0) {
    return <EmptyState title="No unreturned crates or empties" note="Issued returnable trays, crates, and gas bottles will track here." />;
  }
  return (
    <KhataTableCard
      headers={[
        { label: "Customer" },
        { label: "Asset / Crate" },
        { label: "Issued", right: true },
        { label: "Returned", right: true },
        { label: "Held Balance", right: true },
        { label: "Security Deposit", right: true },
      ]}
    >
      {rows.map((r) => (
        <tr key={r.id} className="border-t border-border-subtle transition-colors hover:bg-card-subtle">
          <td className="px-4 py-3 text-sm font-semibold text-foreground">
            {r.customerName} <span className="font-mono text-xs text-muted-foreground">({r.customerCode})</span>
          </td>
          <td className="px-4 py-3 text-xs text-foreground">
            {r.productName} <span className="font-mono text-muted-foreground">· {r.skuCode}</span>
          </td>
          <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">{r.totalQtyIssued}</td>
          <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">{r.totalQtyReturned}</td>
          <td className="px-4 py-3 text-right font-mono text-sm font-bold text-warning">{r.runningUnreturnedBalance}</td>
          <td className="px-4 py-3 text-right font-mono text-xs text-foreground">{formatRs(r.securityDepositHeldRs)}</td>
        </tr>
      ))}
    </KhataTableCard>
  );
}

export function KhataTablesPanel(props: {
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
}): ReactElement {
  const { activeTab, customers, suppliers, pendingCollections, returnableAssets } = props;
  return (
    <>
      <KhataMobileCards {...props} />
      {activeTab === "SUPPLIERS" ? (
        <SuppliersTable
          suppliers={suppliers}
          canPay={props.canPaySupplier}
          onPay={props.onPaySupplier}
          onEdit={props.onEditSupplier}
          onToggleActive={props.onToggleSupplierActive}
          onStatement={props.onOpenSupplierStatement}
        />
      ) : activeTab === "PENDING" ? (
        <PendingCollectionsTable rows={pendingCollections} />
      ) : activeTab === "CRATES" ? (
        <ReturnableCratesTable rows={returnableAssets} />
      ) : (
        <CustomersTable customers={customers} onCollect={props.onCollectCustomer} onStatement={props.onOpenCustomerStatement} />
      )}
    </>
  );
}
