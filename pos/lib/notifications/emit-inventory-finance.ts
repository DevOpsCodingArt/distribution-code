import { dispatchNotificationSafe } from "./dispatch";

export async function emitBatchReceivedNotification(params: {
  tenantId: string;
  batchId: string;
  productName: string;
  batchLotNumber: string;
  expiryStatus: string;
  daysLeft: number | null;
  targetBucket: string;
}): Promise<void> {
  const isQuarantine = params.targetBucket === "QUARANTINE_INSPECTION";
  if (params.expiryStatus !== "SHORT" && params.expiryStatus !== "EXPIRED" && !isQuarantine) {
    return;
  }

  const isExpired = params.expiryStatus === "EXPIRED";
  const detail = isExpired
    ? "is expired and routed to Quarantine."
    : params.daysLeft !== null
      ? `has short shelf life (${params.daysLeft}d remaining, bucket: ${params.targetBucket}).`
      : `was routed to ${params.targetBucket}.`;

  await dispatchNotificationSafe({
    tenantId: params.tenantId,
    eventType: "EXPIRY_WARNING",
    severity: isExpired ? "CRITICAL" : "WARNING",
    title: isExpired
      ? `Expired Batch Quarantined: ${params.productName}`
      : `Short-Expiry Batch Received: ${params.productName}`,
    message: `Lot #${params.batchLotNumber} for ${params.productName} ${detail}`,
    targetRoles: [
      "OWNER_CEO",
      "OPERATIONS_MANAGER",
      "WAREHOUSE_MANAGER",
      "CLAIMS_INSPECTOR",
    ],
    entityType: "INVENTORY_BATCH",
    entityId: params.batchId,
    groupKey: `EXPIRY_BATCH:${params.batchId}`,
    actionUrl: isExpired
      ? "/company/inventory?expiry=EXPIRED"
      : "/company/inventory?expiry=SHORT",
  });
}

export async function emitBatchExpiryActionNotification(params: {
  tenantId: string;
  actorUserId: string;
  actorName: string;
  batchId: string;
  productName: string;
  batchLotNumber: string;
  action: "BLOCK_EXPIRED" | "UNBLOCK_EXPIRED" | "UPDATE_CLEARANCE_RATE";
  clearanceRate: string | null;
}): Promise<void> {
  if (params.action === "BLOCK_EXPIRED") {
    await dispatchNotificationSafe({
      tenantId: params.tenantId,
      eventType: "EXPIRY_WARNING",
      severity: "URGENT",
      title: `Batch Blocked & Quarantined: ${params.productName}`,
      message: `${params.actorName} blocked Lot #${params.batchLotNumber} (${params.productName}) as expired and moved saleable stock to Quarantine.`,
      targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER", "CLAIMS_INSPECTOR"],
      excludeUserIds: [params.actorUserId],
      entityType: "INVENTORY_BATCH",
      entityId: params.batchId,
      groupKey: `EXPIRY_BATCH:${params.batchId}`,
      actionUrl: "/company/inventory?expiry=EXPIRED",
    });
    return;
  }

  if (params.action === "UPDATE_CLEARANCE_RATE" && params.clearanceRate) {
    await dispatchNotificationSafe({
      tenantId: params.tenantId,
      eventType: "EXPIRY_WARNING",
      severity: "INFO",
      title: `Clearance Rate Active: ${params.productName}`,
      message: `Lot #${params.batchLotNumber} (${params.productName}) now has clearance rate Rs. ${params.clearanceRate}. Push focus stock on POS & field beats.`,
      targetRoles: ["ORDER_TAKER_SFA", "VAN_SALESMAN", "BILLING_OPERATOR_POS"],
      excludeUserIds: [params.actorUserId],
      entityType: "INVENTORY_BATCH",
      entityId: params.batchId,
      groupKey: `EXPIRY_CLEARANCE:${params.batchId}`,
      actionUrl: "/company/sales",
    });
  }
}

export async function emitVanStockTransferNotification(params: {
  tenantId: string;
  actorUserId: string;
  toWarehouseId: string;
  toWarehouseName: string;
  assignedVehicleUserId: string | null;
  productName: string;
  transferredQty: string;
}): Promise<void> {
  if (!params.assignedVehicleUserId) return;
  const today = new Date().toISOString().slice(0, 10);
  await dispatchNotificationSafe({
    tenantId: params.tenantId,
    eventType: "SYSTEM_BROADCAST",
    severity: "INFO",
    title: `Van Stock Loaded: ${params.toWarehouseName}`,
    message: `Transferred ${params.transferredQty} base units of ${params.productName} into ${params.toWarehouseName}.`,
    recipientUserIds: [params.assignedVehicleUserId],
    excludeUserIds: [params.actorUserId],
    entityType: "WAREHOUSE",
    entityId: params.toWarehouseId,
    groupKey: `VAN_LOAD:${params.toWarehouseId}:${today}`,
    actionUrl: "/company/sales",
  });
}

export async function emitCustomerCollectionNotifications(params: {
  tenantId: string;
  actorUserId: string;
  actorName: string;
  collectionId: string;
  receiptNumber: string;
  customerId: string;
  customerName: string;
  paymentMode: string;
  amountCollected: string;
  verificationStatus: string;
}): Promise<void> {
  const isVerified = params.verificationStatus === "VERIFIED_IN_CASHIER_SAFE";
  const isPdc = params.paymentMode === "CHEQUE_PDC";
  const jobs: Array<Promise<unknown>> = [
    dispatchNotificationSafe({
      tenantId: params.tenantId,
      eventType: "PAYMENT_RECEIPT",
      severity: isVerified ? "SUCCESS" : "INFO",
      title: `${isVerified ? "Payment Receipt" : "Provisional Receipt"} ${params.receiptNumber}`,
      message: `Received Rs. ${params.amountCollected} (${params.paymentMode.replaceAll("_", " ")}) via ${params.actorName}.`,
      linkedCustomerId: params.customerId,
      excludeUserIds: [params.actorUserId],
      entityType: "PAYMENT_COLLECTION",
      entityId: params.collectionId,
      actionUrl: "/portal/khata",
    }),
  ];

  if (!isVerified) {
    jobs.push(
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "PAYMENT_RECEIPT",
        severity: "INFO",
        title: isPdc
          ? `Field Cheque Collected (${params.actorName})`
          : `Field Cash Pending EOD (${params.actorName})`,
        message: `${params.actorName} logged ${params.receiptNumber} for Rs. ${params.amountCollected} from ${params.customerName}.`,
        targetRoles: ["FINANCE_CASHIER", "OPERATIONS_MANAGER"],
        excludeUserIds: [params.actorUserId],
        entityType: "PAYMENT_COLLECTION",
        entityId: params.collectionId,
        groupKey: isPdc
          ? `PENDING_PDC:${params.actorUserId}`
          : `PENDING_EOD:${params.actorUserId}`,
        actionUrl: isPdc ? "/company/finance?tab=PDC" : "/company/finance?tab=EOD",
      })
    );
  }

  await Promise.all(jobs);
}

export async function emitPdcTransitionNotifications(params: {
  tenantId: string;
  actorUserId: string;
  chequeId: string;
  chequeNumber: string;
  chequeAmount: string;
  customerId: string;
  customerName: string;
  collectedByUserId: string | null;
  beatOrderTakerUserId: string | null;
  action: string;
  bounceReason?: string | null;
  bouncePenaltyRs?: string;
}): Promise<void> {
  if (params.action === "MARK_BOUNCED") {
    const reason = params.bounceReason ? ` (${params.bounceReason})` : "";
    const pen =
      Number(params.bouncePenaltyRs ?? 0) > 0
        ? ` Penalty Rs. ${params.bouncePenaltyRs} debited.`
        : "";
    await Promise.all([
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "PDC_BOUNCED",
        severity: "CRITICAL",
        title: `Cheque Bounced #${params.chequeNumber} · ${params.customerName}`,
        message: `Cheque #${params.chequeNumber} for Rs. ${params.chequeAmount} dishonored${reason}.${pen} Account placed on Bounce Lock.`,
        targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER"],
        recipientUserIds: [params.collectedByUserId, params.beatOrderTakerUserId],
        excludeUserIds: [params.actorUserId],
        entityType: "PDC_CHEQUE",
        entityId: params.chequeId,
        actionUrl: "/company/finance?tab=PDC",
      }),
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "PDC_BOUNCED",
        severity: "CRITICAL",
        title: `URGENT: Cheque #${params.chequeNumber} Dishonored`,
        message: `Cheque #${params.chequeNumber} for Rs. ${params.chequeAmount} was dishonored by the bank${reason}. Pending dispatches are paused.`,
        linkedCustomerId: params.customerId,
        excludeUserIds: [params.actorUserId],
        entityType: "PDC_CHEQUE",
        entityId: params.chequeId,
        actionUrl: "/portal/khata",
      }),
    ]);
    return;
  }

  if (params.action === "MARK_CLEARED") {
    await Promise.all([
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "PAYMENT_RECEIPT",
        severity: "SUCCESS",
        title: `Cheque Cleared #${params.chequeNumber}`,
        message: `Cheque #${params.chequeNumber} for Rs. ${params.chequeAmount} (${params.customerName}) cleared in bank and credited to Khata.`,
        recipientUserIds: [params.collectedByUserId],
        excludeUserIds: [params.actorUserId],
        entityType: "PDC_CHEQUE",
        entityId: params.chequeId,
        actionUrl: "/company/khata",
      }),
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: "PAYMENT_RECEIPT",
        severity: "SUCCESS",
        title: `Cheque Cleared #${params.chequeNumber}`,
        message: `Your cheque #${params.chequeNumber} for Rs. ${params.chequeAmount} has cleared and been credited to your Khata.`,
        linkedCustomerId: params.customerId,
        excludeUserIds: [params.actorUserId],
        entityType: "PDC_CHEQUE",
        entityId: params.chequeId,
        actionUrl: "/portal/khata",
      }),
    ]);
  }
}

export async function emitBounceLockLiftedNotification(params: {
  tenantId: string;
  actorUserId: string;
  actorName: string;
  customerId: string;
  customerName: string;
  beatOrderTakerUserId: string | null;
}): Promise<void> {
  await Promise.all([
    dispatchNotificationSafe({
      tenantId: params.tenantId,
      eventType: "OVERRIDE_DECISION",
      severity: "INFO",
      title: `Bounce Lock Lifted: ${params.customerName}`,
      message: `${params.actorName} lifted the cheque bounce lock on ${params.customerName}. Credit billing & dispatches may resume.`,
      targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER"],
      recipientUserIds: [params.beatOrderTakerUserId],
      excludeUserIds: [params.actorUserId],
      entityType: "CUSTOMER",
      entityId: params.customerId,
      actionUrl: "/company/khata",
    }),
    dispatchNotificationSafe({
      tenantId: params.tenantId,
      eventType: "OVERRIDE_DECISION",
      severity: "SUCCESS",
      title: "Account Bounce Lock Cleared",
      message: "Your account cheque bounce lock has been cleared. Ordering and dispatch access are restored.",
      linkedCustomerId: params.customerId,
      excludeUserIds: [params.actorUserId],
      entityType: "CUSTOMER",
      entityId: params.customerId,
      actionUrl: "/portal/khata",
    }),
  ]);
}

export async function emitEodHandoverNotification(params: {
  tenantId: string;
  actorUserId: string;
  actorName: string;
  handoverId: string;
  handoverNumber: string;
  fieldStaffUserId: string;
  physicalRs: string;
  shortageRs: string;
}): Promise<void> {
  const hasShortage = Number(params.shortageRs) > 0;
  await dispatchNotificationSafe({
    tenantId: params.tenantId,
    eventType: hasShortage ? "SYSTEM_BROADCAST" : "PAYMENT_RECEIPT",
    severity: hasShortage ? "URGENT" : "SUCCESS",
    title: hasShortage
      ? `EOD Cash Shortage: ${params.handoverNumber}`
      : `EOD Handover Verified: ${params.handoverNumber}`,
    message: hasShortage
      ? `${params.actorName} verified ${params.handoverNumber} (Rs. ${params.physicalRs} physical). Cash shortage of Rs. ${params.shortageRs} posted to staff ledger.`
      : `${params.actorName} verified your EOD cash handover ${params.handoverNumber} in full (Rs. ${params.physicalRs}).`,
    recipientUserIds: [params.fieldStaffUserId],
    targetRoles: hasShortage ? ["OWNER_CEO", "OPERATIONS_MANAGER"] : undefined,
    excludeUserIds: [params.actorUserId],
    entityType: "EOD_HANDOVER",
    entityId: params.handoverId,
    actionUrl: "/company/finance?tab=EOD",
  });
}
