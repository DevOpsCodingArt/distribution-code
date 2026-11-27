import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { withTenantRead } from "@/db";
import { globalUsers } from "@/db/schema/01-tenant-and-network";
import { products } from "@/db/schema/03-catalog-uom-pricing";
import { suppliers } from "@/db/schema/05-supplier-procurement-grn";
import { customers, salesInvoices } from "@/db/schema/06-customer-schemes-sales";
import {
  paymentCollections,
  postDatedChequeVault,
  returnableAssetLedgers,
} from "@/db/schema/08-finance-roznamcha-gl";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, toCents } from "@/lib/core-engine/money";
import type {
  CustomerKhataRowDto,
  KhataWorkspacePayload,
  ReturnableAssetRowDto,
  SupplierKhataRowDto,
} from "./finance-types";
import { assertKhataAccess } from "./finance-route-helpers";
import { getPartyStatement } from "./khata-statement-query";

export { getPartyStatement };

const BI_ZERO = BigInt(0);

export async function getKhataWorkspaceData(session: HydratedSessionPayload): Promise<KhataWorkspacePayload> {
  assertKhataAccess(session);
  const canVerifyOfficeFinance =
    session.permissions.includes("finance.roznamcha") || session.permissions.includes("rbac.manage_users");
  const canViewPayables =
    canVerifyOfficeFinance || session.permissions.includes("pricing.view_cost");
  const canLiftBounceLock = canVerifyOfficeFinance;

  return withTenantRead(session.activeTenantId, async (rx) => {
    const [custRows, suppRows, invAggRows, pdcAggRows, pendingRows, retRows] = await Promise.all([
      rx.select().from(customers).where(eq(customers.tenantId, session.activeTenantId)).orderBy(desc(customers.currentOutstandingBalance), asc(customers.shopOrBuyerName)),
      canViewPayables
        ? rx.select().from(suppliers).where(eq(suppliers.tenantId, session.activeTenantId)).orderBy(desc(suppliers.currentPayableBalance), asc(suppliers.supplierName))
        : Promise.resolve([]),
      rx
        .select({
          customerId: salesInvoices.customerId,
          open: sql<number>`count(*)::int`,
          overdue: sql<number>`count(*) filter (where (CURRENT_DATE - ${salesInvoices.invoiceDate}) > ${customers.creditAgingLimitDays})::int`,
        })
        .from(salesInvoices)
        .innerJoin(customers, eq(salesInvoices.customerId, customers.id))
        .where(and(eq(salesInvoices.tenantId, session.activeTenantId), gt(salesInvoices.balanceDueOnKhata, "0.00")))
        .groupBy(salesInvoices.customerId, customers.creditAgingLimitDays),
      rx
        .select({
          customerId: postDatedChequeVault.customerId,
          totalRs: sql<string>`coalesce(sum(${postDatedChequeVault.chequeAmount}), 0)::numeric(14,2)::text`,
        })
        .from(postDatedChequeVault)
        .where(
          and(
            eq(postDatedChequeVault.tenantId, session.activeTenantId),
            inArray(postDatedChequeVault.status, ["COLLECTED_IN_FIELD", "IN_CASHIER_SAFE", "DEPOSITED_IN_BANK"])
          )
        )
        .groupBy(postDatedChequeVault.customerId),
      rx
        .select()
        .from(paymentCollections)
        .where(and(eq(paymentCollections.tenantId, session.activeTenantId), eq(paymentCollections.verificationStatus, "PROVISIONAL_COLLECTED_IN_FIELD")))
        .orderBy(desc(paymentCollections.collectedAt))
        .limit(100),
      rx.select().from(returnableAssetLedgers).where(eq(returnableAssetLedgers.tenantId, session.activeTenantId)),
    ]);

    const collectorIds = [...new Set(pendingRows.map((r) => r.collectedByUserId))];
    const retProdIds = [...new Set(retRows.map((r) => r.returnableProductId))];

    const [userRows, prodRows] = await Promise.all([
      collectorIds.length > 0
        ? rx.select({ id: globalUsers.id, fullName: globalUsers.fullName }).from(globalUsers).where(inArray(globalUsers.id, collectorIds))
        : Promise.resolve([]),
      retProdIds.length > 0
        ? rx
            .select({ id: products.id, skuCode: products.skuCode, productName: products.productName })
            .from(products)
            .where(and(eq(products.tenantId, session.activeTenantId), inArray(products.id, retProdIds)))
        : Promise.resolve([]),
    ]);

    const custMap = new Map(custRows.map((c) => [c.id, c]));
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const userMap = new Map(userRows.map((u) => [u.id, u.fullName]));
    const pdcByCust = new Map(pdcAggRows.map((p) => [p.customerId, p.totalRs]));
    const openBillsByCust = new Map(invAggRows.map((r) => [r.customerId, { open: r.open, overdue: r.overdue }]));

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
        pendingPdcAmount: pdcByCust.get(c.id) ?? "0.00",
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
