"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import { MobileKpiGrid, type MobileKpiItem } from "@/components/ui/MobileKpiGrid";
import { ScrollableTabStrip } from "@/components/ui/ScrollableTabStrip";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import type { KhataWorkspacePayload, SupplierKhataRowDto } from "@/lib/company/finance/finance-types";
import { financeApi, formatRs, runFinanceAction } from "../finance/finance-format";
import { KhataKpiRow } from "./KhataKpiRow";
import { KhataTablesPanel, type KhataTabMode } from "./KhataTablesPanel";
import { PartyStatementDrawer } from "./PartyStatementDrawer";
import { RecordCollectionDrawer } from "./RecordCollectionDrawer";
import { SupplierFormDrawer } from "./SupplierFormDrawer";
import { SupplierPaymentDrawer } from "./SupplierPaymentDrawer";

type CustomerStatusFilter = "ALL" | "DUE" | "OVERDUE" | "LOCKED";

function resolveInitialKhataTab(
  initialTab: KhataTabMode,
  canViewPayables: boolean
): { safeInitialTab: KhataTabMode; apiUrl: string } {
  const safeInitialTab: KhataTabMode =
    initialTab === "SUPPLIERS" && !canViewPayables ? "CUSTOMERS" : initialTab;
  const apiUrl =
    safeInitialTab === "CUSTOMERS"
      ? ROUTE_API_PREFETCH_MAP["/company/khata"]
      : `/api/company/khata?tab=${safeInitialTab}`;
  return { safeInitialTab, apiUrl };
}

export function KhataLedgerShell({
  initialData,
  initialTab = "CUSTOMERS",
}: {
  initialData: KhataWorkspacePayload;
  initialTab?: KhataTabMode;
}): ReactElement {
  const { safeInitialTab, apiUrl } = resolveInitialKhataTab(
    initialTab,
    initialData.permissions.canViewPayables
  );
  const { data, setData } = useWorkspaceQuery({ apiUrl, initialData });
  const [activeTab, setActiveTab] = useState<KhataTabMode>(safeInitialTab);
  const [search, setSearch] = useState("");
  const [customerFilter, setCustomerFilter] = useState<CustomerStatusFilter>("ALL");
  const [statementTarget, setStatementTarget] = useState<{ partyType: "CUSTOMER" | "SUPPLIER"; partyId: string } | null>(null);
  const [collectDrawer, setCollectDrawer] = useState<{ open: boolean; customerId: string | null }>({ open: false, customerId: null });
  const [payDrawer, setPayDrawer] = useState<{ open: boolean; supplierId: string | null }>({ open: false, supplierId: null });
  const [supplierDrawer, setSupplierDrawer] = useState<{ open: boolean; editing: SupplierKhataRowDto | null }>({ open: false, editing: null });
  const [busy, setBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const loadedTabsRef = useRef<Record<string, boolean>>({ [safeInitialTab]: true });

  function ensureKhataTabLoaded(tab: KhataTabMode): void {
    if (loadedTabsRef.current[tab]) return;
    loadedTabsRef.current[tab] = true;
    void financeApi<KhataWorkspacePayload>(`/api/company/khata?tab=${tab}`)
      .then((slice) => {
        setData((prev) => ({
          ...prev,
          kpis: slice.kpis,
          tabCounts: slice.tabCounts ?? prev.tabCounts,
          suppliers: tab === "SUPPLIERS" ? slice.suppliers : prev.suppliers,
          pendingCollections: tab === "PENDING" ? slice.pendingCollections : prev.pendingCollections,
          returnableAssets: tab === "CRATES" ? slice.returnableAssets : prev.returnableAssets,
        }));
      })
      .catch(() => {
        loadedTabsRef.current[tab] = false;
      });
  }

  function handleSelectTab(tab: KhataTabMode): void {
    setActiveTab(tab);
    ensureKhataTabLoaded(tab);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function refreshWorkspace(): Promise<void> {
    loadedTabsRef.current = { CUSTOMERS: true, SUPPLIERS: true, PENDING: true, CRATES: true };
    setData(await financeApi<KhataWorkspacePayload>("/api/company/khata?tab=ALL"));
  }

  const q = search.trim().toLowerCase();
  const filteredCustomers = data.customers.filter((c) => {
    if (customerFilter === "DUE" && Number(c.currentOutstandingBalance) <= 0) return false;
    if (customerFilter === "OVERDUE" && c.overdueBillsCount === 0 && !c.hasChequeBounceLock) return false;
    if (customerFilter === "LOCKED" && !c.hasChequeBounceLock) return false;
    if (!q) return true;
    return c.shopOrBuyerName.toLowerCase().includes(q) || c.customerCode.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
  });

  const filteredSuppliers = data.suppliers.filter((s) =>
    !q ? true : s.supplierName.toLowerCase().includes(q) || s.supplierCode.toLowerCase().includes(q) || (s.phone?.toLowerCase().includes(q) ?? false)
  );

  const filteredPending = data.pendingCollections.filter((p) =>
    !q ? true : p.customerName.toLowerCase().includes(q) || p.provisionalReceiptNumber.toLowerCase().includes(q) || p.collectedByName.toLowerCase().includes(q)
  );

  const filteredCrates = data.returnableAssets.filter((r) =>
    !q ? true : r.customerName.toLowerCase().includes(q) || r.productName.toLowerCase().includes(q) || r.skuCode.toLowerCase().includes(q)
  );

  async function handleRecordCollection(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    const res = await runFinanceAction(setBusy, async () => {
      const out = await financeApi<{ result: { receiptNumber: string; mode: string; verificationStatus: string } }>("/api/company/khata", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      await refreshWorkspace();
      return `Receipt ${out.result.receiptNumber} recorded (${out.result.verificationStatus.replaceAll("_", " ")}).`;
    });
    if (res.ok) setCollectDrawer({ open: false, customerId: null });
    return res;
  }

  async function handleSupplierPayment(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    const res = await runFinanceAction(setBusy, async () => {
      const out = await financeApi<{ result: { journalEntryId: string; newPayableBalance: string } }>("/api/company/khata", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      await refreshWorkspace();
      return `Supplier payment posted. Remaining payable: ${formatRs(out.result.newPayableBalance)}.`;
    });
    if (res.ok) setPayDrawer({ open: false, supplierId: null });
    return res;
  }

  async function handleLiftBounceLock(customerId: string): Promise<{ ok: boolean }> {
    return runFinanceAction(setBusy, async () => {
      await financeApi("/api/company/khata", { method: "PATCH", body: JSON.stringify({ customerId }) });
      await refreshWorkspace();
      return "Customer cheque bounce lock lifted.";
    });
  }

  async function handleSaveSupplier(payload: Record<string, unknown>, isEdit: boolean): Promise<{ ok: boolean; error?: string }> {
    const res = await runFinanceAction(setBusy, async () => {
      await financeApi("/api/company/khata", { method: isEdit ? "PATCH" : "POST", body: JSON.stringify(payload) });
      await refreshWorkspace();
      return isEdit ? "Supplier details updated." : "New supplier registered.";
    });
    if (res.ok) setSupplierDrawer({ open: false, editing: null });
    return res;
  }

  function handleToggleSupplier(s: SupplierKhataRowDto): void {
    void runFinanceAction(setBusy, async () => {
      await financeApi("/api/company/khata", { method: "PATCH", body: JSON.stringify({ kind: "SUPPLIER_TOGGLE_ACTIVE", supplierId: s.id, isActive: !s.isActive }) });
      await refreshWorkspace();
      return s.isActive ? `Supplier "${s.supplierName}" paused.` : `Supplier "${s.supplierName}" enabled.`;
    });
  }

  const tabs: Array<{ id: KhataTabMode; label: string; count: number; visible: boolean }> = [
    { id: "CUSTOMERS", label: "Customer Khata", count: filteredCustomers.length, visible: true },
    { id: "SUPPLIERS", label: "Supplier Payables", count: data.suppliers.length ? filteredSuppliers.length : (data.tabCounts?.suppliersCount ?? 0), visible: data.permissions.canViewPayables },
    { id: "PENDING", label: "Pending Collections", count: data.pendingCollections.length ? filteredPending.length : data.kpis.pendingFieldCollectionsCount, visible: true },
    { id: "CRATES", label: "Returnable Crates", count: data.returnableAssets.length ? filteredCrates.length : (data.tabCounts?.cratesCount ?? 0), visible: true },
  ];

  const mobileKpis: MobileKpiItem[] = [
    { id: "ar", label: "Receivables", value: formatRs(data.kpis.totalReceivablesRs), sub: `${data.customers.length} customers` },
    { id: "ap", label: "Payables (AP)", value: data.kpis.totalPayablesRs !== null ? formatRs(data.kpis.totalPayablesRs) : "Restricted", sub: data.permissions.canViewPayables ? `${data.suppliers.length} suppliers` : "Office only" },
    { id: "ovd", label: "Overdue / Locked", value: formatRs(data.kpis.overdueOrLockedRs), sub: `${data.kpis.overdueOrLockedCount} shops`, valueClass: "text-destructive", borderClass: "border-destructive-border", onClick: () => { handleSelectTab("CUSTOMERS"); setCustomerFilter("OVERDUE"); } },
    { id: "pnd", label: "Pending Field", value: formatRs(data.kpis.pendingFieldCollectionsRs), sub: `${data.kpis.pendingFieldCollectionsCount} receipts`, valueClass: "text-warning", borderClass: "border-warning-border", onClick: () => handleSelectTab("PENDING") },
  ];

  return (
    <section className="space-y-3.5 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">Party Ledgers (Khata)</h1>
          <span className="hidden md:inline-block rounded-full bg-card-subtle px-3 py-1 text-xs font-semibold text-muted-foreground">F8</span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {data.permissions.canVerifyOfficeFinance && (
            <>
              <button
                type="button"
                onMouseEnter={() => ensureKhataTabLoaded("SUPPLIERS")}
                onClick={() => { ensureKhataTabLoaded("SUPPLIERS"); setSupplierDrawer({ open: true, editing: null }); }}
                className="min-h-11 md:min-h-0 rounded-xl md:rounded-full border border-border bg-card px-3.5 py-2 text-xs sm:text-sm font-semibold text-foreground shadow-xs hover:bg-card-subtle"
              >
                + Supplier
              </button>
              <button
                type="button"
                onMouseEnter={() => ensureKhataTabLoaded("SUPPLIERS")}
                onClick={() => { ensureKhataTabLoaded("SUPPLIERS"); setPayDrawer({ open: true, supplierId: null }); }}
                className="min-h-11 md:min-h-0 rounded-xl md:rounded-full border border-border bg-card px-3.5 md:px-4 py-2 text-xs sm:text-sm font-semibold text-foreground shadow-xs hover:bg-card-subtle"
              >
                + Pay Supplier
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setCollectDrawer({ open: true, customerId: null })}
            className="min-h-11 md:min-h-0 rounded-xl md:rounded-full bg-primary px-4 md:px-5 py-2 text-xs sm:text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
          >
            + Collect
          </button>
        </div>
      </div>

      <MobileKpiGrid items={mobileKpis} />
      <KhataKpiRow data={data} onFilterOverdue={() => { handleSelectTab("CUSTOMERS"); setCustomerFilter("OVERDUE"); }} onOpenPending={() => handleSelectTab("PENDING")} />

      <div className="relative w-full">
        <input
          ref={searchRef}
          type="search"
          enterKeyHint="search"
          aria-label="Search customer, supplier, phone, or receipt number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search shop name, party code, phone, or receipt..."
          className="min-h-11 md:min-h-10 w-full rounded-xl md:rounded-full border border-input bg-card py-2 pl-4 pr-12 text-base md:text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
        />
        <kbd className="hidden md:inline-block pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-kbd-border bg-kbd-bg px-1.5 py-0.5 font-mono text-[11px] font-semibold text-kbd-foreground">
          ⌘K
        </kbd>
      </div>

      <div className="space-y-2.5">
        <ScrollableTabStrip tabs={tabs} activeId={activeTab} onSelect={handleSelectTab} onHover={ensureKhataTabLoaded} ariaLabel="Khata views" />

        {activeTab === "CUSTOMERS" && (
          <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs font-semibold no-scrollbar">
            {(["ALL", "DUE", "OVERDUE", "LOCKED"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setCustomerFilter(f)}
                className={`min-h-11 md:min-h-8 shrink-0 rounded-full border px-3.5 py-1 transition-colors ${customerFilter === f
                  ? "border-primary bg-primary-subtle text-primary"
                  : "border-border-subtle bg-card text-muted-foreground hover:text-foreground"
                  }`}
              >
                {f === "ALL" ? "All Shops" : f === "DUE" ? "With Due" : f === "OVERDUE" ? "Overdue / Locked" : "Bounce Locked"}
              </button>
            ))}
          </div>
        )}
      </div>

      <KhataTablesPanel
        activeTab={activeTab}
        customers={filteredCustomers}
        suppliers={filteredSuppliers}
        pendingCollections={filteredPending}
        returnableAssets={filteredCrates}
        canPaySupplier={data.permissions.canVerifyOfficeFinance}
        onCollectCustomer={(c) => setCollectDrawer({ open: true, customerId: c.id })}
        onOpenCustomerStatement={(c) => setStatementTarget({ partyType: "CUSTOMER", partyId: c.id })}
        onPaySupplier={(s) => setPayDrawer({ open: true, supplierId: s.id })}
        onEditSupplier={(s) => setSupplierDrawer({ open: true, editing: s })}
        onToggleSupplierActive={handleToggleSupplier}
        onOpenSupplierStatement={(s) => setStatementTarget({ partyType: "SUPPLIER", partyId: s.id })}
      />

      <SupplierFormDrawer
        key={supplierDrawer.editing?.id ?? (supplierDrawer.open ? "new-sup" : "closed-sup")}
        open={supplierDrawer.open}
        editing={supplierDrawer.editing}
        busy={busy}
        onClose={() => setSupplierDrawer({ open: false, editing: null })}
        onSubmit={handleSaveSupplier}
      />

      <PartyStatementDrawer
        target={statementTarget}
        canLiftBounceLock={data.permissions.canLiftBounceLock}
        busy={busy}
        onClose={() => setStatementTarget(null)}
        onLiftBounceLock={handleLiftBounceLock}
        onCollectCustomer={(customerId) => {
          setStatementTarget(null);
          setCollectDrawer({ open: true, customerId });
        }}
      />

      {collectDrawer.open && (
        <RecordCollectionDrawer
          key={collectDrawer.customerId ?? "new"}
          open={collectDrawer.open}
          customers={data.customers}
          initialCustomerId={collectDrawer.customerId}
          canVerifyOfficeFinance={data.permissions.canVerifyOfficeFinance}
          busy={busy}
          onClose={() => setCollectDrawer({ open: false, customerId: null })}
          onSubmit={handleRecordCollection}
        />
      )}

      {payDrawer.open && (
        <SupplierPaymentDrawer
          key={payDrawer.supplierId ?? "new"}
          open={payDrawer.open}
          suppliers={data.suppliers}
          initialSupplierId={payDrawer.supplierId}
          busy={busy}
          onClose={() => setPayDrawer({ open: false, supplierId: null })}
          onSubmit={handleSupplierPayment}
        />
      )}
    </section>
  );
}
