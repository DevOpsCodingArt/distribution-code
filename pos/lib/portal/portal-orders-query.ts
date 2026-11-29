import { and, desc, eq, inArray } from "drizzle-orm";
import { withTenantContext } from "@/db";
import { products } from "@/db/schema/03-catalog-uom-pricing";
import { warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import {
  salesInvoices,
  salesOrderLines,
  salesOrders,
} from "@/db/schema/06-customer-schemes-sales";
import { getPrintableDocumentData } from "@/lib/company/sales/print-document-query";
import type { PrintableSalesDocDto } from "@/lib/company/sales/print-document-types";
import {
  loadPortalCustomerSummaryInTx,
  type PortalSessionContext,
} from "./portal-guard";
import {
  PortalDomainError,
  type PortalOrderLineDto,
  type PortalOrderRowDto,
  type PortalOrdersPayload,
} from "./portal-types";

export async function listPortalOrders(
  ctx: PortalSessionContext
): Promise<PortalOrdersPayload> {
  const tenantId = ctx.session.activeTenantId;
  return withTenantContext(tenantId, async (tx) => {
    const [customer, orderRows] = await Promise.all([
      loadPortalCustomerSummaryInTx(tx, ctx),
      tx
        .select({
          id: salesOrders.id,
          orderNumber: salesOrders.orderNumber,
          createdAt: salesOrders.createdAt,
          fulfillmentStatus: salesOrders.fulfillmentStatus,
          creditGateStatus: salesOrders.creditGateStatus,
          netPayableAmount: salesOrders.netPayableAmount,
          warehouseName: warehouses.warehouseName,
        })
        .from(salesOrders)
        .innerJoin(warehouses, eq(salesOrders.warehouseId, warehouses.id))
        .where(
          and(
            eq(salesOrders.tenantId, tenantId),
            eq(salesOrders.customerId, ctx.customerId)
          )
        )
        .orderBy(desc(salesOrders.createdAt))
        .limit(60),
    ]);

    if (orderRows.length === 0) {
      return { customer, orders: [] };
    }

    const orderIds = orderRows.map((o) => o.id);
    const [lineRows, invRows] = await Promise.all([
      tx
        .select({
          id: salesOrderLines.id,
          salesOrderId: salesOrderLines.salesOrderId,
          productId: salesOrderLines.productId,
          skuCode: products.skuCode,
          productName: products.productName,
          orderedUom: salesOrderLines.orderedUom,
          orderedQty: salesOrderLines.orderedQty,
          negotiatedUnitPrice: salesOrderLines.negotiatedUnitPrice,
          lineNetTotal: salesOrderLines.lineNetTotal,
        })
        .from(salesOrderLines)
        .innerJoin(products, eq(salesOrderLines.productId, products.id))
        .where(
          and(
            eq(salesOrderLines.tenantId, tenantId),
            inArray(salesOrderLines.salesOrderId, orderIds)
          )
        ),
      tx
        .select({
          id: salesInvoices.id,
          salesOrderId: salesInvoices.salesOrderId,
          invoiceNumber: salesInvoices.invoiceNumber,
          invoiceDate: salesInvoices.invoiceDate,
          epodStatus: salesInvoices.epodStatus,
          deliveryOtpCode: salesInvoices.deliveryOtpCode,
          balanceDueOnKhata: salesInvoices.balanceDueOnKhata,
          deliveredAt: salesInvoices.deliveredAt,
        })
        .from(salesInvoices)
        .where(
          and(
            eq(salesInvoices.tenantId, tenantId),
            eq(salesInvoices.customerId, ctx.customerId),
            inArray(salesInvoices.salesOrderId, orderIds)
          )
        ),
    ]);

    const linesByOrder = new Map<string, PortalOrderLineDto[]>();
    for (const l of lineRows) {
      const arr = linesByOrder.get(l.salesOrderId) ?? [];
      arr.push({
        id: l.id,
        productId: l.productId,
        skuCode: l.skuCode,
        productName: l.productName,
        orderedUom: l.orderedUom,
        orderedQty: l.orderedQty,
        unitPrice: l.negotiatedUnitPrice,
        lineNetTotal: l.lineNetTotal,
      });
      linesByOrder.set(l.salesOrderId, arr);
    }

    const invByOrder = new Map(invRows.map((inv) => [inv.salesOrderId, inv]));

    const orders: PortalOrderRowDto[] = orderRows.map((o) => {
      const inv = invByOrder.get(o.id) ?? null;
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        createdAt: o.createdAt.toISOString(),
        fulfillmentStatus: o.fulfillmentStatus,
        creditGateStatus: o.creditGateStatus,
        netPayableAmount: o.netPayableAmount,
        warehouseName: o.warehouseName,
        invoiceId: inv?.id ?? null,
        invoiceNumber: inv?.invoiceNumber ?? null,
        invoiceDate: inv?.invoiceDate ?? null,
        epodStatus: inv?.epodStatus ?? null,
        deliveryOtpCode: inv?.deliveryOtpCode ?? null,
        balanceDueOnKhata: inv?.balanceDueOnKhata ?? null,
        deliveredAt: inv?.deliveredAt ? inv.deliveredAt.toISOString() : null,
        lines: linesByOrder.get(o.id) ?? [],
      };
    });

    return { customer, orders };
  });
}

export async function getPortalOrderReceipt(
  ctx: PortalSessionContext,
  orderId: string
): Promise<PrintableSalesDocDto> {
  const tenantId = ctx.session.activeTenantId;
  const owned = await withTenantContext(tenantId, async (tx) => {
    const [order] = await tx
      .select({ id: salesOrders.id, customerId: salesOrders.customerId })
      .from(salesOrders)
      .where(
        and(
          eq(salesOrders.id, orderId),
          eq(salesOrders.tenantId, tenantId),
          eq(salesOrders.customerId, ctx.customerId)
        )
      )
      .limit(1);
    if (!order) return null;

    const [inv] = await tx
      .select({ id: salesInvoices.id })
      .from(salesInvoices)
      .where(
        and(
          eq(salesInvoices.tenantId, tenantId),
          eq(salesInvoices.salesOrderId, order.id),
          eq(salesInvoices.customerId, ctx.customerId)
        )
      )
      .limit(1);
    return { orderId: order.id, invoiceId: inv?.id ?? null };
  });

  if (!owned) {
    throw new PortalDomainError("NOT_FOUND", "Order not found for your account.", 404);
  }

  return getPrintableDocumentData(
    ctx.session,
    {
      invoiceId: owned.invoiceId,
      orderId: owned.invoiceId ? null : owned.orderId,
      loadSheetId: null,
    },
    { verifiedSelfCustomerId: ctx.customerId }
  );
}
