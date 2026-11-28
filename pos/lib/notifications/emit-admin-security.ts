import { dispatchNotificationSafe } from "./dispatch";

export async function emitApprovalResolvedNotifications(params: {
  tenantId: string;
  actorUserId: string;
  actorName: string;
  approvalId: string;
  actionType: string;
  decision: "APPROVED" | "REJECTED";
  requestedByUserId: string;
  referenceEntityTable: string;
  referenceEntityId: string;
  orderNumber?: string | null;
  customerId?: string | null;
  reason?: string | null;
}): Promise<void> {
  const isApproved = params.decision === "APPROVED";
  const isCreditHoldOrder =
    params.actionType === "CREDIT_GATE_HOLD_OVERRIDE" &&
    params.referenceEntityTable === "sales_orders";
  const why = params.reason ? ` Note: ${params.reason}` : "";
  const label = params.orderNumber ?? params.actionType.replaceAll("_", " ");

  const jobs: Array<Promise<unknown>> = [
    dispatchNotificationSafe({
      tenantId: params.tenantId,
      eventType: isCreditHoldOrder
        ? isApproved
          ? "ORDER_APPROVED"
          : "ORDER_REJECTED"
        : "OVERRIDE_DECISION",
      severity: isApproved ? "SUCCESS" : "WARNING",
      title: `Approval ${isApproved ? "Approved" : "Rejected"}: ${label}`,
      message: `${params.actorName} ${isApproved ? "approved" : "rejected"} your ${params.actionType.replaceAll("_", " ")} request (${label}).${why}`,
      recipientUserIds: [params.requestedByUserId],
      targetRoles: isCreditHoldOrder && isApproved ? ["WAREHOUSE_MANAGER"] : undefined,
      excludeUserIds: [params.actorUserId],
      entityType: isCreditHoldOrder ? "SALES_ORDER" : "MAKER_CHECKER_APPROVAL",
      entityId: isCreditHoldOrder ? params.referenceEntityId : params.approvalId,
      actionUrl: isCreditHoldOrder
        ? "/company/sales?view=queue"
        : "/company/rbac?tab=APPROVALS",
    }),
  ];

  if (isCreditHoldOrder && params.customerId) {
    jobs.push(
      dispatchNotificationSafe({
        tenantId: params.tenantId,
        eventType: isApproved ? "ORDER_APPROVED" : "ORDER_REJECTED",
        severity: isApproved ? "SUCCESS" : "WARNING",
        title: `Order ${isApproved ? "Approved" : "Rejected"}: ${label}`,
        message: isApproved
          ? `Your order ${label} has been approved for picking and dispatch.`
          : `Your order ${label} could not be approved.${why}`,
        linkedCustomerId: params.customerId,
        excludeUserIds: [params.actorUserId],
        entityType: "SALES_ORDER",
        entityId: params.referenceEntityId,
        actionUrl: "/portal/orders",
      })
    );
  }

  await Promise.all(jobs);
}

export async function emitUserOverridesChangedNotification(params: {
  tenantId: string;
  actorUserId: string;
  actorName: string;
  targetUserId: string;
  membershipId: string;
  overridesCount: number;
}): Promise<void> {
  await dispatchNotificationSafe({
    tenantId: params.tenantId,
    eventType: "SYSTEM_BROADCAST",
    severity: "INFO",
    title: "Workspace Permissions Updated",
    message: `${params.actorName} updated your workspace access (${params.overridesCount} custom override(s)). Changes apply immediately.`,
    recipientUserIds: [params.targetUserId],
    targetRoles: ["OWNER_CEO"],
    excludeUserIds: [params.actorUserId],
    entityType: "TENANT_MEMBERSHIP",
    entityId: params.membershipId,
    actionUrl: "/company/rbac?tab=OVERRIDES",
  });
}

export async function emitStaffGovernanceNotification(
  event:
    | {
        kind: "ONBOARDED";
        tenantId: string;
        actorUserId: string;
        targetUserId: string;
        membershipId: string;
        brandName: string;
        roleType: string;
      }
    | {
        kind: "SUSPENDED";
        tenantId: string;
        actorUserId: string;
        actorName: string;
        membershipId: string;
        roleType: string;
        reason?: string | null;
      }
    | {
        kind: "ASSIGNMENT";
        tenantId: string;
        actorUserId: string;
        actorName: string;
        targetUserId: string;
        targetId: string;
        targetLabel: string;
      }
): Promise<void> {
  if (event.kind === "ONBOARDED") {
    await dispatchNotificationSafe({
      tenantId: event.tenantId,
      eventType: "SYSTEM_BROADCAST",
      severity: "SUCCESS",
      title: `Welcome to ${event.brandName}`,
      message: `Your ${event.roleType.replaceAll("_", " ")} account is active and ready.`,
      recipientUserIds: [event.targetUserId],
      excludeUserIds: [event.actorUserId],
      entityType: "TENANT_MEMBERSHIP",
      entityId: event.membershipId,
      actionUrl: "/company",
    });
    return;
  }

  if (event.kind === "SUSPENDED") {
    const why = event.reason ? ` Reason: ${event.reason}` : "";
    await dispatchNotificationSafe({
      tenantId: event.tenantId,
      eventType: "SYSTEM_BROADCAST",
      severity: "WARNING",
      title: "Staff Account Suspended",
      message: `${event.actorName} suspended a ${event.roleType.replaceAll("_", " ")} account and revoked its active sessions.${why}`,
      targetRoles: ["OWNER_CEO"],
      excludeUserIds: [event.actorUserId],
      entityType: "TENANT_MEMBERSHIP",
      entityId: event.membershipId,
      actionUrl: "/company/staff",
    });
    return;
  }

  await dispatchNotificationSafe({
    tenantId: event.tenantId,
    eventType: "SYSTEM_BROADCAST",
    severity: "INFO",
    title: `Assigned: ${event.targetLabel}`,
    message: `${event.actorName} assigned you to ${event.targetLabel}.`,
    recipientUserIds: [event.targetUserId],
    excludeUserIds: [event.actorUserId],
    entityType: "FIELD_ASSIGNMENT",
    entityId: event.targetId,
    actionUrl: "/company/sales",
  });
}

export async function emitSecurityAlertNotification(
  event:
    | {
        kind: "SESSION_REVOKED";
        tenantId: string;
        actorUserId: string;
        actorName: string;
        targetUserId: string;
        revokedCount: number;
      }
    | {
        kind: "AUTH_BRUTE_FORCE";
        tenantId: string;
        targetUserId: string;
        identifier: string;
        reason: string;
        ipAddress: string | null;
      }
    | {
        kind: "PIN_FAILURE_ALERT";
        tenantId: string;
        actorUserId: string | null;
        failedAttempts: number;
      }
): Promise<void> {
  if (event.kind === "SESSION_REVOKED") {
    if (event.targetUserId === event.actorUserId) return;
    await dispatchNotificationSafe({
      tenantId: event.tenantId,
      eventType: "SYSTEM_BROADCAST",
      severity: "WARNING",
      title: "Active Login Sessions Revoked",
      message: `${event.actorName} force-revoked ${event.revokedCount} active session(s) for another staff account.`,
      targetRoles: ["OWNER_CEO"],
      excludeUserIds: [event.actorUserId],
      entityType: "SECURITY_SESSION",
      entityId: event.targetUserId,
      actionUrl: "/company/logs?tab=SESSIONS",
    });
    return;
  }

  if (event.kind === "AUTH_BRUTE_FORCE") {
    const ipTxt = event.ipAddress ? ` from ${event.ipAddress}` : "";
    await dispatchNotificationSafe({
      tenantId: event.tenantId,
      eventType: "SYSTEM_BROADCAST",
      severity: "URGENT",
      title: "Repeated Failed Login Attempts",
      message: `Multiple failed sign-ins (${event.reason}) detected for "${event.identifier}"${ipTxt}.`,
      targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER"],
      entityType: "SECURITY_AUTH",
      entityId: event.targetUserId,
      groupKey: `SEC_FAIL:${event.targetUserId}`,
      actionUrl: "/company/logs?tab=AUDIT",
    });
    return;
  }

  await dispatchNotificationSafe({
    tenantId: event.tenantId,
    eventType: "SYSTEM_BROADCAST",
    severity: "URGENT",
    title: "Manager Override PIN Failure Alert",
    message: `${event.failedAttempts} consecutive invalid Manager Override PIN attempts detected at POS/Order Desk.`,
    targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER"],
    entityType: "SECURITY_PIN",
    entityId: event.actorUserId ?? event.tenantId,
    groupKey: `SEC_PIN:${event.actorUserId ?? event.tenantId}`,
    actionUrl: "/company/logs?tab=AUDIT",
  });
}
