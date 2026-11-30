export type NotificationSeverity =
  | "INFO"
  | "SUCCESS"
  | "WARNING"
  | "URGENT"
  | "CRITICAL";

export type NotificationEventType =
  | "ORDER_PLACED"
  | "ORDER_APPROVED"
  | "ORDER_REJECTED"
  | "ORDER_DISPATCHED"
  | "ORDER_DELIVERED"
  | "CREDIT_HOLD"
  | "SOFT_LOCK_PREEMPTED"
  | "FLOOR_OVERRIDE_REQUEST"
  | "OVERRIDE_DECISION"
  | "CLAIM_SUBMITTED"
  | "CLAIM_APPROVED"
  | "CLAIM_REJECTED"
  | "PAYMENT_RECEIPT"
  | "PDC_BOUNCED"
  | "LOW_STOCK_ALERT"
  | "EXPIRY_WARNING"
  | "CHAT_MESSAGE"
  | "SYSTEM_BROADCAST";

export type AnnouncementAudience =
  | "ALL_USERS"
  | "COMPANY_STAFF_ONLY"
  | "CUSTOMERS_ONLY"
  | "SELECTED_USERS";

export interface AnnouncementRecipientOptionDto {
  userId: string;
  label: string;
  sublabel: string;
  kind: "STAFF" | "CUSTOMER";
}

export interface NotificationItemDto {
  id: string;
  eventType: NotificationEventType;
  severity: NotificationSeverity;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  actionUrl: string | null;
  groupKey: string | null;
  aggregateCount: number;
  metadata: Record<string, unknown> | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationSummaryDto {
  unreadTotal: number;
  items: NotificationItemDto[];
}

export interface AnnouncementItemDto {
  id: string;
  tenantId: string | null;
  title: string;
  message: string;
  severity: NotificationSeverity;
  audience: AnnouncementAudience;
  targetUserIds?: string[] | null;
  targetRecipients?: AnnouncementRecipientOptionDto[];
  actionUrl?: string | null;
  isActive: boolean;
  isDismissible: boolean;
  startsAt: string | null;
  endsAt: string | null;
  priorityOrder: number;
  createdAt: string;
}

export type NotificationReadFilter = "all" | "unread" | "read";

export type NotificationCategoryFilter =
  | "ALL"
  | "CHAT"
  | "ORDERS"
  | "CLAIMS"
  | "FINANCE"
  | "INVENTORY"
  | "SYSTEM";

export interface NotificationInboxQueryOptions {
  limit?: number;
  offset?: number;
  status?: NotificationReadFilter;
  category?: NotificationCategoryFilter;
  search?: string;
}

export interface NotificationInboxPageDto {
  unreadTotal: number;
  totalMatched: number;
  hasMore: boolean;
  items: NotificationItemDto[];
}
