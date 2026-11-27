import { and, asc, desc, eq, gt, inArray } from "drizzle-orm";
import { withTenantRead } from "@/db";
import { products } from "@/db/schema/03-catalog-uom-pricing";
import { suppliers } from "@/db/schema/05-supplier-procurement-grn";
import { customers, salesInvoices } from "@/db/schema/06-customer-schemes-sales";
import {
  chartOfAccounts,
  journalEntries,
  journalLines,
  postDatedChequeVault,
  returnableAssetLedgers,
} from "@/db/schema/08-finance-roznamcha-gl";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, toCents } from "@/lib/core-engine/money";
import {
  FinanceDomainError,
  type KhataStatementLineDto,
  type PartyStatementPayload,
} from "./finance-types";
import { assertKhataAccess } from "./finance-route-helpers";

const BI_ZERO = BigInt(0);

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

  return withTenantRead(session.activeTenantId, async (rx) => {
    if (partyType === "CUSTOMER") {
      const [[cust], coaRows, lineRows, invRows, pdcRows, retRows] = await Promise.all([
        rx.select().from(customers).where(and(eq(customers.id, partyId), eq(customers.tenantId, session.activeTenantId))).limit(1),
        rx.select({ id: chartOfAccounts.id, code: chartOfAccounts.accountCode }).from(chartOfAccounts).where(eq(chartOfAccounts.tenantId, session.activeTenantId)),
        rx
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
          .where(and(eq(journalLines.tenantId, session.activeTenantId), eq(journalLines.partyCustomerId, partyId)))
          .orderBy(asc(journalEntries.entryDate), asc(journalEntries.createdAt))
          .limit(200),
        rx
          .select({
            id: salesInvoices.id,
            invoiceNumber: salesInvoices.invoiceNumber,
            invoiceDate: salesInvoices.invoiceDate,
            netPayableAmount: salesInvoices.netPayableAmount,
            balanceDueOnKhata: salesInvoices.balanceDueOnKhata,
          })
          .from(salesInvoices)
          .where(and(eq(salesInvoices.tenantId, session.activeTenantId), eq(salesInvoices.customerId, partyId), gt(salesInvoices.balanceDueOnKhata, "0.00")))
          .orderBy(asc(salesInvoices.invoiceDate)),
        rx
          .select({
            id: postDatedChequeVault.id,
            chequeNumber: postDatedChequeVault.chequeNumber,
            bankName: postDatedChequeVault.bankName,
            chequeAmount: postDatedChequeVault.chequeAmount,
            chequeMaturityDate: postDatedChequeVault.chequeMaturityDate,
            status: postDatedChequeVault.status,
          })
          .from(postDatedChequeVault)
          .where(and(eq(postDatedChequeVault.tenantId, session.activeTenantId), eq(postDatedChequeVault.customerId, partyId)))
          .orderBy(desc(postDatedChequeVault.chequeMaturityDate))
          .limit(25),
        rx.select().from(returnableAssetLedgers).where(and(eq(returnableAssetLedgers.tenantId, session.activeTenantId), eq(returnableAssetLedgers.customerId, partyId))),
      ]);

      if (!cust) throw new FinanceDomainError("NOT_FOUND", "Customer not found.", 404);
      const coaCodeMap = new Map(coaRows.map((c) => [c.id, c.code]));
      const retIds = [...new Set(retRows.map((r) => r.returnableProductId))];
      const prodRows = retIds.length
        ? await rx
            .select({ id: products.id, skuCode: products.skuCode, productName: products.productName })
            .from(products)
            .where(and(eq(products.tenantId, session.activeTenantId), inArray(products.id, retIds)))
        : [];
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

    const [[supp], coaRows, lineRows] = await Promise.all([
      rx.select().from(suppliers).where(and(eq(suppliers.id, partyId), eq(suppliers.tenantId, session.activeTenantId))).limit(1),
      rx.select({ id: chartOfAccounts.id, code: chartOfAccounts.accountCode }).from(chartOfAccounts).where(eq(chartOfAccounts.tenantId, session.activeTenantId)),
      rx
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
        .where(and(eq(journalLines.tenantId, session.activeTenantId), eq(journalLines.partySupplierId, partyId)))
        .orderBy(asc(journalEntries.entryDate), asc(journalEntries.createdAt))
        .limit(200),
    ]);
    if (!supp) throw new FinanceDomainError("NOT_FOUND", "Supplier not found.", 404);
    const coaCodeMap = new Map(coaRows.map((c) => [c.id, c.code]));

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
