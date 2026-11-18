import { eq } from "drizzle-orm";
import { withTenantContext } from "../../../db";
import {
  inAppNotifications,
  systemAnnouncements,
} from "../../../db/schema/10-notifications-announcements";
import { dispatchNotification } from "../../../lib/notifications/dispatch";

export async function seedDemoNotificationsAndTicker(params: {
  tenantId: string;
  ownerUserId: string;
  retailerUserId: string;
  retailerCustomerId: string;
}): Promise<void> {
  const { tenantId, ownerUserId, retailerUserId, retailerCustomerId } = params;

  const hasData = await withTenantContext(tenantId, async (tx) => {
    const [existingAnn] = await tx
      .select({ id: systemAnnouncements.id })
      .from(systemAnnouncements)
      .where(eq(systemAnnouncements.tenantId, tenantId))
      .limit(1);

    if (!existingAnn) {
      await tx.insert(systemAnnouncements).values({
        tenantId,
        createdByUserId: ownerUserId,
        title: "MAINTENANCE",
        message:
          "Scheduled warehouse sync & billing backup tonight 11:30 PM - 12:00 AM. Please save open POS bills before cutoff.",
        severity: "URGENT",
        audience: "ALL_USERS",
        isActive: true,
        isDismissible: false,
        priorityOrder: 1,
      });
    }

    const [existingNotif] = await tx
      .select({ id: inAppNotifications.id })
      .from(inAppNotifications)
      .where(eq(inAppNotifications.tenantId, tenantId))
      .limit(1);

    return Boolean(existingNotif);
  });

  if (hasData) {
    return;
  }

  await dispatchNotification({
    tenantId,
    eventType: "ORDER_PLACED",
    severity: "INFO",
    title: "New Order Placed #SO-1042",
    message:
      "Nadeem Kirana Store placed a wholesale order for 12 cartons (Rs. 24,800).",
    targetRoles: ["OWNER_CEO", "OPERATIONS_MANAGER", "ORDER_TAKER_SFA"],
    entityType: "SALES_ORDER",
    actionUrl: "/company/orders",
  });

  await dispatchNotification({
    tenantId,
    eventType: "ORDER_REJECTED",
    severity: "WARNING",
    title: "Order #SO-1039 Rejected",
    message:
      "Order rejected: Credit aging limit exceeded on overdue bill INV-882.",
    recipientUserIds: [retailerUserId],
    linkedCustomerId: retailerCustomerId,
    entityType: "SALES_ORDER",
    actionUrl: "/portal/orders",
  });

  for (const snippet of [
    "Assalam o Alaikum, checking stock for Oil 1L.",
    "Need 5 more cartons added before tomorrow morning van dispatch.",
    "Please confirm credit invoice #INV-882 receipt.",
  ]) {
    await dispatchNotification({
      tenantId,
      eventType: "CHAT_MESSAGE",
      severity: "INFO",
      title: "New message from Nadeem Kirana Store",
      message: snippet,
      recipientUserIds: [ownerUserId],
      entityType: "CHAT_THREAD",
      groupKey: "CHAT:demo-thread-001",
      senderLabel: "Nadeem Kirana Store",
      actionUrl: "/company/retailers",
    });
  }
}
