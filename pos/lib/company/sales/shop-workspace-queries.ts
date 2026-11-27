import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { withTenantRead } from "@/db";
import { globalUsers, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { products } from "@/db/schema/03-catalog-uom-pricing";
import { stockReservations, warehouses } from "@/db/schema/04-warehouse-fefo-depot";
import {
  customers,
  dispatchLoadSheets,
  posShiftSessions,
  routeBeats,
  salesInvoices,
  salesOrderLines,
  salesOrders,
} from "@/db/schema/06-customer-schemes-sales";
import type { HydratedSessionPayload } from "@/lib/auth/session";
import { fromCents, fromScale4, toCents, toScale4 } from "@/lib/core-engine/money";
import { assertSalesWorkspaceAccess, buildSalesPermissions } from "./sales-route-helpers";
import type {
  LoadSheetRowDto,
  SalesOrderRowDto,
  SalesWorkspacePayload,
  ShopCardDto,
} from "./sales-types";

const BI_ZERO = BigInt(0);

export async function getSalesWorkspaceData(session: HydratedSessionPayload): Promise<SalesWorkspacePayload> {
  const basePerms = assertSalesWorkspaceAccess(session);

  return withTenantRead(session.activeTenantId, async (rx) => {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);

    const [
      vanRows,
      [tenantRow],
      whRows,
      beatRows,
      driverRows,
      custRows,
      openInvAggRows,
      [todayCounterAgg],
      shiftRows,
      orderRows,
      resRows,
      sheetRows,
    ] = await Promise.all([
      rx
        .select({ id: warehouses.id })
        .from(warehouses)
        .where(
          and(
            eq(warehouses.tenantId, session.activeTenantId),
            eq(warehouses.warehouseType, "VAN_VEHICLE"),
            eq(warehouses.assignedVehicleUserId, session.userId),
            eq(warehouses.isActive, true)
          )
        )
        .limit(1),
      rx.select({ rules: tenants.workflowRulesConfig }).from(tenants).where(eq(tenants.id, session.activeTenantId)).limit(1),
      rx.select().from(warehouses).where(and(eq(warehouses.tenantId, session.activeTenantId), eq(warehouses.isActive, true))).orderBy(asc(warehouses.warehouseName)),
      rx.select().from(routeBeats).where(and(eq(routeBeats.tenantId, session.activeTenantId), eq(routeBeats.isActive, true))).orderBy(asc(routeBeats.beatName)),
      rx
        .select({ id: globalUsers.id, fullName: globalUsers.fullName })
        .from(tenantMemberships)
        .innerJoin(globalUsers, eq(tenantMemberships.globalUserId, globalUsers.id))
        .where(
          and(
            eq(tenantMemberships.tenantId, session.activeTenantId),
            eq(tenantMemberships.isActive, true),
            inArray(tenantMemberships.roleType, ["DELIVERY_DRIVER", "VAN_SALESMAN", "OWNER_CEO", "OPERATIONS_MANAGER"])
          )
        )
        .orderBy(asc(globalUsers.fullName)),
      basePerms.isDriverOnly
        ? Promise.resolve([])
        : rx.select().from(customers).where(and(eq(customers.tenantId, session.activeTenantId), eq(customers.isVerifiedActive, true))).orderBy(asc(customers.shopOrBuyerName)),
      basePerms.isDriverOnly
        ? Promise.resolve([])
        : rx
            .select({
              customerId: salesInvoices.customerId,
              openCount: sql<number>`count(*)::int`,
              overdueCount: sql<number>`count(*) filter (where (CURRENT_DATE - ${salesInvoices.invoiceDate}) > ${customers.creditAgingLimitDays})::int`,
            })
            .from(salesInvoices)
            .innerJoin(customers, eq(salesInvoices.customerId, customers.id))
            .where(and(eq(salesInvoices.tenantId, session.activeTenantId), gt(salesInvoices.balanceDueOnKhata, "0.00")))
            .groupBy(salesInvoices.customerId, customers.creditAgingLimitDays),
      rx
        .select({
          billsCount: sql<number>`count(*)::int`,
          salesSum: sql<string>`coalesce(sum(${salesInvoices.netPayableAmount}), 0)::numeric(14,2)::text`,
        })
        .from(salesInvoices)
        .where(
          and(
            eq(salesInvoices.tenantId, session.activeTenantId),
            eq(salesInvoices.invoiceDate, todayIso),
            eq(salesInvoices.epodStatus, "COUNTER_HANDOVER")
          )
        ),
      basePerms.canDeskBill
        ? rx
            .select()
            .from(posShiftSessions)
            .where(and(eq(posShiftSessions.tenantId, session.activeTenantId), eq(posShiftSessions.cashierUserId, session.userId), eq(posShiftSessions.isClosed, false)))
            .orderBy(desc(posShiftSessions.openedAt))
            .limit(1)
        : Promise.resolve([]),
      basePerms.isDriverOnly
        ? Promise.resolve([])
        : rx
            .select({
              id: salesOrders.id,
              orderNumber: salesOrders.orderNumber,
              customerId: salesOrders.customerId,
              warehouseId: salesOrders.warehouseId,
              orderChannel: salesOrders.orderChannel,
              appliedBuyerTier: salesOrders.appliedBuyerTier,
              creditGateStatus: salesOrders.creditGateStatus,
              fulfillmentStatus: salesOrders.fulfillmentStatus,
              netPayableAmount: salesOrders.netPayableAmount,
              bookedByUserId: salesOrders.bookedByUserId,
              createdAt: salesOrders.createdAt,
            })
            .from(salesOrders)
            .where(eq(salesOrders.tenantId, session.activeTenantId))
            .orderBy(desc(salesOrders.createdAt))
            .limit(120),
      rx
        .select({ salesOrderId: stockReservations.salesOrderId, reservedBaseQty: stockReservations.reservedBaseQty, softLockExpiresAt: stockReservations.softLockExpiresAt })
        .from(stockReservations)
        .where(and(eq(stockReservations.tenantId, session.activeTenantId), eq(stockReservations.status, "ACTIVE_LOCK"))),
      basePerms.canDispatchFleet
        ? rx
            .select()
            .from(dispatchLoadSheets)
            .where(and(eq(dispatchLoadSheets.tenantId, session.activeTenantId), ...(basePerms.canManageAllFleet ? [] : [eq(dispatchLoadSheets.driverUserId, session.userId)])))
            .orderBy(desc(dispatchLoadSheets.createdAt))
            .limit(40)
        : Promise.resolve([]),
    ]);

    const perms = buildSalesPermissions(session, vanRows[0]?.id ?? null);
    const orderIds = orderRows.map((o) => o.id);
    const sheetIds = sheetRows.map((s) => s.id);
    const userIds = new Set<string>();
    for (const w of whRows) if (w.assignedVehicleUserId) userIds.add(w.assignedVehicleUserId);
    for (const o of orderRows) if (o.bookedByUserId) userIds.add(o.bookedByUserId);
    for (const s of sheetRows) userIds.add(s.driverUserId);

    const [orderLineRows, sheetInvRows, userLookup] = await Promise.all([
      orderIds.length > 0
        ? rx
            .select({ salesOrderId: salesOrderLines.salesOrderId, productName: products.productName, orderedQty: salesOrderLines.orderedQty })
            .from(salesOrderLines)
            .innerJoin(products, eq(salesOrderLines.productId, products.id))
            .where(and(eq(salesOrderLines.tenantId, session.activeTenantId), inArray(salesOrderLines.salesOrderId, orderIds)))
        : Promise.resolve([]),
      sheetIds.length > 0
        ? rx
            .select({
              id: salesInvoices.id,
              salesOrderId: salesInvoices.salesOrderId,
              dispatchLoadSheetId: salesInvoices.dispatchLoadSheetId,
              invoiceNumber: salesInvoices.invoiceNumber,
              customerId: salesInvoices.customerId,
              customerName: customers.shopOrBuyerName,
              customerPhone: customers.phone,
              netPayableAmount: salesInvoices.netPayableAmount,
              balanceDueOnKhata: salesInvoices.balanceDueOnKhata,
              epodStatus: salesInvoices.epodStatus,
              deliveredAt: salesInvoices.deliveredAt,
            })
            .from(salesInvoices)
            .innerJoin(customers, eq(salesInvoices.customerId, customers.id))
            .where(and(eq(salesInvoices.tenantId, session.activeTenantId), inArray(salesInvoices.dispatchLoadSheetId, sheetIds)))
        : Promise.resolve([]),
      userIds.size > 0
        ? rx.select({ id: globalUsers.id, fullName: globalUsers.fullName }).from(globalUsers).where(inArray(globalUsers.id, [...userIds]))
        : Promise.resolve([]),
    ]);

    const userMap = new Map(userLookup.map((u) => [u.id, u.fullName]));
    const whMap = new Map(whRows.map((w) => [w.id, w.warehouseName]));
    const beatMap = new Map(beatRows.map((b) => [b.id, b]));
    const custMap = new Map(custRows.map((c) => [c.id, c]));
    const openStatsByCust = new Map(openInvAggRows.map((r) => [r.customerId, { openCount: r.openCount, overdueCount: r.overdueCount }]));

    const shops: ShopCardDto[] = custRows
      .filter((c) => c.customerCode !== "WALKIN-COUNTER")
      .map((c) => {
        const beat = c.assignedRouteBeatId ? beatMap.get(c.assignedRouteBeatId) : undefined;
        const limCents = toCents(c.creditLimitAmount);
        const outCents = toCents(c.currentOutstandingBalance);
        const invSt = openStatsByCust.get(c.id) ?? { openCount: 0, overdueCount: 0 };
        return {
          id: c.id, customerCode: c.customerCode, shopOrBuyerName: c.shopOrBuyerName,
          ownerContactName: c.ownerContactName, phone: c.phone, whatsappPhone: c.whatsappPhone,
          address: c.address, channelType: c.channelType, shopPhotoUrl: c.shopPhotoUrl,
          lastOrderDate: c.lastOrderDate, buyerTier: c.buyerTier, beatId: c.assignedRouteBeatId,
          beatName: beat?.beatName ?? null, allowCreditBilling: c.allowCreditBilling,
          creditLimitAmount: c.creditLimitAmount, creditAgingLimitDays: c.creditAgingLimitDays,
          maxOpenUnpaidBills: c.maxOpenUnpaidBills, currentOutstandingBalance: c.currentOutstandingBalance,
          availableCreditRs: fromCents(limCents > outCents ? limCents - outCents : BI_ZERO),
          openUnpaidBillsCount: invSt.openCount, overdueBillsCount: invSt.overdueCount,
          hasChequeBounceLock: c.hasChequeBounceLock,
          isAssignedToMe: beat?.assignedOrderTakerUserId === session.userId || beat?.assignedDriverUserId === session.userId,
        };
      })
      .sort((a, b) => Number(b.isAssignedToMe) - Number(a.isAssignedToMe) || a.shopOrBuyerName.localeCompare(b.shopOrBuyerName));

    const linesByOrder = new Map<string, Array<{ name: string; qty: string }>>();
    for (const l of orderLineRows) {
      const list = linesByOrder.get(l.salesOrderId) ?? [];
      list.push({ name: l.productName, qty: l.orderedQty });
      linesByOrder.set(l.salesOrderId, list);
    }

    const resByOrder = new Map<string, { totalScale4: bigint; earliest: Date | null }>();
    let totalActiveSoftLockUnits = BI_ZERO;
    for (const r of resRows) {
      const q = toScale4(r.reservedBaseQty);
      if (r.softLockExpiresAt > now) totalActiveSoftLockUnits += q;
      const cur = resByOrder.get(r.salesOrderId) ?? { totalScale4: BI_ZERO, earliest: null };
      cur.totalScale4 += q;
      if (!cur.earliest || r.softLockExpiresAt < cur.earliest) cur.earliest = r.softLockExpiresAt;
      resByOrder.set(r.salesOrderId, cur);
    }

    const orders: SalesOrderRowDto[] = orderRows.map((o) => {
      const c = custMap.get(o.customerId);
      const ls = linesByOrder.get(o.id) ?? [];
      const rs = resByOrder.get(o.id);
      return {
        id: o.id, orderNumber: o.orderNumber, customerId: o.customerId,
        customerName: c?.shopOrBuyerName ?? "Walk-In Customer", customerCode: c?.customerCode ?? "WALKIN",
        warehouseId: o.warehouseId, warehouseName: whMap.get(o.warehouseId) ?? "Warehouse",
        orderChannel: o.orderChannel, appliedBuyerTier: o.appliedBuyerTier,
        creditGateStatus: o.creditGateStatus, fulfillmentStatus: o.fulfillmentStatus,
        netPayableAmount: o.netPayableAmount,
        bookedByName: o.bookedByUserId ? (userMap.get(o.bookedByUserId) ?? "Staff") : "Self-Service",
        lineCount: ls.length, totalReservedBaseQty: fromScale4(rs?.totalScale4 ?? BI_ZERO),
        earliestLockExpiresAt: rs?.earliest ? rs.earliest.toISOString() : null,
        isLockExpired: rs?.earliest ? rs.earliest <= now : false,
        createdAt: o.createdAt.toISOString(),
        linesSummary: ls.slice(0, 3).map((x) => `${x.name} (${Number(x.qty)})`).join(", "),
      };
    });

    const stopsBySheet = new Map<string, LoadSheetRowDto["stops"]>();
    for (const inv of sheetInvRows) {
      if (!inv.dispatchLoadSheetId) continue;
      const list = stopsBySheet.get(inv.dispatchLoadSheetId) ?? [];
      list.push({
        invoiceId: inv.id,
        salesOrderId: inv.salesOrderId,
        invoiceNumber: inv.invoiceNumber,
        customerId: inv.customerId,
        customerName: inv.customerName,
        customerPhone: inv.customerPhone,
        netPayableAmount: inv.netPayableAmount,
        balanceDueOnKhata: inv.balanceDueOnKhata,
        epodStatus: inv.epodStatus,
        deliveredAt: inv.deliveredAt ? inv.deliveredAt.toISOString() : null,
      });
      stopsBySheet.set(inv.dispatchLoadSheetId, list);
    }

    let pendingEpodStopsCount = 0;
    let pendingEpodCodCents = BI_ZERO;
    const loadSheets: LoadSheetRowDto[] = sheetRows.map((s) => {
      const stops = stopsBySheet.get(s.id) ?? [];
      let sheetCodCents = BI_ZERO;
      for (const st of stops) {
        const due = toCents(st.balanceDueOnKhata);
        sheetCodCents += due;
        if (st.epodStatus === "IN_TRANSIT") {
          pendingEpodStopsCount += 1;
          pendingEpodCodCents += due;
        }
      }
      return {
        id: s.id,
        loadSheetNumber: s.loadSheetNumber,
        warehouseId: s.warehouseId,
        warehouseName: whMap.get(s.warehouseId) ?? "Godown",
        routeBeatId: s.routeBeatId,
        beatName: s.routeBeatId ? (beatMap.get(s.routeBeatId)?.beatName ?? null) : null,
        driverUserId: s.driverUserId,
        driverName: userMap.get(s.driverUserId) ?? "Driver",
        vehiclePlateNumber: s.vehiclePlateNumber,
        dispatchDate: s.dispatchDate,
        totalInvoicesCount: stops.length || s.totalInvoicesCount,
        totalCodDueRs: fromCents(sheetCodCents),
        isDispatchedFromGate: s.isDispatchedFromGate,
        isEodSettled: s.isEodSettled,
        stops,
      };
    });

    const shiftRow = shiftRows[0];
    const rules = tenantRow?.rules;

    return {
      permissions: perms,
      workflowRules: {
        strictFefoEnabled: rules?.strictFefoEnabled ?? true,
        allowNegativeStockBilling: rules?.allowNegativeStockBilling ?? false,
        softLockExpiryMinutes: rules?.softLockExpiryMinutes ?? 240,
        creditLimitHardBlock: rules?.creditLimitHardBlock ?? false,
      },
      kpis: {
        todayCounterBillsCount: todayCounterAgg?.billsCount ?? 0,
        todayCounterSalesRs: todayCounterAgg?.salesSum ?? "0.00",
        readyToDispatchOrdersCount: orders.filter((o) => o.fulfillmentStatus === "SOFT_LOCKED_PENDING" || o.fulfillmentStatus === "APPROVED_FOR_PICKING").length,
        activeSoftLockUnits: fromScale4(totalActiveSoftLockUnits),
        inTransitLoadSheetsCount: loadSheets.filter((l) => l.isDispatchedFromGate && !l.isEodSettled).length,
        pendingEpodStopsCount,
        pendingEpodCodRs: fromCents(pendingEpodCodCents),
      },
      activeShift: shiftRow
        ? {
            id: shiftRow.id,
            shiftNumber: shiftRow.shiftNumber,
            warehouseStoreId: shiftRow.warehouseStoreId,
            warehouseName: whMap.get(shiftRow.warehouseStoreId) ?? "Counter",
            openingFloatCash: shiftRow.openingFloatCash,
            systemExpectedCash: shiftRow.systemExpectedCash,
            openedAt: shiftRow.openedAt.toISOString(),
          }
        : null,
      warehouses: whRows.map((w) => ({
        id: w.id,
        warehouseCode: w.warehouseCode,
        warehouseName: w.warehouseName,
        warehouseType: w.warehouseType,
        vehiclePlateNumber: w.vehiclePlateNumber,
        assignedVehicleUserId: w.assignedVehicleUserId,
        assignedDriverName: w.assignedVehicleUserId ? (userMap.get(w.assignedVehicleUserId) ?? null) : null,
      })),
      beats: beatRows.map((b) => ({ id: b.id, beatCode: b.beatCode, beatName: b.beatName })),
      drivers: driverRows,
      shops,
      orders,
      loadSheets,
    };
  });
}
