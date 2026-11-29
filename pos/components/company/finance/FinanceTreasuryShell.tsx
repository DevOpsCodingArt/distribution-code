"use client";

import { useRef, useState, type ReactElement } from "react";
import { MobileKpiGrid, type MobileKpiItem } from "@/components/ui/MobileKpiGrid";
import { ScrollableTabStrip } from "@/components/ui/ScrollableTabStrip";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import type { FinanceWorkspacePayload, JournalLineViewDto, RoznamchaEntryDto } from "@/lib/company/finance/finance-types";
import { ChequeVaultPanel } from "./ChequeVaultPanel";
import { CoaAndJournalPanel } from "./CoaAndJournalPanel";
import { EodHandoverPanel } from "./EodHandoverPanel";
import { financeApi, formatRs, runFinanceAction } from "./finance-format";
import { JournalDetailDrawer } from "./JournalDetailDrawer";
import { RecordExpenseDrawer } from "./RecordExpenseDrawer";
import { RoznamchaAndExpensesTable } from "./RoznamchaAndExpensesTable";

type FinanceTabMode = "ROZNAMCHA" | "EXPENSES" | "PDC" | "EOD" | "COA";
type DateRangeMode = "TODAY" | "7D" | "MONTH" | "ALL";

function filterEntriesByRange(entries: RoznamchaEntryDto[], range: DateRangeMode): RoznamchaEntryDto[] {
  if (range === "ALL") return entries;
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  if (range === "TODAY") return entries.filter((e) => e.entryDate === todayIso);
  if (range === "MONTH") {
    const prefix = todayIso.slice(0, 7);
    return entries.filter((e) => e.entryDate.startsWith(prefix));
  }
  const cutoff = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
  return entries.filter((e) => e.entryDate >= cutoff);
}

function FinanceKpiStrip({
  data,
  onOpenPdc,
}: {
  data: FinanceWorkspacePayload;
  onOpenPdc: () => void;
}): ReactElement {
  const netNum = Number(data.kpis.todayNetFlowRs);
  return (
    <div className="hidden md:grid md:grid-cols-2 xl:grid-cols-4 gap-4">
      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Cash in Safe (1001)</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{formatRs(data.kpis.cashInSafeRs)}</p>
        <p className="mt-1 text-xs text-muted-foreground">Verified office drawer & vault cash</p>
      </div>
      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Bank & Wallet (1010)</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{formatRs(data.kpis.bankBalanceRs)}</p>
        <p className="mt-1 text-xs text-muted-foreground">Cleared bank, QR & card receipts</p>
      </div>
      <div className="rounded-2xl border border-border-subtle bg-card p-4 shadow-sm">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Today&apos;s Net Flow</p>
        <p className={`mt-1.5 font-mono text-xl font-bold ${netNum >= 0 ? "text-success" : "text-destructive"}`}>
          {formatRs(data.kpis.todayNetFlowRs)}
        </p>
        <p className="mt-1 font-mono text-xs text-muted-foreground">
          +{formatRs(data.kpis.todayCashInRs)} / -{formatRs(data.kpis.todayCashOutRs)}
        </p>
      </div>
      <button
        type="button"
        onClick={onOpenPdc}
        className="rounded-2xl border border-warning-border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wide text-warning">PDC Maturing (7 Days)</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-foreground">{formatRs(data.kpis.pdcMaturing7dRs)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{data.kpis.pdcMaturing7dCount} cheques ready for deposit</p>
      </button>
    </div>
  );
}

function FinanceTabPanel({
  activeTab,
  data,
  rangedEntries,
  expenseEntries,
  busy,
  onSelectEntry,
  onPdcTransition,
  onEodHandover,
  onManualJournal,
}: {
  activeTab: FinanceTabMode;
  data: FinanceWorkspacePayload;
  rangedEntries: RoznamchaEntryDto[];
  expenseEntries: RoznamchaEntryDto[];
  busy: boolean;
  onSelectEntry: (e: RoznamchaEntryDto) => void;
  onPdcTransition: (p: Record<string, unknown>) => Promise<{ ok: boolean }>;
  onEodHandover: (p: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onManualJournal: (p: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  if (activeTab === "ROZNAMCHA") {
    return <RoznamchaAndExpensesTable entries={rangedEntries} emptyTitle="No Roznamcha vouchers in this period" emptyNote="Collections, supplier payouts, expenses, and EOD handovers appear here automatically." onSelectEntry={onSelectEntry} />;
  }
  if (activeTab === "EXPENSES") {
    return <RoznamchaAndExpensesTable entries={expenseEntries} emptyTitle="No operational expenses in this period" emptyNote="Use + Record Expense to log fuel, loading labor, rent, or utilities." onSelectEntry={onSelectEntry} />;
  }
  if (activeTab === "PDC") {
    return <ChequeVaultPanel cheques={data.cheques} canWrite={data.permissions.canWriteFinance} busy={busy} onTransition={onPdcTransition} />;
  }
  if (activeTab === "EOD") {
    return <EodHandoverPanel staffPendingCash={data.staffPendingCash} staffPicker={data.staffPicker} handovers={data.eodHandovers} canWrite={data.permissions.canWriteFinance} busy={busy} onSubmitHandover={onEodHandover} />;
  }
  if (activeTab === "COA" && data.permissions.canViewCoaAndGl) {
    return <CoaAndJournalPanel coa={data.coa} trialBalance={data.trialBalance} canWrite={data.permissions.canWriteFinance} busy={busy} onPostManualJournal={onManualJournal} />;
  }
  return null;
}

function resolveInitialFinanceTab(
  initialTab: FinanceTabMode,
  canViewCoaAndGl: boolean
): { safeInitialTab: FinanceTabMode; initialQueryTab: FinanceTabMode; apiUrl: string } {
  const safeInitialTab: FinanceTabMode =
    initialTab === "COA" && !canViewCoaAndGl ? "ROZNAMCHA" : initialTab;
  const initialQueryTab = safeInitialTab === "EXPENSES" ? "ROZNAMCHA" : safeInitialTab;
  const apiUrl =
    initialQueryTab === "ROZNAMCHA"
      ? ROUTE_API_PREFETCH_MAP["/company/finance"]
      : `/api/company/finance?tab=${initialQueryTab}`;
  return { safeInitialTab, initialQueryTab, apiUrl };
}

export function FinanceTreasuryShell({
  initialData,
  initialTab = "ROZNAMCHA",
}: {
  initialData: FinanceWorkspacePayload;
  initialTab?: FinanceTabMode;
}): ReactElement {
  const { safeInitialTab, initialQueryTab, apiUrl } = resolveInitialFinanceTab(
    initialTab,
    initialData.permissions.canViewCoaAndGl
  );

  const { data, setData } = useWorkspaceQuery({ apiUrl, initialData });
  const [activeTab, setActiveTab] = useState<FinanceTabMode>(safeInitialTab);
  const [dateRange, setDateRange] = useState<DateRangeMode>("ALL");
  const [selectedJournal, setSelectedJournal] = useState<RoznamchaEntryDto | null>(null);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const loadedTabsRef = useRef<Record<string, boolean>>({
    ROZNAMCHA: initialQueryTab === "ROZNAMCHA",
    EXPENSES: initialQueryTab === "ROZNAMCHA",
    [safeInitialTab]: true,
  });

  function ensureFinanceTabLoaded(tab: FinanceTabMode): void {
    if (loadedTabsRef.current[tab]) return;
    loadedTabsRef.current[tab] = true;
    void financeApi<FinanceWorkspacePayload>(`/api/company/finance?tab=${tab}`)
      .then((slice) => {
        setData((prev) => ({
          ...prev,
          kpis: slice.kpis,
          tabCounts: slice.tabCounts ?? prev.tabCounts,
          cheques: tab === "PDC" ? slice.cheques : prev.cheques,
          eodHandovers: tab === "EOD" ? slice.eodHandovers : prev.eodHandovers,
          staffPendingCash: tab === "EOD" ? slice.staffPendingCash : prev.staffPendingCash,
          coa: tab === "COA" ? slice.coa : prev.coa,
          trialBalance: tab === "COA" ? slice.trialBalance : prev.trialBalance,
        }));
      })
      .catch(() => {
        loadedTabsRef.current[tab] = false;
      });
  }

  function handleSelectTab(tab: FinanceTabMode): void {
    setActiveTab(tab);
    ensureFinanceTabLoaded(tab);
  }

  function handleSelectJournal(entry: RoznamchaEntryDto): void {
    setSelectedJournal(entry);
    if (entry.lines.length === 0) {
      void financeApi<{ lines: JournalLineViewDto[] }>(`/api/company/finance?entryId=${encodeURIComponent(entry.id)}`)
        .then((res) => {
          const lines = res.lines ?? [];
          setSelectedJournal((cur) => (cur?.id === entry.id ? { ...cur, lines } : cur));
          setData((prev) => ({
            ...prev,
            roznamcha: prev.roznamcha.map((r) => (r.id === entry.id ? { ...r, lines } : r)),
          }));
        })
        .catch(() => { });
    }
  }

  async function refreshWorkspace(): Promise<void> {
    loadedTabsRef.current = { ROZNAMCHA: true, EXPENSES: true, PDC: true, EOD: true, COA: true };
    setData(await financeApi<FinanceWorkspacePayload>("/api/company/finance?tab=ALL"));
  }

  async function handleRecordExpense(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    const res = await runFinanceAction(setBusy, async () => {
      await financeApi<{ result: { journalEntryId: string } }>("/api/company/finance", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      await refreshWorkspace();
      return "Operational expense posted to Roznamcha.";
    });
    if (res.ok) setExpenseOpen(false);
    return res;
  }

  async function handlePdcTransition(payload: Record<string, unknown>): Promise<{ ok: boolean }> {
    return runFinanceAction(setBusy, async () => {
      const out = await financeApi<{ chequeId: string; status: string }>("/api/company/finance", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      await refreshWorkspace();
      return `Cheque updated to ${out.status.replaceAll("_", " ")}.`;
    });
  }

  async function handleEodHandover(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    return runFinanceAction(setBusy, async () => {
      const out = await financeApi<{ result: { handoverNumber: string; shortageRs: string } }>("/api/company/finance", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      await refreshWorkspace();
      return `Handover ${out.result.handoverNumber} verified (Shortage: ${formatRs(out.result.shortageRs)}).`;
    });
  }

  async function handleManualJournal(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    return runFinanceAction(setBusy, async () => {
      await financeApi<{ result: { journalEntryId: string } }>("/api/company/finance", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      await refreshWorkspace();
      return "Manual journal voucher posted to General Ledger.";
    });
  }

  async function handleVoidExpense(journalEntryId: string, reason: string): Promise<{ ok: boolean; error?: string }> {
    return runFinanceAction(setBusy, async () => {
      await financeApi<{ reversalJournalEntryId: string }>("/api/company/finance", {
        method: "PATCH",
        body: JSON.stringify({ kind: "VOID_EXPENSE", journalEntryId, reason: reason || undefined }),
      });
      await refreshWorkspace();
      return "Expense voided with balanced GL reversal.";
    });
  }

  const rangedEntries = filterEntriesByRange(data.roznamcha, dateRange);
  const expenseEntries = rangedEntries.filter((e) => e.sourceType === "ROUTE_OR_PETTY_EXPENSE");

  const tabs: Array<{ id: FinanceTabMode; label: string; count: number; visible: boolean }> = [
    { id: "ROZNAMCHA", label: "Daily Roznamcha", count: rangedEntries.length, visible: true },
    { id: "EXPENSES", label: "Expenses", count: expenseEntries.length, visible: true },
    { id: "PDC", label: "Cheque Vault", count: data.cheques.length || (data.tabCounts?.chequesCount ?? 0), visible: true },
    { id: "EOD", label: "EOD Handover", count: data.staffPendingCash.length || (data.tabCounts?.eodPendingStaffCount ?? 0), visible: true },
    { id: "COA", label: "COA & Trial Balance", count: data.coa.length || (data.tabCounts?.coaCount ?? 0), visible: data.permissions.canViewCoaAndGl },
  ];

  const netNum = Number(data.kpis.todayNetFlowRs);
  const mobileKpis: MobileKpiItem[] = [
    { id: "safe", label: "Cash in Safe", value: formatRs(data.kpis.cashInSafeRs), sub: "GL 1001" },
    { id: "bank", label: "Bank & Wallet", value: formatRs(data.kpis.bankBalanceRs), sub: "GL 1010" },
    { id: "net", label: "Today Net Flow", value: formatRs(data.kpis.todayNetFlowRs), sub: `+${formatRs(data.kpis.todayCashInRs)}`, valueClass: netNum >= 0 ? "text-success" : "text-destructive" },
    { id: "pdc", label: "PDC (7 Days)", value: formatRs(data.kpis.pdcMaturing7dRs), sub: `${data.kpis.pdcMaturing7dCount} cheques`, valueClass: "text-warning", borderClass: "border-warning-border", onClick: () => handleSelectTab("PDC") },
  ];

  return (
    <section className="space-y-3.5 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">Finance &amp; Treasury</h1>
          <span className="hidden md:inline-block rounded-full bg-card-subtle px-3 py-1 text-xs font-semibold text-muted-foreground">F9</span>
        </div>

        {data.permissions.canWriteFinance && (
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => handleSelectTab("EOD")} className="min-h-11 md:min-h-0 rounded-xl md:rounded-full border border-border bg-card px-3.5 md:px-4 py-2 text-xs font-semibold text-foreground shadow-xs hover:bg-card-subtle">
              + EOD
            </button>
            <button type="button" onClick={() => setExpenseOpen(true)} className="min-h-11 md:min-h-0 rounded-xl md:rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover">
              + Expense
            </button>
          </div>
        )}
      </div>

      <MobileKpiGrid items={mobileKpis} />
      <FinanceKpiStrip data={data} onOpenPdc={() => handleSelectTab("PDC")} />

      <div className="space-y-2.5">
        <ScrollableTabStrip tabs={tabs} activeId={activeTab} onSelect={handleSelectTab} onHover={ensureFinanceTabLoaded} ariaLabel="Finance views" />
        {(activeTab === "ROZNAMCHA" || activeTab === "EXPENSES") && (
          <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs font-semibold no-scrollbar">
            {(["TODAY", "7D", "MONTH", "ALL"] as const).map((r) => (
              <button key={r} type="button" onClick={() => setDateRange(r)} className={`min-h-11 md:min-h-8 shrink-0 rounded-full border px-3.5 py-1 transition-colors ${dateRange === r ? "border-primary bg-primary-subtle text-primary" : "border-border-subtle bg-card text-muted-foreground hover:text-foreground"}`}>
                {r === "TODAY" ? "Today" : r === "7D" ? "7 Days" : r === "MONTH" ? "This Month" : "All Dates"}
              </button>
            ))}
          </div>
        )}
      </div>

      <FinanceTabPanel activeTab={activeTab} data={data} rangedEntries={rangedEntries} expenseEntries={expenseEntries} busy={busy} onSelectEntry={handleSelectJournal} onPdcTransition={handlePdcTransition} onEodHandover={handleEodHandover} onManualJournal={handleManualJournal} />
      <JournalDetailDrawer entry={selectedJournal} canWriteFinance={data.permissions.canWriteFinance} busy={busy} onClose={() => setSelectedJournal(null)} onVoidExpense={handleVoidExpense} />
      {expenseOpen && <RecordExpenseDrawer open={expenseOpen} staffPicker={data.staffPicker} busy={busy} onClose={() => setExpenseOpen(false)} onSubmit={handleRecordExpense} />}
    </section>
  );
}
