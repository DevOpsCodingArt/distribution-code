import { and, asc, desc, eq, gt, inArray } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { globalUsers } from "@/db/schema/01-tenant-and-network";
import { products } from "@/db/schema/03-catalog-uom-pricing";
import { suppliers } from "@/db/schema/05-supplier-procurement-grn";
import { customers, salesInvoices } from "@/db/schema/06-customer-schemes-sales";
import {
  chartOfAccounts,
  journalEntries,
  journalLines,
  paymentCollections,
  postDatedChequeVault,
  returnableAssetLedgers,
} from "@/db/schema/08-finance-roznamcha-gl";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, toCents } from "@/lib/core-engine/money";
import {
  FinanceDomainError,
  type CustomerKhataRowDto,
  type KhataStatementLineDto,
  type KhataWorkspacePayload,
  type PartyStatementPayload,
  type ReturnableAssetRowDto,
  type SupplierKhataRowDto,
} from "./finance-types";
import { assertKhataAccess } from "./finance-route-helpers";

const BI_ZERO = BigInt(0);
const DAY_MS = 86_400_000;

export async function getKhataWorkspaceData(session: HydratedSessionPayload): Promise<KhataWorkspacePayload> {
  assertKhataAccess(session);
  const canVerifyOfficeFinance =
    session.permissions.includes("finance.roznamcha") || session.permissions.includes("rbac.manage_users");
  const canViewPayables =
    canVerifyOfficeFinance || session.permissions.includes("pricing.view_cost");
  const canLiftBounceLock = canVerifyOfficeFinance;

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [custRows, suppRows, invRows, pdcRows, pendingRows, retRows, prodRows, userRows] = await Promise.all([
      tx.select().from(customers).where(eq(customers.tenantId, session.activeTenantId)).orderBy(desc(customers.currentOutstandingBalance), asc(customers.shopOrBuyerName)),
      canViewPayables
        ? tx.select().from(suppliers).where(eq(suppliers.tenantId, session.activeTenantId)).orderBy(desc(suppliers.currentPayableBalance), asc(suppliers.supplierName))
        : Promise.resolve([]),
      tx.select({ id: salesInvoices.id, customerId: salesInvoices.customerId, invoiceDate: salesInvoices.invoiceDate, balanceDueOnKhata: salesInvoices.balanceDueOnKhata }).from(salesInvoices).where(and(eq(salesInvoices.tenantId, session.activeTenantId), gt(salesInvoices.balanceDueOnKhata, "0.00"))),
      tx.select({ customerId: postDatedChequeVault.customerId, chequeAmount: postDatedChequeVault.chequeAmount, status: postDatedChequeVault.status }).from(postDatedChequeVault).where(and(eq(postDatedChequeVault.tenantId, session.activeTenantId), inArray(postDatedChequeVault.status, ["COLLECTED_IN_FIELD", "IN_CASHIER_SAFE", "DEPOSITED_IN_BANK"]))),
      tx.select().from(paymentCollections).where(and(eq(paymentCollections.tenantId, session.activeTenantId), eq(paymentCollections.verificationStatus, "PROVISIONAL_COLLECTED_IN_FIELD"))).orderBy(desc(paymentCollections.collectedAt)).limit(100),
      tx.select().from(returnableAssetLedgers).where(eq(returnableAssetLedgers.tenantId, session.activeTenantId)),
      tx.select({ id: products.id, skuCode: products.skuCode, productName: products.productName }).from(products).where(eq(products.tenantId, session.activeTenantId)),
      tx.select({ id: globalUsers.id, fullName: globalUsers.fullName }).from(globalUsers),
    ]);

    const custMap = new Map(custRows.map((c) => [c.id, c]));
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const userMap = new Map(userRows.map((u) => [u.id, u.fullName]));

    const pdcByCust = new Map<string, bigint>();
    for (const p of pdcRows) {
      pdcByCust.set(p.customerId, (pdcByCust.get(p.customerId) ?? BI_ZERO) + toCents(p.chequeAmount));
    }

    const todayMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    const openBillsByCust = new Map<string, { open: number; overdue: number }>();
    for (const inv of invRows) {
      const cust = custMap.get(inv.customerId);
      const agingDays = cust?.creditAgingLimitDays ?? 15;
      const invMs = Date.parse(`${inv.invoiceDate}T00:00:00Z`);
      const isOverdue = Number.isFinite(invMs) && Math.floor((todayMs - invMs) / DAY_MS) > agingDays;
      const cur = openBillsByCust.get(inv.customerId) ?? { open: 0, overdue: 0 };
      cur.open += 1;
      if (isOverdue) cur.overdue += 1;
      openBillsByCust.set(inv.customerId, cur);
    }

    let totalArCents = BI_ZERO;
    let overdueOrLockedCount = 0;
    let overdueOrLockedCents = BI_ZERO;

    const customerDtos: CustomerKhataRowDto[] = custRows.map((c) => {
      const balCents = toCents(c.currentOutstandingBalance);
      const limitCents = toCents(c.creditLimitAmount);
      const billStats = openBillsByCust.get(c.id) ?? { open: 0, overdue: 0 };
      if (balCents > BI_ZERO) totalArCents += balCents;
      const isFlagged = c.hasChequeBounceLock || billStats.overdue > 0 || (c.allowCreditBilling && limitCents > BI_ZERO && balCents > limitCents);
      if (isFlagged) {
        overdueOrLockedCount += 1;
        if (balCents > BI_ZERO) overdueOrLockedCents += balCents;
      }
      return {
        id: c.id,
        customerCode: c.customerCode,
        shopOrBuyerName: c.shopOrBuyerName,
        phone: c.phone,
        whatsappPhone: c.whatsappPhone,
        buyerTier: c.buyerTier,
        allowCreditBilling: c.allowCreditBilling,
        allowChequePayment: c.allowChequePayment,
        creditLimitAmount: c.creditLimitAmount,
        creditAgingLimitDays: c.creditAgingLimitDays,
        currentOutstandingBalance: c.currentOutstandingBalance,
        pendingPdcAmount: fromCents(pdcByCust.get(c.id) ?? BI_ZERO),
        openUnpaidBillsCount: billStats.open,
        overdueBillsCount: billStats.overdue,
        hasChequeBounceLock: c.hasChequeBounceLock,
        isVerifiedActive: c.isVerifiedActive,
      };
    });

    let totalApCents = BI_ZERO;
    const supplierDtos: SupplierKhataRowDto[] = suppRows.map((s) => {
      const pCents = toCents(s.currentPayableBalance);
      if (pCents > BI_ZERO) totalApCents += pCents;
      return {
        id: s.id,
        supplierCode: s.supplierCode,
        supplierName: s.supplierName,
        contactPerson: s.contactPerson,
        phone: s.phone,
        creditDaysTerm: s.creditDaysTerm,
        creditLimitGrantedBySupplier: s.creditLimitGrantedBySupplier,
        currentPayableBalance: s.currentPayableBalance,
        isActive: s.isActive,
      };
    });

    const pendingCents = pendingRows.reduce((acc, r) => acc + toCents(r.amountCollected), BI_ZERO);
    const pendingDtos = pendingRows.map((r) => {
      const cust = custMap.get(r.customerId);
      return {
        id: r.id,
        provisionalReceiptNumber: r.provisionalReceiptNumber,
        customerId: r.customerId,
        customerName: cust?.shopOrBuyerName ?? "Customer",
        customerCode: cust?.customerCode ?? "",
        collectedByUserId: r.collectedByUserId,
        collectedByName: userMap.get(r.collectedByUserId) ?? "Field Staff",
        paymentMode: r.paymentMode,
        amountCollected: r.amountCollected,
        bankReferenceOrTxnId: r.bankReferenceOrTxnId,
        verificationStatus: r.verificationStatus,
        collectedAt: r.collectedAt.toISOString(),
      };
    });

    const returnableDtos: ReturnableAssetRowDto[] = retRows.map((r) => {
      const cust = custMap.get(r.customerId);
      const prod = prodMap.get(r.returnableProductId);
      return {
        id: r.id,
        customerId: r.customerId,
        customerName: cust?.shopOrBuyerName ?? "Customer",
        customerCode: cust?.customerCode ?? "",
        productId: r.returnableProductId,
        productName: prod?.productName ?? "Returnable Asset",
        skuCode: prod?.skuCode ?? "",
        totalQtyIssued: r.totalQtyIssued,
        totalQtyReturned: r.totalQtyReturned,
        runningUnreturnedBalance: r.runningUnreturnedBalance,
        securityDepositHeldRs: r.securityDepositHeldRs,
        updatedAt: r.updatedAt.toISOString(),
      };
    });

    return {
      permissions: { canVerifyOfficeFinance, canViewPayables, canLiftBounceLock },
      kpis: {
        totalReceivablesRs: fromCents(totalArCents),
        totalPayablesRs: canViewPayables ? fromCents(totalApCents) : null,
        overdueOrLockedCount,
        overdueOrLockedRs: fromCents(overdueOrLockedCents),
        pendingFieldCollectionsCount: pendingDtos.length,
        pendingFieldCollectionsRs: fromCents(pendingCents),
      },
      customers: customerDtos,
      suppliers: supplierDtos,
      pendingCollections: pendingDtos,
      returnableAssets: returnableDtos,
    };
  });
}

export async function getPartyStatement(
  session: HydratedSessionPayload,
  partyType: "CUSTOMER" | "SUPPLIER",
  partyId: string
): Promise<PartyStatementPayload> {
  assertKhataAccess(session);
  const canViewPayables =
    session.permissions.includes("finance.roznamcha") ||
    session.permissions.includes("pricing.view_cost") ||
    session.permissions.includes("rbac.manage_users");
  if (partyType === "SUPPLIER" && !canViewPayables) {
    throw new FinanceDomainError("FORBIDDEN", "Missing supplier payables permission.", 403);
  }

  return withTenantContext(session.activeTenantId, async (tx) => {
    const [coaRows] = await Promise.all([
      tx.select({ id: chartOfAccounts.id, code: chartOfAccounts.accountCode }).from(chartOfAccounts).where(eq(chartOfAccounts.tenantId, session.activeTenantId)),
    ]);
    const coaCodeMap = new Map(coaRows.map((c) => [c.id, c.code]));

    if (partyType === "CUSTOMER") {
      const [cust] = await tx.select().from(customers).where(and(eq(customers.id, partyId), eq(customers.tenantId, session.activeTenantId))).limit(1);
      if (!cust) throw new FinanceDomainError("NOT_FOUND", "Customer not found.", 404);

      const [lineRows, invRows, pdcRows, retRows, prodRows] = await Promise.all([
        tx
          .select({
            lineId: journalLines.id,
            glAccountId: journalLines.glAccountId,
            debitAmount: journalLines.debitAmount,
            creditAmount: journalLines.creditAmount,
            lineNarration: journalLines.lineNarration,
            entryDate: journalEntries.entryDate,
            voucherNumber: journalEntries.voucherNumber,
            sourceType: journalEntries.sourceType,
            summaryNarration: journalEntries.roznamchaSummaryNarration,
          })
          .from(journalLines)
          .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id))
          .where(and(eq(journalLines.tenantId, session.activeTenantId), eq(journalLines.partyCustomerId, cust.id)))
          .orderBy(asc(journalEntries.entryDate), asc(journalEntries.createdAt))
          .limit(200),
        tx.select({ id: salesInvoices.id, invoiceNumber: salesInvoices.invoiceNumber, invoiceDate: salesInvoices.invoiceDate, netPayableAmount: salesInvoices.netPayableAmount, balanceDueOnKhata: salesInvoices.balanceDueOnKhata }).from(salesInvoices).where(and(eq(salesInvoices.tenantId, session.activeTenantId), eq(salesInvoices.customerId, cust.id), gt(salesInvoices.balanceDueOnKhata, "0.00"))).orderBy(asc(salesInvoices.invoiceDate)),
        tx.select({ id: postDatedChequeVault.id, chequeNumber: postDatedChequeVault.chequeNumber, bankName: postDatedChequeVault.bankName, chequeAmount: postDatedChequeVault.chequeAmount, chequeMaturityDate: postDatedChequeVault.chequeMaturityDate, status: postDatedChequeVault.status }).from(postDatedChequeVault).where(and(eq(postDatedChequeVault.tenantId, session.activeTenantId), eq(postDatedChequeVault.customerId, cust.id))).orderBy(desc(postDatedChequeVault.chequeMaturityDate)).limit(25),
        tx.select().from(returnableAssetLedgers).where(and(eq(returnableAssetLedgers.tenantId, session.activeTenantId), eq(returnableAssetLedgers.customerId, cust.id))),
        tx.select({ id: products.id, skuCode: products.skuCode, productName: products.productName }).from(products).where(eq(products.tenantId, session.activeTenantId)),
      ]);

      const prodMap = new Map(prodRows.map((p) => [p.id, p]));
      let runningCents = BI_ZERO;
      const lines: KhataStatementLineDto[] = lineRows.map((l) => {
        runningCents += toCents(l.debitAmount) - toCents(l.creditAmount);
        return {
          lineId: l.lineId,
          entryDate: l.entryDate,
          voucherNumber: l.voucherNumber,
          sourceType: l.sourceType,
          narration: l.lineNarration || l.summaryNarration,
          accountCode: coaCodeMap.get(l.glAccountId) ?? "1200",
          debitRs: l.debitAmount,
          creditRs: l.creditAmount,
          runningBalanceRs: fromCents(runningCents),
        };
      });

      return {
        partyType: "CUSTOMER",
        partyId: cust.id,
        partyCode: cust.customerCode,
        partyName: cust.shopOrBuyerName,
        phone: cust.phone,
        creditLimitRs: cust.creditLimitAmount,
        currentBalanceRs: cust.currentOutstandingBalance,
        hasChequeBounceLock: cust.hasChequeBounceLock,
        lines: lines.reverse(),
        openInvoices: invRows,
        activeCheques: pdcRows,
        returnableAssets: retRows.map((r) => ({
          id: r.id,
          customerId: cust.id,
          customerName: cust.shopOrBuyerName,
          customerCode: cust.customerCode,
          productId: r.returnableProductId,
          productName: prodMap.get(r.returnableProductId)?.productName ?? "Asset",
          skuCode: prodMap.get(r.returnableProductId)?.skuCode ?? "",
          totalQtyIssued: r.totalQtyIssued,
          totalQtyReturned: r.totalQtyReturned,
          runningUnreturnedBalance: r.runningUnreturnedBalance,
          securityDepositHeldRs: r.securityDepositHeldRs,
          updatedAt: r.updatedAt.toISOString(),
        })),
      };
    }

    const [supp] = await tx.select().from(suppliers).where(and(eq(suppliers.id, partyId), eq(suppliers.tenantId, session.activeTenantId))).limit(1);
    if (!supp) throw new FinanceDomainError("NOT_FOUND", "Supplier not found.", 404);

    const lineRows = await tx
      .select({
        lineId: journalLines.id,
        glAccountId: journalLines.glAccountId,
        debitAmount: journalLines.debitAmount,
        creditAmount: journalLines.creditAmount,
        lineNarration: journalLines.lineNarration,
        entryDate: journalEntries.entryDate,
        voucherNumber: journalEntries.voucherNumber,
        sourceType: journalEntries.sourceType,
        summaryNarration: journalEntries.roznamchaSummaryNarration,
      })
      .from(journalLines)
      .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id))
      .where(and(eq(journalLines.tenantId, session.activeTenantId), eq(journalLines.partySupplierId, supp.id)))
      .orderBy(asc(journalEntries.entryDate), asc(journalEntries.createdAt))
      .limit(200);

    let runningCents = BI_ZERO;
    const lines: KhataStatementLineDto[] = lineRows.map((l) => {
      runningCents += toCents(l.creditAmount) - toCents(l.debitAmount);
      return {
        lineId: l.lineId,
        entryDate: l.entryDate,
        voucherNumber: l.voucherNumber,
        sourceType: l.sourceType,
        narration: l.lineNarration || l.summaryNarration,
        accountCode: coaCodeMap.get(l.glAccountId) ?? "2001",
        debitRs: l.debitAmount,
        creditRs: l.creditAmount,
        runningBalanceRs: fromCents(runningCents),
      };
    });

    return {
      partyType: "SUPPLIER",
      partyId: supp.id,
      partyCode: supp.supplierCode,
      partyName: supp.supplierName,
      phone: supp.phone,
      creditLimitRs: supp.creditLimitGrantedBySupplier,
      currentBalanceRs: supp.currentPayableBalance,
      hasChequeBounceLock: false,
      lines: lines.reverse(),
      openInvoices: [],
      activeCheques: [],
      returnableAssets: [],
    };
  });
}
