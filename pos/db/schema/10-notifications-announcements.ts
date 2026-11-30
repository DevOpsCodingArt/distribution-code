import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  announcementAudienceEnum,
  notificationEventTypeEnum,
  notificationSeverityEnum,
  personaRoleTypeEnum,
} from "./00-enums";
import { globalUsers, tenants } from "./01-tenant-and-network";
import { customers } from "./06-customer-schemes-sales";

/**
 * 10.1 IN_APP_NOTIFICATIONS — Per-recipient notification ledger supporting
 * domain events (Order Placed/Rejected/Dispatched, Claims, Credit, Expiry)
 * and thread-coalesced `CHAT_MESSAGE` updates (`groupKey` + `aggregateCount`).
 */
export const inAppNotifications = pgTable(
  "in_app_notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    recipientUserId: uuid("recipient_user_id")
      .references(() => globalUsers.id, { onDelete: "cascade" })
      .notNull(),
    recipientRoleType: personaRoleTypeEnum("recipient_role_type"),
    linkedCustomerId: uuid("linked_customer_id").references(
      () => customers.id,
      { onDelete: "set null" }
    ),
    eventType: notificationEventTypeEnum("event_type").notNull(),
    severity: notificationSeverityEnum("severity").default("INFO").notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    message: text("message").notNull(),
    entityType: varchar("entity_type", { length: 50 }),
    entityId: uuid("entity_id"),
    actionUrl: varchar("action_url", { length: 255 }),
    groupKey: varchar("group_key", { length: 120 }),
    aggregateCount: integer("aggregate_count").default(1).notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    isRead: boolean("is_read").default(false).notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_notifications_recipient_unread").on(
      table.tenantId,
      table.recipientUserId,
      table.isRead,
      table.createdAt
    ),
    index("idx_notifications_entity").on(
      table.tenantId,
      table.entityType,
      table.entityId
    ),
    uniqueIndex("uq_notifications_unread_group")
      .on(table.tenantId, table.recipientUserId, table.groupKey)
      .where(sql`is_read = false AND group_key IS NOT NULL`),
  ]
);

/**
 * 10.2 SYSTEM_ANNOUNCEMENTS — Top right-to-left scrolling ticker messages
 * for scheduled Maintenance, Urgent Warnings, Holidays, and Broadcasts.
 */
export const systemAnnouncements = pgTable(
  "system_announcements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "cascade",
    }),
    createdByUserId: uuid("created_by_user_id")
      .references(() => globalUsers.id, { onDelete: "cascade" })
      .notNull(),
    title: varchar("title", { length: 100 }).notNull(),
    message: text("message").notNull(),
    severity: notificationSeverityEnum("severity").default("WARNING").notNull(),
    audience: announcementAudienceEnum("audience")
      .default("ALL_USERS")
      .notNull(),
    targetUserIds: uuid("target_user_ids").array(),
    actionUrl: varchar("action_url", { length: 255 }),
    isActive: boolean("is_active").default(true).notNull(),
    isDismissible: boolean("is_dismissible").default(false).notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    priorityOrder: integer("priority_order").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_announcements_active_window").on(
      table.isActive,
      table.tenantId,
      table.startsAt,
      table.endsAt,
      table.priorityOrder
    ),
  ]
);
