import { and, desc, eq, inArray } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { products } from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches } from "@/db/schema/04-warehouse-fefo-depot";
import { salesInvoices, salesOrderLines } from "@/db/schema/06-customer-schemes-sales";
import { customerClaimLines, customerClaimsRma } from "@/db/schema/07-bidirectional-claims";
import { loadPortalCustomerSummaryInTx, type PortalSessionContext } from "./portal-guard";
import type {
  PortalClaimRowDto,
  PortalClaimableInvoiceLineDto,
  PortalClaimsPayload,
} from "./portal-types";

export async function listPortalClaimsWorkspace(
  ctx: PortalSessionContext
): Promise<PortalClaimsPayload> {
  const tenantId = ctx.session.activeTenantId;
  return withTenantContext(tenantId, async (tx) => {
    const [customer, claimRows, invRows] = await Promise.all([
      loadPortalCustomerSummaryInTx(tx, ctx),
      tx
        .select({
          id: customerClaimsRma.id,
          rmaNumber: customerClaimsRma.rmaNumber,
          claimCategory: customerClaimsRma.claimCategory,
          status: customerClaimsRma.status,
          settlementMethod: customerClaimsRma.settlementMethod,
          originalInvoiceId: customerClaimsRma.originalInvoiceId,
          totalClaimedGrossAmount: customerClaimsRma.totalClaimedGrossAmount,
          approvedNetCreditAmount: customerClaimsRma.approvedNetCreditAmount,
          generatedCreditNoteNumber: customerClaimsRma.generatedCreditNoteNumber,
          rejectionOrInspectionNotes: customerClaimsRma.rejectionOrInspectionNotes,
          createdAt: customerClaimsRma.createdAt,
          settledAt: customerClaimsRma.settledAt,
        })
        .from(customerClaimsRma)
        .where(
          and(
            eq(customerClaimsRma.tenantId, tenantId),
            eq(customerClaimsRma.customerId, ctx.customerId)
          )
        )
        .orderBy(desc(customerClaimsRma.createdAt))
        .limit(50),
      tx
        .select({
          invoiceId: salesInvoices.id,
          invoiceNumber: salesInvoices.invoiceNumber,
          invoiceDate: salesInvoices.invoiceDate,
          salesOrderId: salesInvoices.salesOrderId,
        })
        .from(salesInvoices)
        .where(
          and(
            eq(salesInvoices.tenantId, tenantId),
            eq(salesInvoices.customerId, ctx.customerId)
          )
        )
        .orderBy(desc(salesInvoices.invoiceDate))
        .limit(25),
    ]);

    const claimIds = claimRows.map((c) => c.id);
    const orderIds = invRows.map((i) => i.salesOrderId);
    const invNumberMap = new Map(invRows.map((i) => [i.invoiceId, i.invoiceNumber]));
    const invByOrder = new Map(invRows.map((i) => [i.salesOrderId, i]));

    const [claimLineRows, orderLineRows] = await Promise.all([
      claimIds.length > 0
        ? tx
            .select({
              id: customerClaimLines.id,
              customerClaimId: customerClaimLines.customerClaimId,
              productName: products.productName,
              skuCode: products.skuCode,
              batchLotNumber: inventoryBatches.batchLotNumber,
              claimedBaseQty: customerClaimLines.claimedBaseQty,
              approvedBaseQty: customerClaimLines.approvedBaseQty,
              lineApprovedRefundAmount: customerClaimLines.lineApprovedRefundAmount,
              inspectionDisposition: customerClaimLines.inspectionDisposition,
              mandatoryEvidencePhotoUrls: customerClaimLines.mandatoryEvidencePhotoUrls,
            })
            .from(customerClaimLines)
            .innerJoin(products, eq(customerClaimLines.productId, products.id))
            .innerJoin(inventoryBatches, eq(customerClaimLines.batchId, inventoryBatches.id))
            .where(
              and(
                eq(customerClaimLines.tenantId, tenantId),
                inArray(customerClaimLines.customerClaimId, claimIds)
              )
            )
        : Promise.resolve([]),
      orderIds.length > 0
        ? tx
            .select({
              salesOrderId: salesOrderLines.salesOrderId,
              productId: salesOrderLines.productId,
              skuCode: products.skuCode,
              productName: products.productName,
              batchId: salesOrderLines.allocatedBatchId,
              batchLotNumber: inventoryBatches.batchLotNumber,
              orderedBaseQty: salesOrderLines.orderedBaseQty,
              effectiveUnitPrice: salesOrderLines.effectiveNetUnitPriceAfterScheme,
            })
            .from(salesOrderLines)
            .innerJoin(products, eq(salesOrderLines.productId, products.id))
            .innerJoin(inventoryBatches, eq(salesOrderLines.allocatedBatchId, inventoryBatches.id))
            .where(
              and(
                eq(salesOrderLines.tenantId, tenantId),
                inArray(salesOrderLines.salesOrderId, orderIds)
              )
            )
        : Promise.resolve([]),
    ]);

    const linesByClaim = new Map<string, PortalClaimRowDto["lines"]>();
    for (const l of claimLineRows) {
      const arr = linesByClaim.get(l.customerClaimId) ?? [];
      arr.push({
        id: l.id,
        productName: l.productName,
        skuCode: l.skuCode,
        batchLotNumber: l.batchLotNumber,
        claimedBaseQty: l.claimedBaseQty,
        approvedBaseQty: l.approvedBaseQty,
        lineApprovedRefundAmount: l.lineApprovedRefundAmount,
        inspectionDisposition: l.inspectionDisposition,
        photoKeys: l.mandatoryEvidencePhotoUrls ?? [],
      });
      linesByClaim.set(l.customerClaimId, arr);
    }

    const claims: PortalClaimRowDto[] = claimRows.map((c) => ({
      id: c.id,
      rmaNumber: c.rmaNumber,
      claimCategory: c.claimCategory,
      status: c.status,
      settlementMethod: c.settlementMethod,
      originalInvoiceNumber: c.originalInvoiceId ? (invNumberMap.get(c.originalInvoiceId) ?? null) : null,
      totalClaimedGrossAmount: c.totalClaimedGrossAmount,
      approvedNetCreditAmount: c.approvedNetCreditAmount,
      generatedCreditNoteNumber: c.generatedCreditNoteNumber,
      rejectionOrInspectionNotes: c.rejectionOrInspectionNotes,
      createdAt: c.createdAt.toISOString(),
      settledAt: c.settledAt ? c.settledAt.toISOString() : null,
      lines: linesByClaim.get(c.id) ?? [],
    }));

    const eligibleLines: PortalClaimableInvoiceLineDto[] = [];
    for (const ol of orderLineRows) {
      if (!ol.batchId) continue;
      const inv = invByOrder.get(ol.salesOrderId);
      if (!inv) continue;
      eligibleLines.push({
        invoiceId: inv.invoiceId,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate,
        productId: ol.productId,
        skuCode: ol.skuCode,
        productName: ol.productName,
        batchId: ol.batchId,
        batchLotNumber: ol.batchLotNumber,
        orderedBaseQty: ol.orderedBaseQty,
        effectiveUnitPrice: ol.effectiveUnitPrice,
      });
    }

    return { customer, claims, eligibleLines };
  });
}
