import { pgClient } from "@/db/client";
import { pgJson, pgText, pgUuid } from "@/db/single-rtt";
import type { CreditGateStatus } from "@/lib/company/sales/sales-types";
import { dispatchNotificationSafe } from "./dispatch";

const LOW_STOCK_BASE_THRESHOLD = 10;

export interface PreemptedOrderSummary {
  orderId: string;
  orderNumber: string;
  bookedByUserId: string | null;
}

export async function emitLowStockAlertsIfNeeded(params: {
  tenantId: string;
  warehouseId: string;
  warehouseName: string;
  productIds: readonly string[];
}): Promise<void> {
  const uniqueIds = [...new Set(params.productIds.filter(Boolean))];
  if (uniqueIds.length === 0) return;

  const rows = await pgClient<
    Array<{
      productId: string;
      productName: string;
      skuCode: string;
      baseUom: string;
      remainingQty: string;
    }>
  >`
    /*typed_1rtt*/
    WITH _rls AS MATERIALIZED (
      SELECT set_config('app.current_tenant_id', ${pgText(params.tenantId)}, true) AS ok
    )
    SELECT
      p.id AS "productId",
      p.product_name AS "productName",
      p.sku_code AS "skuCode",
      p.base_uom AS "baseUom",
      COALESCE(SUM(sb.quantity_in_base_uom), 0)::text AS "remainingQty"
    FROM _rls
    CROSS JOIN products p
    LEFT JOIN stock_balances sb
      ON sb.tenant_id = ${pgUuid(params.tenantId)}
      AND sb.warehouse_id = ${pgUuid(params.warehouseId)}
      AND sb.product_id = p.id
      AND sb.ownership_type = 'DISTRIBUTOR_OWN'
      AND sb.stock_bucket = 'SALEABLE'
    WHERE _rls.ok IS NOT NULL
      AND p.tenant_id = ${pgUuid(params.tenantId)}
      AND p.id::text IN (SELECT jsonb_array_elements_text(${pgJson(uniqueIds)}))
    GROUP BY p.id, p.product_name, p.sku_code, p.base_uom
  `;

  await Promise.all(
    rows
      .filter((r) => Number(r.remainingQty) <= LOW_STOCK_BASE_THRESHOLD)
      .map((r) => {
        const qty = Math.max(0, Number(r.remainingQty));
        const outOfStock = qty <= 0;
        return dispatchNotificationSafe({
          tenantId: params.tenantId,
          eventType: "LOW_STOCK_ALERT",
          severity: outOfStock ? "CRITICAL" : "WARNING",
          title: outOfStock
            ? `Out of Stock: ${r.productName}`
            : `Low Stock (${qty} ${r.baseUom}): ${r.productName}`,
          message: outOfStock
            ? `${r.productName} (${r.skuCode}) reached 0 saleable units in ${params.warehouseName}. Replenish immediately.`
            : `${r.productName} (${r.skuCode}) is down to ${qty} ${r.baseUom} in ${params.warehouseName}.`,
          targetRoles: [
            "OWNER_CEO",
            "OPERATIONS_MANAGER",
            "PROCUREMENT_OFFICER",
            "WAREHOUSE_MANAGER",
          ],
          entityType: "PRODUCT",
          entityId: r.productId,
          groupKey: `LOW_STOCK:${params.warehouseId}:${r.productId}`,
          actionUrl: outOfStock
            ? "/company/inventory?stock=OUT_OF_STOCK"
            : "/company/inventory",
        });
      })
  );
}

export async function emitSaleOrOrderNotifications(params: {
  tenantId: string;
  actorUserId: string;
  actorName: string;
  mode: "DESK_SALE" | "VAN_SALE" | "BOOK_ORDER";
  orderId: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  isWalkIn: boolean;
  warehouseId: string;
  warehouseName: string;
  netPayableAmount: string;
  creditGateStatus: CreditGateStatus;
  managerPinUserId: string | null;
  floorBreachedByPin: boolean;
  preemptedOrders: readonly PreemptedOrderSummary[];
  deductedProductIds: readonly string[];
}): Promise<void> {
  const jobs: Array<Promise<unknown>> = [];

  if (params.creditGateStatus.startsWith("HELD_")) {
    const reason = params.creditGateStatus.replaceAll("_", " ");
    jobs.push(
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "CREDIT_HOLD",
        severity: "URGENT",
        title: `Credit Approval Needed: ${params.orderNumber}`,
        message: `${params.customerName} order ${params.orderNumber} (Rs. ${params.netPayableAmount}) placed on ${reason} by ${params.actorName}.`,
        targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER"],
        excludeUserIds: [params.actorUserId],
        entityType: "SALES_ORDER",
        entityId: params.orderId,
        groupKey: `CREDIT_HOLD:${params.orderId}`,
        actionUrl: "/company/rbac?tab=APPROVALS",
      })
    );
  } else if (params.mode === "BOOK_ORDER") {
    jobs.push(
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "ORDER_PLACED",
        severity: "INFO",
        title: `New Order Booked ${params.orderNumber}`,
        message: `${params.customerName} order for Rs. ${params.netPayableAmount} booked by ${params.actorName} (${params.warehouseName}).`,
        targetRoles: [
          "OWNER_CEO",
          "OPERATIONS_MANAGER",
          "WAREHOUSE_MANAGER",
          "BILLING_OPERATOR_POS",
        ],
        excludeUserIds: [params.actorUserId],
        entityType: "SALES_ORDER",
        entityId: params.orderId,
        actionUrl: "/company/sales?view=queue",
      })
    );
    if (!params.isWalkIn) {
      jobs.push(
        dispatchNotificationSafe({
          tenantId: params.tenantId,
          eventType: "ORDER_PLACED",
          severity: "INFO",
          title: `Order Confirmed ${params.orderNumber}`,
          message: `Your order ${params.orderNumber} for Rs. ${params.netPayableAmount} is confirmed and stock is reserved.`,
          linkedCustomerId: params.customerId,
          excludeUserIds: [params.actorUserId],
          entityType: "SALES_ORDER",
          entityId: params.orderId,
          actionUrl: "/portal/orders",
        })
      );
    }
  }

  if (
    params.managerPinUserId &&
    (params.floorBreachedByPin || params.creditGateStatus === "MANAGER_OVERRIDDEN")
  ) {
    const kind = params.floorBreachedByPin ? "Floor MSP" : "Credit Gate";
    jobs.push(
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: params.floorBreachedByPin
          ? "FLOOR_OVERRIDE_REQUEST"
          : "OVERRIDE_DECISION",
        severity: "WARNING",
        title: `Manager PIN Override (${kind}) · ${params.orderNumber}`,
        message: `${params.actorName} applied a Manager PIN ${kind} override on ${params.customerName} (${params.orderNumber}, Rs. ${params.netPayableAmount}).`,
        targetRoles: ["OWNER_CEO"],
        excludeUserIds: [params.managerPinUserId],
        entityType: "SALES_ORDER",
        entityId: params.orderId,
        actionUrl: "/company/rbac?tab=APPROVALS",
      })
    );
  }

  for (const pre of params.preemptedOrders) {
    jobs.push(
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "SOFT_LOCK_PREEMPTED",
        severity: "WARNING",
        title: `Soft-Lock Preempted: ${pre.orderNumber}`,
        message: `Counter POS (${params.orderNumber}) preempted reserved stock from ${pre.orderNumber}. Order moved to Backordered.`,
        recipientUserIds: [pre.bookedByUserId],
        targetRoles: ["OPERATIONS_MANAGER"],
        excludeUserIds: [params.actorUserId],
        entityType: "SALES_ORDER",
        entityId: pre.orderId,
        groupKey: `PREEMPT:${pre.orderId}`,
        actionUrl: "/company/sales?view=queue",
      })
    );
  }

  jobs.push(
    emitLowStockAlertsIfNeeded({
      tenantId: params.tenantId,
      warehouseId: params.warehouseId,
      warehouseName: params.warehouseName,
      productIds: params.deductedProductIds,
    })
  );

  await Promise.all(jobs);
}

export async function emitOrderLifecycleNotifications(params: {
  tenantId: string;
  actorUserId: string;
  actorName: string;
  action:
    | "APPROVE_CREDIT_HOLD"
    | "CANCEL_RELEASE"
    | "PREEMPT_SOFT_LOCK"
    | "CONVERT_TO_DESK_INVOICE";
  orderId: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  bookedByUserId: string | null;
  netPayableAmount: string;
  invoiceNumber?: string;
  reason?: string | null;
}): Promise<void> {
  const jobs: Array<Promise<unknown>> = [];

  if (params.action === "APPROVE_CREDIT_HOLD") {
    jobs.push(
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "ORDER_APPROVED",
        severity: "SUCCESS",
        title: `Credit Hold Approved: ${params.orderNumber}`,
        message: `${params.actorName} approved ${params.orderNumber} (${params.customerName}, Rs. ${params.netPayableAmount}) for picking & dispatch.`,
        recipientUserIds: [params.bookedByUserId],
        targetRoles: ["WAREHOUSE_MANAGER"],
        excludeUserIds: [params.actorUserId],
        entityType: "SALES_ORDER",
        entityId: params.orderId,
        actionUrl: "/company/sales?view=queue",
      }),
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "ORDER_APPROVED",
        severity: "SUCCESS",
        title: `Order Approved: ${params.orderNumber}`,
        message: `Your order ${params.orderNumber} (Rs. ${params.netPayableAmount}) has been approved for warehouse picking.`,
        linkedCustomerId: params.customerId,
        excludeUserIds: [params.actorUserId],
        entityType: "SALES_ORDER",
        entityId: params.orderId,
        actionUrl: "/portal/orders",
      })
    );
  } else if (params.action === "CANCEL_RELEASE") {
    const why = params.reason ? ` Reason: ${params.reason}` : "";
    jobs.push(
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "ORDER_REJECTED",
        severity: "WARNING",
        title: `Order Cancelled: ${params.orderNumber}`,
        message: `${params.actorName} cancelled ${params.orderNumber} (${params.customerName}) and released soft-locked stock.${why}`,
        recipientUserIds: [params.bookedByUserId],
        excludeUserIds: [params.actorUserId],
        entityType: "SALES_ORDER",
        entityId: params.orderId,
        actionUrl: "/company/sales?view=queue",
      }),
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "ORDER_REJECTED",
        severity: "WARNING",
        title: `Order Cancelled: ${params.orderNumber}`,
        message: `Your order ${params.orderNumber} was cancelled.${why}`,
        linkedCustomerId: params.customerId,
        excludeUserIds: [params.actorUserId],
        entityType: "SALES_ORDER",
        entityId: params.orderId,
        actionUrl: "/portal/orders",
      })
    );
  } else if (params.action === "PREEMPT_SOFT_LOCK") {
    jobs.push(
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "SOFT_LOCK_PREEMPTED",
        severity: "WARNING",
        title: `Soft-Lock Preempted: ${params.orderNumber}`,
        message: `${params.actorName} preempted reserved stock on ${params.orderNumber} (${params.customerName}) for priority counter billing.`,
        recipientUserIds: [params.bookedByUserId],
        targetRoles: ["OPERATIONS_MANAGER"],
        excludeUserIds: [params.actorUserId],
        entityType: "SALES_ORDER",
        entityId: params.orderId,
        groupKey: `PREEMPT:${params.orderId}`,
        actionUrl: "/company/sales?view=queue",
      })
    );
  } else if (params.action === "CONVERT_TO_DESK_INVOICE") {
    jobs.push(
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "ORDER_DELIVERED",
        severity: "SUCCESS",
        title: `Invoiced at Desk: ${params.invoiceNumber ?? params.orderNumber}`,
        message: `Order ${params.orderNumber} (${params.customerName}, Rs. ${params.netPayableAmount}) was converted to Desk Invoice ${params.invoiceNumber ?? ""}.`,
        recipientUserIds: [params.bookedByUserId],
        excludeUserIds: [params.actorUserId],
        entityType: "SALES_ORDER",
        entityId: params.orderId,
        actionUrl: "/company/sales?view=queue",
      }),
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "ORDER_DELIVERED",
        severity: "SUCCESS",
        title: `Invoice Issued: ${params.invoiceNumber ?? params.orderNumber}`,
        message: `Your order ${params.orderNumber} has been billed as Invoice ${params.invoiceNumber ?? ""} (Rs. ${params.netPayableAmount}).`,
        linkedCustomerId: params.customerId,
        excludeUserIds: [params.actorUserId],
        entityType: "SALES_ORDER",
        entityId: params.orderId,
        actionUrl: "/portal/orders",
      })
    );
  }

  await Promise.all(jobs);
}
