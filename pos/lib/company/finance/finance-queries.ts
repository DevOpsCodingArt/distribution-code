import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { withTenantContext, withTenantRead } from "@/db";
import { globalUsers, tenantMemberships } from "@/db/schema/01-tenant-and-network";
import { suppliers } from "@/db/schema/05-supplier-procurement-grn";
import { customers } from "@/db/schema/06-customer-schemes-sales";
import {
  chartOfAccounts,
  journalEntries,
  journalLines,
  paymentCollections,
  postDatedChequeVault,
  salesmanEodHandovers,
} from "@/db/schema/08-finance-roznamcha-gl";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { ensureSystemControlAccountsInTx, SYSTEM_GL_CODES } from "@/lib/core-engine/gl-engine";
import { fromCents, toCents } from "@/lib/core-engine/money";
import type {
  ChequeVaultRowDto,
  CoaAccountDto,
  EodHandoverRowDto,
  FinanceWorkspacePayload,
  JournalLineViewDto,
  RoznamchaEntryDto,
  StaffPendingCashDto,
} from "./finance-types";
import { assertFinanceView } from "./finance-route-helpers";

const BI_ZERO = BigInt(0);
const DAY_MS = 86_400_000;
const seededCoaTenants = new Set<string>();

export async function getFinanceWorkspaceData(session: HydratedSessionPayload): Promise<FinanceWorkspacePayload> {
  assertFinanceView(session);
  const canWriteFinance =
    session.permissions.includes("finance.roznamcha") || session.permissions.includes("rbac.manage_users");
  const canViewCoaAndGl =
    session.permissions.includes("pricing.view_cost") || session.permissions.includes("rbac.manage_users");

  if (!seededCoaTenants.has(session.activeTenantId)) {
    await withTenantContext(session.activeTenantId, async (tx) => {
      await ensureSystemControlAccountsInTx(tx, session.activeTenantId, [
        SYSTEM_GL_CODES.CASH_ON_HAND,
        SYSTEM_GL_CODES.BANK_MAIN,
        SYSTEM_GL_CODES.ACCOUNTS_RECEIVABLE,
        SYSTEM_GL_CODES.SUPPLIER_AP,
      ]);
    });
    seededCoaTenants.add(session.activeTenantId);
  }

  return withTenantRead(session.activeTenantId, async (rx) => {
    const [coaRows, entryRows, pdcRows, handoverRows, pendingCashRows, memberRows] = await Promise.all([
      rx.select().from(chartOfAccounts).where(eq(chartOfAccounts.tenantId, session.activeTenantId)).orderBy(asc(chartOfAccounts.accountCode)),
      rx.select().from(journalEntries).where(eq(journalEntries.tenantId, session.activeTenantId)).orderBy(desc(journalEntries.entryDate), desc(journalEntries.createdAt)).limit(150),
      rx.select().from(postDatedChequeVault).where(eq(postDatedChequeVault.tenantId, session.activeTenantId)).orderBy(asc(postDatedChequeVault.chequeMaturityDate)).limit(150),
      rx.select().from(salesmanEodHandovers).where(eq(salesmanEodHandovers.tenantId, session.activeTenantId)).orderBy(desc(salesmanEodHandovers.verifiedAt)).limit(60),
      rx
        .select({ collectedByUserId: paymentCollections.collectedByUserId, amountCollected: paymentCollections.amountCollected })
        .from(paymentCollections)
        .where(
          and(
            eq(paymentCollections.tenantId, session.activeTenantId),
            eq(paymentCollections.paymentMode, "CASH"),
            eq(paymentCollections.verificationStatus, "PROVISIONAL_COLLECTED_IN_FIELD"),
            isNull(paymentCollections.eodHandoverId)
          )
        ),
      rx
        .select({ id: globalUsers.id, fullName: globalUsers.fullName })
        .from(tenantMemberships)
        .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
        .where(and(eq(tenantMemberships.tenantId, session.activeTenantId), eq(tenantMemberships.isActive, true)))
        .orderBy(asc(globalUsers.fullName)),
    ]);

    const entryIds = entryRows.map((e) => e.id);
    const lineRows =
      entryIds.length > 0
        ? await rx.select().from(journalLines).where(and(eq(journalLines.tenantId, session.activeTenantId), inArray(journalLines.journalEntryId, entryIds)))
        : [];

    const refCustIds = [...new Set([...pdcRows.map((p) => p.customerId), ...lineRows.map((l) => l.partyCustomerId).filter((id): id is string => Boolean(id))])];
    const refSuppIds = [...new Set(lineRows.map((l) => l.partySupplierId).filter((id): id is string => Boolean(id)))];

    const [custRows, suppRows] = await Promise.all([
      refCustIds.length > 0
        ? rx
            .select({ id: customers.id, customerCode: customers.customerCode, shopOrBuyerName: customers.shopOrBuyerName })
            .from(customers)
            .where(and(eq(customers.tenantId, session.activeTenantId), inArray(customers.id, refCustIds)))
        : Promise.resolve([]),
      refSuppIds.length > 0
        ? rx
            .select({ id: suppliers.id, supplierName: suppliers.supplierName })
            .from(suppliers)
            .where(and(eq(suppliers.tenantId, session.activeTenantId), inArray(suppliers.id, refSuppIds)))
        : Promise.resolve([]),
    ]);

    const coaById = new Map(coaRows.map((c) => [c.id, c]));
    const coaByCode = new Map(coaRows.map((c) => [c.accountCode, c]));
    const custMap = new Map(custRows.map((c) => [c.id, c]));
    const suppMap = new Map(suppRows.map((s) => [s.id, s.supplierName]));
    const staffMap = new Map(memberRows.map((m) => [m.id, m.fullName]));

    const linesByEntry = new Map<string, JournalLineViewDto[]>();
    for (const l of lineRows) {
      const acct = coaById.get(l.glAccountId);
      const partyLabel = l.partyCustomerId
        ? (custMap.get(l.partyCustomerId)?.shopOrBuyerName ?? "Customer")
        : l.partySupplierId
          ? (suppMap.get(l.partySupplierId) ?? "Supplier")
          : l.partyStaffUserId
            ? (staffMap.get(l.partyStaffUserId) ?? "Staff")
            : null;
      const list = linesByEntry.get(l.journalEntryId) ?? [];
      list.push({
        id: l.id,
        accountCode: acct?.accountCode ?? "—",
        accountName: acct?.accountName ?? "Account",
        debitAmount: l.debitAmount,
        creditAmount: l.creditAmount,
        lineNarration: l.lineNarration,
        partyLabel,
      });
      linesByEntry.set(l.journalEntryId, list);
    }

    const todayYmd = new Date().toISOString().slice(0, 10);
    const todayMs = Date.parse(`${todayYmd}T00:00:00Z`);
    let todayInCents = BI_ZERO;
    let todayOutCents = BI_ZERO;

    const roznamcha: RoznamchaEntryDto[] = entryRows.map((e) => {
      if (e.entryDate === todayYmd) {
        todayInCents += toCents(e.roznamchaCashInRs);
        todayOutCents += toCents(e.roznamchaCashOutRs);
      }
      return {
        id: e.id,
        voucherNumber: e.voucherNumber,
        entryDate: e.entryDate,
        sourceType: e.sourceType,
        narration: e.roznamchaSummaryNarration,
        cashInRs: e.roznamchaCashInRs,
        cashOutRs: e.roznamchaCashOutRs,
        isAutoGenerated: e.isAutoGeneratedByEngine,
        createdByName: e.createdByUserId ? (staffMap.get(e.createdByUserId) ?? "System") : "System",
        createdAt: e.createdAt.toISOString(),
        lines: linesByEntry.get(e.id) ?? [],
      };
    });

    let pdc7dCount = 0;
    let pdc7dCents = BI_ZERO;
    const cheques: ChequeVaultRowDto[] = pdcRows.map((p) => {
      const cust = custMap.get(p.customerId);
      const matMs = Date.parse(`${p.chequeMaturityDate}T00:00:00Z`);
      const daysUntilMaturity = Number.isFinite(matMs) ? Math.floor((matMs - todayMs) / DAY_MS) : 0;
      const activePdc = p.status === "COLLECTED_IN_FIELD" || p.status === "IN_CASHIER_SAFE" || p.status === "DEPOSITED_IN_BANK";
      if (activePdc && daysUntilMaturity <= 7) {
        pdc7dCount += 1;
        pdc7dCents += toCents(p.chequeAmount);
      }
      return {
        id: p.id,
        collectionId: p.collectionId,
        customerId: p.customerId,
        customerName: cust?.shopOrBuyerName ?? "Customer",
        customerCode: cust?.customerCode ?? "",
        bankName: p.bankName,
        branchName: p.branchName,
        chequeNumber: p.chequeNumber,
        chequeAmount: p.chequeAmount,
        chequeMaturityDate: p.chequeMaturityDate,
        daysUntilMaturity,
        chequePhotoUrl: p.chequePhotoUrl,
        status: p.status,
        bouncePenaltyChargedRs: p.bouncePenaltyChargedRs,
        bounceReason: p.bounceReason,
        createdAt: p.createdAt.toISOString(),
      };
    });

    const pendingByStaff = new Map<string, { count: number; cents: bigint }>();
    for (const r of pendingCashRows) {
      const cur = pendingByStaff.get(r.collectedByUserId) ?? { count: 0, cents: BI_ZERO };
      cur.count += 1;
      cur.cents += toCents(r.amountCollected);
      pendingByStaff.set(r.collectedByUserId, cur);
    }
    const staffPendingCash: StaffPendingCashDto[] = Array.from(pendingByStaff.entries()).map(([userId, stat]) => ({
      userId,
      fullName: staffMap.get(userId) ?? "Field Staff",
      pendingCount: stat.count,
      expectedCashRs: fromCents(stat.cents),
    }));

    const eodHandovers: EodHandoverRowDto[] = handoverRows.map((h) => ({
      id: h.id,
      handoverNumber: h.handoverNumber,
      routeDate: h.routeDate,
      fieldStaffUserId: h.fieldStaffUserId,
      fieldStaffName: staffMap.get(h.fieldStaffUserId) ?? "Field Staff",
      verifiedByName: staffMap.get(h.verifiedByCashierUserId) ?? "Cashier",
      systemExpectedCash: h.systemExpectedCash,
      physicalCashHandedOver: h.physicalCashHandedOver,
      shortagePostedToStaffLedger: h.shortagePostedToStaffLedger,
      denominations: h.currencyDenominationBreakdown,
      verifiedAt: h.verifiedAt.toISOString(),
    }));

    let trialBalance: FinanceWorkspacePayload["trialBalance"] = null;
    const coa: CoaAccountDto[] = [];
    if (canViewCoaAndGl) {
      let totalDr = BI_ZERO;
      let totalCr = BI_ZERO;
      for (const a of coaRows) {
        const bal = toCents(a.currentBalance);
        const isDebitNormal = a.accountCategory === "ASSET" || a.accountCategory === "COST_OF_GOODS_SOLD" || a.accountCategory === "EXPENSE";
        if (isDebitNormal) {
          if (bal >= BI_ZERO) totalDr += bal;
          else totalCr += -bal;
        } else if (bal >= BI_ZERO) {
          totalCr += bal;
        } else {
          totalDr += -bal;
        }
        coa.push({
          id: a.id,
          accountCode: a.accountCode,
          accountName: a.accountName,
          accountCategory: a.accountCategory,
          currentBalance: a.currentBalance,
          isSystemControlAccount: a.isSystemControlAccount,
          isActive: a.isActive,
        });
      }
      trialBalance = {
        totalDebitsRs: fromCents(totalDr),
        totalCreditsRs: fromCents(totalCr),
        isBalanced: totalDr === totalCr,
      };
    }

    const uniqueStaff = Array.from(new Map(memberRows.map((m) => [m.id, m])).values());

    return {
      permissions: { canWriteFinance, canViewCoaAndGl },
      kpis: {
        cashInSafeRs: coaByCode.get(SYSTEM_GL_CODES.CASH_ON_HAND)?.currentBalance ?? "0.00",
        bankBalanceRs: coaByCode.get(SYSTEM_GL_CODES.BANK_MAIN)?.currentBalance ?? "0.00",
        todayCashInRs: fromCents(todayInCents),
        todayCashOutRs: fromCents(todayOutCents),
        todayNetFlowRs: fromCents(todayInCents - todayOutCents),
        pdcMaturing7dCount: pdc7dCount,
        pdcMaturing7dRs: fromCents(pdc7dCents),
      },
      roznamcha,
      cheques,
      eodHandovers,
      staffPendingCash,
      staffPicker: uniqueStaff,
      coa,
      trialBalance,
    };
  });
}
