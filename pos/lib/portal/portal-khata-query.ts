import { and, desc, eq, gte, lte } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { customers, salesInvoices } from "@/db/schema/06-customer-schemes-sales";
import { customerClaimsRma } from "@/db/schema/07-bidirectional-claims";
import {
  paymentCollections,
  postDatedChequeVault,
} from "@/db/schema/08-finance-roznamcha-gl";
import { fromCents, toCents } from "@/lib/core-engine/money";
import {
  loadPortalCustomerSummaryInTx,
  type PortalSessionContext,
} from "./portal-guard";
import type {
  PortalKhataPayload,
  PortalStatementEntryDto,
} from "./portal-types";

const BI_ZERO = BigInt(0);

export async function getPortalKhata(
  ctx: PortalSessionContext,
  filters?: { fromDate?: string | null; toDate?: string | null }
): Promise<PortalKhataPayload> {
  const tenantId = ctx.session.activeTenantId;
  const fromIso = filters?.fromDate?.trim() || null;
  const toIso = filters?.toDate?.trim() || null;

  return withTenantContext(tenantId, async (tx) => {
    const [customer, [custMeta], invRows, payRows, claimRows, pdcRows] = await Promise.all([
      loadPortalCustomerSummaryInTx(tx, ctx),
      tx
        .select({ agingDays: customers.creditAgingLimitDays })
        .from(customers)
        .where(and(eq(customers.id, ctx.customerId), eq(customers.tenantId, tenantId)))
        .limit(1),
      tx
        .select({
          id: salesInvoices.id,
          invoiceNumber: salesInvoices.invoiceNumber,
          invoiceDate: salesInvoices.invoiceDate,
          netPayableAmount: salesInvoices.netPayableAmount,
          balanceDueOnKhata: salesInvoices.balanceDueOnKhata,
          createdAt: salesInvoices.createdAt,
        })
        .from(salesInvoices)
        .where(
          and(
            eq(salesInvoices.tenantId, tenantId),
            eq(salesInvoices.customerId, ctx.customerId),
            ...(fromIso ? [gte(salesInvoices.invoiceDate, fromIso)] : []),
            ...(toIso ? [lte(salesInvoices.invoiceDate, toIso)] : [])
          )
        )
        .orderBy(desc(salesInvoices.invoiceDate), desc(salesInvoices.createdAt))
        .limit(120),
      tx
        .select({
          id: paymentCollections.id,
          provisionalReceiptNumber: paymentCollections.provisionalReceiptNumber,
          paymentMode: paymentCollections.paymentMode,
          amountCollected: paymentCollections.amountCollected,
          verificationStatus: paymentCollections.verificationStatus,
          collectedAt: paymentCollections.collectedAt,
        })
        .from(paymentCollections)
        .where(
          and(
            eq(paymentCollections.tenantId, tenantId),
            eq(paymentCollections.customerId, ctx.customerId)
          )
        )
        .orderBy(desc(paymentCollections.collectedAt))
        .limit(120),
      tx
        .select({
          id: customerClaimsRma.id,
          rmaNumber: customerClaimsRma.rmaNumber,
          generatedCreditNoteNumber: customerClaimsRma.generatedCreditNoteNumber,
          approvedNetCreditAmount: customerClaimsRma.approvedNetCreditAmount,
          status: customerClaimsRma.status,
          settledAt: customerClaimsRma.settledAt,
          createdAt: customerClaimsRma.createdAt,
        })
        .from(customerClaimsRma)
        .where(
          and(
            eq(customerClaimsRma.tenantId, tenantId),
            eq(customerClaimsRma.customerId, ctx.customerId),
            eq(customerClaimsRma.status, "SETTLED")
          )
        )
        .orderBy(desc(customerClaimsRma.createdAt))
        .limit(60),
      tx
        .select({
          id: postDatedChequeVault.id,
          chequeNumber: postDatedChequeVault.chequeNumber,
          bankName: postDatedChequeVault.bankName,
          chequeAmount: postDatedChequeVault.chequeAmount,
          chequeMaturityDate: postDatedChequeVault.chequeMaturityDate,
          status: postDatedChequeVault.status,
          bounceReason: postDatedChequeVault.bounceReason,
        })
        .from(postDatedChequeVault)
        .where(
          and(
            eq(postDatedChequeVault.tenantId, tenantId),
            eq(postDatedChequeVault.customerId, ctx.customerId)
          )
        )
        .orderBy(desc(postDatedChequeVault.chequeMaturityDate))
        .limit(50),
    ]);

    const agingDays = custMeta?.agingDays ?? 15;
    const nowMs = Date.now();

    const unpaidInvoices = invRows
      .filter((inv) => toCents(inv.balanceDueOnKhata) > BI_ZERO)
      .map((inv) => {
        const daysOld = Math.max(
          0,
          Math.floor((nowMs - new Date(`${inv.invoiceDate}T00:00:00Z`).getTime()) / 86_400_000)
        );
        return {
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          invoiceDate: inv.invoiceDate,
          netPayableAmount: inv.netPayableAmount,
          balanceDueOnKhata: inv.balanceDueOnKhata,
          daysOld,
          isOverdue: daysOld > agingDays,
        };
      });

    let pendingPdcCents = BI_ZERO;
    for (const c of pdcRows) {
      if (
        c.status === "COLLECTED_IN_FIELD" ||
        c.status === "IN_CASHIER_SAFE" ||
        c.status === "DEPOSITED_IN_BANK"
      ) {
        pendingPdcCents += toCents(c.chequeAmount);
      }
    }

    const rawEvents: Array<{
      id: string;
      entryDate: string;
      sortMs: number;
      entryType: "INVOICE" | "PAYMENT" | "CLAIM_CREDIT";
      referenceNumber: string;
      description: string;
      debitCents: bigint;
      creditCents: bigint;
    }> = [];

    for (const inv of invRows) {
      rawEvents.push({
        id: `inv-${inv.id}`,
        entryDate: inv.invoiceDate,
        sortMs: inv.createdAt.getTime(),
        entryType: "INVOICE",
        referenceNumber: inv.invoiceNumber,
        description: `Sales Invoice ${inv.invoiceNumber}`,
        debitCents: toCents(inv.netPayableAmount),
        creditCents: BI_ZERO,
      });
    }

    for (const pay of payRows) {
      if (pay.verificationStatus === "BOUNCED_REVERSED") continue;
      const dateStr = pay.collectedAt.toISOString().slice(0, 10);
      if (fromIso && dateStr < fromIso) continue;
      if (toIso && dateStr > toIso) continue;
      rawEvents.push({
        id: `pay-${pay.id}`,
        entryDate: dateStr,
        sortMs: pay.collectedAt.getTime(),
        entryType: "PAYMENT",
        referenceNumber: pay.provisionalReceiptNumber,
        description: `Payment (${pay.paymentMode.replaceAll("_", " ")})`,
        debitCents: BI_ZERO,
        creditCents: toCents(pay.amountCollected),
      });
    }

    for (const clm of claimRows) {
      const creditCents = toCents(clm.approvedNetCreditAmount);
      if (creditCents <= BI_ZERO) continue;
      const d = clm.settledAt ?? clm.createdAt;
      const dateStr = d.toISOString().slice(0, 10);
      if (fromIso && dateStr < fromIso) continue;
      if (toIso && dateStr > toIso) continue;
      rawEvents.push({
        id: `clm-${clm.id}`,
        entryDate: dateStr,
        sortMs: d.getTime(),
        entryType: "CLAIM_CREDIT",
        referenceNumber: clm.generatedCreditNoteNumber ?? clm.rmaNumber,
        description: `Settled Claim Credit Note (${clm.rmaNumber})`,
        debitCents: BI_ZERO,
        creditCents,
      });
    }

    rawEvents.sort((a, b) => a.sortMs - b.sortMs);
    let running = BI_ZERO;
    const statement: PortalStatementEntryDto[] = rawEvents.map((ev) => {
      running = running + ev.debitCents - ev.creditCents;
      return {
        id: ev.id,
        entryDate: ev.entryDate,
        entryType: ev.entryType,
        referenceNumber: ev.referenceNumber,
        description: ev.description,
        debitAmount: fromCents(ev.debitCents),
        creditAmount: fromCents(ev.creditCents),
        runningBalance: fromCents(running),
      };
    });
    statement.reverse();

    const limitNum = Number(customer.creditLimitAmount);
    const outNum = Number(customer.currentOutstandingBalance);
    const creditUtilizationPct =
      limitNum > 0 ? Math.min(100, Math.max(0, Math.round((outNum / limitNum) * 100))) : 0;

    return {
      customer,
      creditUtilizationPct,
      openInvoicesCount: unpaidInvoices.length,
      overdueInvoicesCount: unpaidInvoices.filter((i) => i.isOverdue).length,
      pendingPdcTotal: fromCents(pendingPdcCents),
      unpaidInvoices,
      pdcCheques: pdcRows,
      statement,
    };
  });
}
