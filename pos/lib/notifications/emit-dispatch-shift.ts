import { dispatchNotificationSafe } from "./dispatch";

export type DispatchOrShiftEvent =
  | {
      kind: "LOAD_SHEET_CREATED";
      tenantId: string;
      actorUserId: string;
      loadSheetId: string;
      loadSheetNumber: string;
      driverUserId: string;
      vehiclePlateNumber: string | null;
      invoicesCount: number;
    }
  | {
      kind: "GATE_DISPATCHED";
      tenantId: string;
      actorUserId: string;
      loadSheetId: string;
      loadSheetNumber: string;
      driverUserId: string;
      stops: ReadonlyArray<{
        orderId: string;
        orderNumber: string;
        customerId: string;
        bookedByUserId: string | null;
        netPayableAmount: string;
      }>;
    }
  | {
      kind: "EPOD_STOP";
      tenantId: string;
      actorUserId: string;
      actorName: string;
      invoiceId: string;
      invoiceNumber: string;
      orderNumber: string;
      customerId: string;
      customerName: string;
      bookedByUserId: string | null;
      isRejected: boolean;
      codCollectedRs: string;
    }
  | {
      kind: "POS_SHIFT_VARIANCE";
      tenantId: string;
      actorUserId: string;
      actorName: string;
      shiftId: string;
      shiftNumber: string;
      varianceRs: string;
    };

export async function emitDispatchAndShiftNotifications(
  event: DispatchOrShiftEvent
): Promise<void> {
  if (event.kind === "LOAD_SHEET_CREATED") {
    const veh = event.vehiclePlateNumber ? ` (${event.vehiclePlateNumber})` : "";
    await dispatchNotificationSafe({
      tenantId: event.tenantId,
      eventType: "ORDER_DISPATCHED",
      severity: "INFO",
      title: `Load Sheet Assigned: ${event.loadSheetNumber}`,
      message: `${event.invoicesCount} delivery stop(s) assigned on Load Sheet ${event.loadSheetNumber}${veh}. Ready for warehouse gate check.`,
      recipientUserIds: [event.driverUserId],
      excludeUserIds: [event.actorUserId],
      entityType: "DISPATCH_LOAD_SHEET",
      entityId: event.loadSheetId,
      actionUrl: "/company/sales?view=dispatch",
    });
    return;
  }

  if (event.kind === "GATE_DISPATCHED") {
    const jobs: Array<Promise<unknown>> = [
      dispatchNotificationSafe({
        tenantId: event.tenantId,
        eventType: "ORDER_DISPATCHED",
        severity: "INFO",
        title: `Gate Released: ${event.loadSheetNumber}`,
        message: `Load Sheet ${event.loadSheetNumber} (${event.stops.length} stops) is now In Transit.`,
        recipientUserIds: [event.driverUserId],
        excludeUserIds: [event.actorUserId],
        entityType: "DISPATCH_LOAD_SHEET",
        entityId: event.loadSheetId,
        actionUrl: "/company/sales?view=dispatch",
      }),
    ];
    for (const stop of event.stops) {
      if (stop.bookedByUserId) {
        jobs.push(
          dispatchNotificationSafe({
            tenantId: event.tenantId,
            eventType: "ORDER_DISPATCHED",
            severity: "INFO",
            title: `Order Dispatched: ${stop.orderNumber}`,
            message: `${stop.orderNumber} (Rs. ${stop.netPayableAmount}) departed warehouse gate on ${event.loadSheetNumber}.`,
            recipientUserIds: [stop.bookedByUserId],
            excludeUserIds: [event.actorUserId],
            entityType: "SALES_ORDER",
            entityId: stop.orderId,
            actionUrl: "/company/sales?view=dispatch",
          })
        );
      }
      jobs.push(
        dispatchNotificationSafe({
          tenantId: event.tenantId,
          eventType: "ORDER_DISPATCHED",
          severity: "INFO",
          title: `Out for Delivery: ${stop.orderNumber}`,
          message: `Your order ${stop.orderNumber} (Rs. ${stop.netPayableAmount}) is out for delivery on Load Sheet ${event.loadSheetNumber}.`,
          linkedCustomerId: stop.customerId,
          excludeUserIds: [event.actorUserId],
          entityType: "SALES_ORDER",
          entityId: stop.orderId,
          actionUrl: "/portal/orders",
        })
      );
    }
    await Promise.all(jobs);
    return;
  }

  if (event.kind === "EPOD_STOP") {
    if (event.isRejected) {
      await dispatchNotificationSafe({
        tenantId: event.tenantId,
        eventType: "ORDER_REJECTED",
        severity: "URGENT",
        title: `Doorstep Rejection: ${event.invoiceNumber}`,
        message: `${event.customerName} rejected delivery of ${event.invoiceNumber} (${event.orderNumber}). Stock & GL reversed by ${event.actorName}.`,
        recipientUserIds: [event.bookedByUserId],
        targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER"],
        excludeUserIds: [event.actorUserId],
        entityType: "SALES_INVOICE",
        entityId: event.invoiceId,
        actionUrl: "/company/sales?view=dispatch",
      });
      return;
    }
    const codNum = Number(event.codCollectedRs);
    const codNote = codNum > 0 ? ` COD collected: Rs. ${event.codCollectedRs}.` : "";
    const jobs: Array<Promise<unknown>> = [
      dispatchNotificationSafe({
        tenantId: event.tenantId,
        eventType: "ORDER_DELIVERED",
        severity: "SUCCESS",
        title: `Delivered: ${event.invoiceNumber}`,
        message: `${event.customerName} received ${event.invoiceNumber} (${event.orderNumber}).${codNote}`,
        recipientUserIds: [event.bookedByUserId],
        excludeUserIds: [event.actorUserId],
        entityType: "SALES_INVOICE",
        entityId: event.invoiceId,
        actionUrl: "/company/sales?view=dispatch",
      }),
      dispatchNotificationSafe({
        tenantId: event.tenantId,
        eventType: "ORDER_DELIVERED",
        severity: "SUCCESS",
        title: `Delivery Completed: ${event.invoiceNumber}`,
        message: `Your delivery ${event.invoiceNumber} has been confirmed.${codNote}`,
        linkedCustomerId: event.customerId,
        excludeUserIds: [event.actorUserId],
        entityType: "SALES_INVOICE",
        entityId: event.invoiceId,
        actionUrl: "/portal/orders",
      }),
    ];
    if (codNum > 0) {
      jobs.push(
        dispatchNotificationSafe({
          tenantId: event.tenantId,
          eventType: "PAYMENT_RECEIPT",
          severity: "INFO",
          title: `Field COD Pending EOD (${event.actorName})`,
          message: `${event.actorName} collected Rs. ${event.codCollectedRs} COD on ${event.invoiceNumber} (${event.customerName}). Awaiting EOD cashier handover.`,
          targetRoles: ["FINANCE_CASHIER"],
          excludeUserIds: [event.actorUserId],
          entityType: "SALES_INVOICE",
          entityId: event.invoiceId,
          groupKey: `PENDING_EOD:${event.actorUserId}`,
          actionUrl: "/company/finance?tab=EOD",
        })
      );
    }
    await Promise.all(jobs);
    return;
  }

  const varNum = Number(event.varianceRs);
  await dispatchNotificationSafe({
    tenantId: event.tenantId,
    eventType: "SYSTEM_BROADCAST",
    severity: varNum < 0 ? "URGENT" : "WARNING",
    title: `POS Shift Cash Variance: ${event.shiftNumber}`,
    message: `${event.actorName} closed ${event.shiftNumber} with a cash variance of Rs. ${event.varianceRs}.`,
    targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER", "FINANCE_CASHIER"],
    excludeUserIds: [event.actorUserId],
    entityType: "POS_SHIFT",
    entityId: event.shiftId,
    actionUrl: "/company/finance?tab=ROZNAMCHA",
  });
}
