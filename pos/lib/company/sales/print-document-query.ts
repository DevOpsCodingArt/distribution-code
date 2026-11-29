import { and, asc, eq, inArray } from "drizzle-orm";
import { withTenantRead } from "@/db";
import { globalUsers, tenantBranches, tenantBrandConfigs, tenants } from "@/db/schema/01-tenant-and-network";
import { products } from "@/db/schema/03-catalog-uom-pricing";
import { inventoryBatches, warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import {
  customers,
  dispatchLoadSheets,
  routeBeats,
  salesInvoices,
  salesOrderLines,
  salesOrders,
} from "@/db/schema/06-customer-schemes-sales";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, fromScale4, roundDivHalfUp, toCents, toScale4 } from "@/lib/core-engine/money";
import type {
  PrintBrandHeaderDto,
  PrintableSalesDocDto,
} from "./print-document-types";
import { assertSalesWorkspaceAccess, buildSalesPermissions } from "./sales-route-helpers";
import { SalesDomainError } from "./sales-types";

export type {
  PrintBrandHeaderDto,
  PrintableLoadSheetDocDto,
  PrintableOrderDocDto,
  PrintableOrderLineDto,
  PrintableSalesDocDto,
} from "./print-document-types";

const BI_ZERO = BigInt(0);
const BI_SCALE4 = BigInt(10000);

export async function getPrintableDocumentData(
  session: HydratedSessionPayload,
  params: { orderId?: string | null; invoiceId?: string | null; loadSheetId?: string | null },
  opts?: { verifiedSelfCustomerId?: string }
): Promise<PrintableSalesDocDto> {
  if (!opts?.verifiedSelfCustomerId) {
    assertSalesWorkspaceAccess(session);
  }
  const tenantId = session.activeTenantId;

  return withTenantRead(tenantId, async (tx) => {
    const [vanRows, [tenantRow], [brandRow], [branchRow]] = await Promise.all([
      tx
        .select({ id: warehouses.id })
        .from(warehouses)
        .where(
          and(
            eq(warehouses.tenantId, tenantId),
            eq(warehouses.warehouseType, "VAN_VEHICLE"),
            eq(warehouses.assignedVehicleUserId, session.userId),
            eq(warehouses.isActive, true)
          )
        )
        .limit(1),
      tx.select({ taxNo: tenants.taxRegistrationNumber, strn: tenants.salesTaxNumber }).from(tenants).where(eq(tenants.id, tenantId)).limit(1),
      tx.select().from(tenantBrandConfigs).where(eq(tenantBrandConfigs.tenantId, tenantId)).limit(1),
      tx.select().from(tenantBranches).where(eq(tenantBranches.tenantId, tenantId)).orderBy(asc(tenantBranches.createdAt)).limit(1),
    ]);

    const perms = buildSalesPermissions(session, vanRows[0]?.id ?? null);
    if (!opts?.verifiedSelfCustomerId && !perms.canPrintDocs) {
      throw new AuthError("FORBIDDEN", 403, "Requires sales.print_documents permission.");
    }

    const brand: PrintBrandHeaderDto = {
      displayBrandName: brandRow?.displayBrandName ?? session.activeTenantTradeName,
      primaryLogoUrl: brandRow?.primaryLogoUrl ?? null,
      secondaryLogoUrl: brandRow?.secondaryLogoUrl ?? null,
      branchName: branchRow?.branchName ?? session.activeBranchName ?? "Head Office",
      branchCity: branchRow?.city ?? "",
      branchAddress: branchRow?.address ?? null,
      branchPhone: branchRow?.phone ?? null,
      taxRegistrationNumber: tenantRow?.taxNo ?? null,
      salesTaxNumber: tenantRow?.strn ?? null,
      receiptHeaderText: brandRow?.receiptHeaderText ?? null,
      receiptFooterText: brandRow?.receiptFooterText ?? null,
      invoiceTermsText: brandRow?.invoiceTermsText ?? null,
    };

    if (params.loadSheetId) {
      if (!perms.canDispatchFleet) throw new AuthError("FORBIDDEN", 403, "Dispatch print access required.");
      const [sheet] = await tx
        .select()
        .from(dispatchLoadSheets)
        .where(and(eq(dispatchLoadSheets.id, params.loadSheetId), eq(dispatchLoadSheets.tenantId, tenantId)))
        .limit(1);
      if (!sheet) throw new SalesDomainError("NOT_FOUND", "Load sheet not found.", 404);
      if (!perms.canManageAllFleet && sheet.driverUserId !== session.userId) {
        throw new AuthError("FORBIDDEN", 403, "Drivers can only print their own assigned load sheets.");
      }

      const [[wh], [drv], [beat], invRows] = await Promise.all([
        tx.select({ warehouseName: warehouses.warehouseName }).from(warehouses).where(eq(warehouses.id, sheet.warehouseId)).limit(1),
        tx.select({ fullName: globalUsers.fullName }).from(globalUsers).where(eq(globalUsers.id, sheet.driverUserId)).limit(1),
        sheet.routeBeatId ? tx.select({ beatName: routeBeats.beatName }).from(routeBeats).where(eq(routeBeats.id, sheet.routeBeatId)).limit(1) : Promise.resolve([]),
        tx
          .select({
            invoiceNumber: salesInvoices.invoiceNumber,
            salesOrderId: salesInvoices.salesOrderId,
            orderNumber: salesOrders.orderNumber,
            customerCode: customers.customerCode,
            customerName: customers.shopOrBuyerName,
            phone: customers.phone,
            address: customers.address,
            netPayableAmount: salesInvoices.netPayableAmount,
            balanceDueOnKhata: salesInvoices.balanceDueOnKhata,
            epodStatus: salesInvoices.epodStatus,
          })
          .from(salesInvoices)
          .innerJoin(salesOrders, eq(salesInvoices.salesOrderId, salesOrders.id))
          .innerJoin(customers, eq(salesInvoices.customerId, customers.id))
          .where(and(eq(salesInvoices.tenantId, tenantId), eq(salesInvoices.dispatchLoadSheetId, sheet.id)))
          .orderBy(asc(salesInvoices.invoiceNumber)),
      ]);

      const orderIds = invRows.map((i) => i.salesOrderId);
      const lineRows = orderIds.length
        ? await tx
            .select({
              productId: salesOrderLines.productId,
              productName: products.productName,
              skuCode: products.skuCode,
              orderedUom: salesOrderLines.orderedUom,
              orderedQty: salesOrderLines.orderedQty,
              orderedBaseQty: salesOrderLines.orderedBaseQty,
            })
            .from(salesOrderLines)
            .innerJoin(products, eq(salesOrderLines.productId, products.id))
            .where(and(eq(salesOrderLines.tenantId, tenantId), inArray(salesOrderLines.salesOrderId, orderIds)))
        : [];

      const pickMap = new Map<string, { productName: string; skuCode: string; baseScale4: bigint; uoms: Map<string, number> }>();
      for (const l of lineRows) {
        const cur = pickMap.get(l.productId) ?? { productName: l.productName, skuCode: l.skuCode, baseScale4: BI_ZERO, uoms: new Map() };
        cur.baseScale4 += toScale4(l.orderedBaseQty);
        cur.uoms.set(l.orderedUom, (cur.uoms.get(l.orderedUom) ?? 0) + Number(l.orderedQty));
        pickMap.set(l.productId, cur);
      }

      const totalCod = invRows.reduce((acc, s) => acc + Number(s.balanceDueOnKhata), 0);
      return {
        kind: "LOAD_SHEET",
        brand,
        loadSheetId: sheet.id,
        loadSheetNumber: sheet.loadSheetNumber,
        dispatchDate: sheet.dispatchDate,
        printedAtIso: new Date().toISOString(),
        warehouseName: wh?.warehouseName ?? "Warehouse",
        beatName: beat?.beatName ?? null,
        driverName: drv?.fullName ?? "Driver",
        vehiclePlateNumber: sheet.vehiclePlateNumber,
        isDispatchedFromGate: sheet.isDispatchedFromGate,
        totalInvoicesCount: invRows.length,
        totalCodDueRs: totalCod.toFixed(2),
        stops: invRows.map((s, idx) => ({
          stopNumber: idx + 1,
          invoiceNumber: s.invoiceNumber,
          orderNumber: s.orderNumber,
          customerCode: s.customerCode,
          customerName: s.customerName,
          phone: s.phone,
          address: s.address,
          netPayableAmount: s.netPayableAmount,
          codDueRs: s.balanceDueOnKhata,
          epodStatus: s.epodStatus,
        })),
        pickingSummary: [...pickMap.values()].map((p) => ({
          productName: p.productName,
          skuCode: p.skuCode,
          totalBaseQty: fromScale4(p.baseScale4),
          uomSummary: [...p.uoms.entries()].map(([u, q]) => `${q} ${u.replaceAll("_", " ")}`).join(" + "),
        })),
      };
    }

    let invRow = params.invoiceId
      ? (await tx.select().from(salesInvoices).where(and(eq(salesInvoices.id, params.invoiceId), eq(salesInvoices.tenantId, tenantId))).limit(1))[0] ?? null
      : null;

    const targetOrderId = invRow?.salesOrderId ?? params.orderId ?? null;
    if (!targetOrderId) throw new SalesDomainError("VALIDATION_ERROR", "Specify orderId, invoiceId, or loadSheetId.", 400);

    const [order] = await tx.select().from(salesOrders).where(and(eq(salesOrders.id, targetOrderId), eq(salesOrders.tenantId, tenantId))).limit(1);
    if (!order) throw new SalesDomainError("NOT_FOUND", "Sales order not found.", 404);

    if (!invRow) {
      const [foundInv] = await tx.select().from(salesInvoices).where(and(eq(salesInvoices.salesOrderId, order.id), eq(salesInvoices.tenantId, tenantId))).limit(1);
      invRow = foundInv ?? null;
    }

    const [sheetRow] = invRow?.dispatchLoadSheetId
      ? await tx.select().from(dispatchLoadSheets).where(eq(dispatchLoadSheets.id, invRow.dispatchLoadSheetId)).limit(1)
      : [];

    if (perms.isDriverOnly && (!sheetRow || sheetRow.driverUserId !== session.userId)) {
      throw new AuthError("FORBIDDEN", 403, "Drivers can only print slips for their own delivery stops.");
    }

    const [[cust], [wh], [booker], [driver], rawLines] = await Promise.all([
      tx.select().from(customers).where(eq(customers.id, order.customerId)).limit(1),
      tx.select({ warehouseName: warehouses.warehouseName }).from(warehouses).where(eq(warehouses.id, order.warehouseId)).limit(1),
      order.bookedByUserId ? tx.select({ fullName: globalUsers.fullName }).from(globalUsers).where(eq(globalUsers.id, order.bookedByUserId)).limit(1) : Promise.resolve([]),
      sheetRow ? tx.select({ fullName: globalUsers.fullName }).from(globalUsers).where(eq(globalUsers.id, sheetRow.driverUserId)).limit(1) : Promise.resolve([]),
      tx
        .select({
          id: salesOrderLines.id,
          productId: salesOrderLines.productId,
          productName: products.productName,
          skuCode: products.skuCode,
          orderedUom: salesOrderLines.orderedUom,
          orderedQty: salesOrderLines.orderedQty,
          orderedBaseQty: salesOrderLines.orderedBaseQty,
          standardTierUnitPrice: salesOrderLines.standardTierUnitPrice,
          negotiatedUnitPrice: salesOrderLines.negotiatedUnitPrice,
          distributorFundedDiscountAmount: salesOrderLines.distributorFundedDiscountAmount,
          supplierFundedDiscountAmount: salesOrderLines.supplierFundedDiscountAmount,
          lineNetTotal: salesOrderLines.lineNetTotal,
          batchLotNumber: inventoryBatches.batchLotNumber,
          expiryDate: inventoryBatches.expiryDate,
        })
        .from(salesOrderLines)
        .innerJoin(products, eq(salesOrderLines.productId, products.id))
        .leftJoin(inventoryBatches, eq(salesOrderLines.allocatedBatchId, inventoryBatches.id))
        .where(and(eq(salesOrderLines.tenantId, tenantId), eq(salesOrderLines.salesOrderId, order.id)))
        .orderBy(asc(products.productName)),
    ]);

    const [beat] = cust?.assignedRouteBeatId
      ? await tx.select({ beatName: routeBeats.beatName }).from(routeBeats).where(eq(routeBeats.id, cust.assignedRouteBeatId)).limit(1)
      : [];

    let itemDiscCents = BI_ZERO;
    const mappedLines = rawLines.map((l) => {
      const lineGrossCents = roundDivHalfUp(toCents(l.standardTierUnitPrice) * toScale4(l.orderedBaseQty), BI_SCALE4);
      const discCents = toCents(l.distributorFundedDiscountAmount) + toCents(l.supplierFundedDiscountAmount);
      itemDiscCents += discCents;
      return {
        id: l.id,
        productId: l.productId,
        productName: l.productName,
        skuCode: l.skuCode,
        orderedUom: l.orderedUom,
        orderedQty: l.orderedQty,
        orderedBaseQty: l.orderedBaseQty,
        standardUnitPrice: l.standardTierUnitPrice,
        unitPrice: l.negotiatedUnitPrice,
        lineGrossTotal: fromCents(lineGrossCents),
        lineDiscountAmount: fromCents(discCents),
        lineNetTotal: l.lineNetTotal,
        batchLotNumber: l.batchLotNumber,
        expiryDate: l.expiryDate,
      };
    });

    const totalDiscountCents = invRow
      ? toCents(invRow.totalDiscountAmount)
      : toCents(order.bargainDiscountTotal) + toCents(order.schemeDiscountTotal);
    const billDiscountCents = totalDiscountCents > itemDiscCents ? totalDiscountCents - itemDiscCents : BI_ZERO;
    const isWalkIn = cust?.customerCode === "WALKIN-COUNTER";
    const netPayableStr = invRow?.netPayableAmount ?? order.netPayableAmount;
    const khataCents = toCents(cust?.currentOutstandingBalance ?? "0.00");
    const invDueCents = invRow ? toCents(invRow.balanceDueOnKhata) : BI_ZERO;
    const prevRemCents = isWalkIn
      ? BI_ZERO
      : invRow
        ? khataCents > invDueCents
          ? khataCents - invDueCents
          : BI_ZERO
        : khataCents > BI_ZERO
          ? khataCents
          : BI_ZERO;
    const grandTotalCents = toCents(netPayableStr) + prevRemCents;

    return {
      kind: "ORDER_OR_INVOICE",
      brand,
      orderId: order.id,
      orderNumber: order.orderNumber,
      invoiceNumber: invRow?.invoiceNumber ?? null,
      documentDate: invRow?.invoiceDate ?? order.createdAt.toISOString().slice(0, 10),
      printedAtIso: new Date().toISOString(),
      fulfillmentStatus: order.fulfillmentStatus,
      creditGateStatus: order.creditGateStatus,
      orderChannel: order.orderChannel,
      warehouseName: wh?.warehouseName ?? "Warehouse",
      bookedByName: booker?.fullName ?? "Counter / Self-Service",
      driverName: driver?.fullName ?? null,
      vehiclePlateNumber: sheetRow?.vehiclePlateNumber ?? null,
      loadSheetNumber: sheetRow?.loadSheetNumber ?? null,
      customer: {
        code: cust?.customerCode ?? "WALKIN",
        name: cust?.shopOrBuyerName ?? "Walk-In Customer",
        ownerContactName: cust?.ownerContactName ?? null,
        phone: cust?.phone ?? "—",
        whatsappPhone: cust?.whatsappPhone ?? null,
        taxRegistrationNo: cust?.taxRegistrationNo ?? null,
        beatName: beat?.beatName ?? null,
        address: cust?.address ?? null,
        buyerTier: order.appliedBuyerTier,
        currentKhataBalance: cust?.currentOutstandingBalance ?? "0.00",
        isWalkIn,
      },
      totals: {
        grossAmount: invRow?.grossAmount ?? order.grossTotalAmount,
        itemDiscountAmount: fromCents(itemDiscCents),
        billDiscountAmount: fromCents(billDiscountCents),
        discountAmount: fromCents(totalDiscountCents),
        taxAmount: invRow?.totalTaxAmount ?? order.taxTotalAmount,
        netPayableAmount: netPayableStr,
        previousRemainingAmount: fromCents(prevRemCents),
        grandTotalWithPrevious: fromCents(grandTotalCents),
        cashPaidAmount: invRow?.cashPaidAmount ?? "0.00",
        cardOrQrPaidAmount: invRow?.cardOrQrPaidAmount ?? "0.00",
        balanceDueOnKhata: invRow?.balanceDueOnKhata ?? order.netPayableAmount,
      },
      lines: mappedLines,
    };
  });
}
