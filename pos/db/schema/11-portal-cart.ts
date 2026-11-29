import {
  pgTable,
  uuid,
  numeric,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenants, globalUsers } from "./01-tenant-and-network";
import { products } from "./03-catalog-uom-pricing";
import { customers } from "./06-customer-schemes-sales";
import { uomLevelEnum } from "./00-enums";

/**
 * 11.1 PORTAL_CART_ITEMS — Persistent B2B & B2C Self-Service Portal shopping cart
 * strictly isolated by `(tenant_id, global_user_id, customer_id)` with PostgreSQL RLS.
 */
export const portalCartItems = pgTable(
  "portal_cart_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    globalUserId: uuid("global_user_id")
      .references(() => globalUsers.id, { onDelete: "cascade" })
      .notNull(),
    customerId: uuid("customer_id")
      .references(() => customers.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "cascade" })
      .notNull(),
    uomLevel: uomLevelEnum("uom_level").default("PIECE").notNull(),
    qty: numeric("qty", { precision: 14, scale: 4 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_portal_cart_tenant_user_cust").on(
      table.tenantId,
      table.globalUserId,
      table.customerId
    ),
    uniqueIndex("uq_portal_cart_line").on(
      table.tenantId,
      table.globalUserId,
      table.customerId,
      table.productId,
      table.uomLevel
    ),
  ]
);
