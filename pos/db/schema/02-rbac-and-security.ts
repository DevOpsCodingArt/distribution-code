import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  numeric,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenants, globalUsers, tenantMemberships } from "./01-tenant-and-network";
import { makerCheckerActionTypeEnum, approvalStatusEnum } from "./00-enums";

// ============================================================================
// DOMAIN 1B: ENTERPRISE RBAC, MAKER-CHECKER APPROVALS & IMMUTABLE AUDIT LOGS
// (`FR-GOV-01`, `FR-GOV-02`, `FR-GOV-03`)
// ============================================================================

/**
 * 2.1 PERMISSIONS — Master catalog of granular `module.action` permission slugs
 * (e.g., `pos.create_bill`, `pos.override_floor_price`, `orders.override_soft_lock`,
 * `credit.override_hold`, `grn.blind_verify`, `depot.convert_own`, `finance.verify_eod`).
 */
export const permissions = pgTable(
  "permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 120 }).notNull(),
    moduleName: varchar("module_name", { length: 60 }).notNull(),
    actionName: varchar("action_name", { length: 60 }).notNull(),
    description: text("description").notNull(),
    isSensitiveFinancialOrCost: boolean("is_sensitive_financial_or_cost")
      .default(false)
      .notNull(),
  },
  (table) => [
    uniqueIndex("uq_permissions_slug").on(table.slug),
    index("idx_permissions_module").on(table.moduleName),
  ]
);

/**
 * 2.2 PERMISSION_GROUPS — Custom RBAC permission templates per Tenant.
 */
export const permissionGroups = pgTable(
  "permission_groups",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    groupName: varchar("group_name", { length: 100 }).notNull(),
    description: text("description"),
    isSystemDefault: boolean("is_system_default").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_perm_groups_tenant").on(table.tenantId),
    uniqueIndex("uq_perm_group_name").on(table.tenantId, table.groupName),
  ]
);

/**
 * 2.3 PERMISSION_GROUP_ITEMS — Maps permissions to a `permission_group`.
 */
export const permissionGroupItems = pgTable(
  "permission_group_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    groupId: uuid("group_id")
      .references(() => permissionGroups.id, { onDelete: "cascade" })
      .notNull(),
    permissionId: uuid("permission_id")
      .references(() => permissions.id, { onDelete: "cascade" })
      .notNull(),
  },
  (table) => [
    index("idx_perm_group_items_tenant").on(table.tenantId),
    uniqueIndex("uq_perm_group_item").on(table.groupId, table.permissionId),
  ]
);

/**
 * 2.4 USER_PERMISSION_OVERRIDES — Explicit per-user GRANT or DENY overrides
 * (takes precedence over role/group defaults).
 */
export const userPermissionOverrides = pgTable(
  "user_permission_overrides",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    membershipId: uuid("membership_id")
      .references(() => tenantMemberships.id, { onDelete: "cascade" })
      .notNull(),
    permissionId: uuid("permission_id")
      .references(() => permissions.id, { onDelete: "cascade" })
      .notNull(),
    isGranted: boolean("is_granted").notNull(),
    reason: text("reason"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_user_perm_overrides_tenant").on(table.tenantId),
    uniqueIndex("uq_user_perm_override").on(
      table.membershipId,
      table.permissionId
    ),
  ]
);

/**
 * 2.5 AUTH_REFRESH_TOKENS — Database-backed refresh tokens for stateless JWT
 * authentication (resilient even without Redis).
 */
export const authRefreshTokens = pgTable(
  "auth_refresh_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    globalUserId: uuid("global_user_id")
      .references(() => globalUsers.id, { onDelete: "cascade" })
      .notNull(),
    activeTenantId: uuid("active_tenant_id").references(() => tenants.id, {
      onDelete: "cascade",
    }),
    tokenHash: varchar("token_hash", { length: 255 }).notNull(),
    deviceName: varchar("device_name", { length: 150 }),
    ipAddress: varchar("ip_address", { length: 64 }),
    isRevoked: boolean("is_revoked").default(false).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("uq_refresh_tokens_hash").on(table.tokenHash),
    index("idx_refresh_tokens_user").on(table.globalUserId),
    index("idx_refresh_tokens_tenant_active").on(
      table.activeTenantId,
      table.isRevoked,
      table.expiresAt
    ),
  ]
);

/**
 * 2.6 MAKER_CHECKER_APPROVALS — Records PIN / Remote Manager Overrides for:
 * - Floor Price Bargaining (`FR-PRC-03`)
 * - Soft-Lock POS Priority Override (`FR-B2B-04`)
 * - Credit Gate Hold Override (`FR-FIN-02`)
 * - Stock Variance Write-Offs (`FR-GOV-02`)
 */
export const makerCheckerApprovals = pgTable(
  "maker_checker_approvals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    actionType: makerCheckerActionTypeEnum("action_type").notNull(),
    referenceEntityTable: varchar("reference_entity_table", {
      length: 100,
    }).notNull(),
    referenceEntityId: uuid("reference_entity_id").notNull(),
    requestedByUserId: uuid("requested_by_user_id")
      .references(() => globalUsers.id)
      .notNull(),
    approvedByUserId: uuid("approved_by_user_id").references(
      () => globalUsers.id
    ),
    requestedAmountOrRate: numeric("requested_amount_or_rate", {
      precision: 14,
      scale: 2,
    }),
    thresholdFloorOrLimit: numeric("threshold_floor_or_limit", {
      precision: 14,
      scale: 2,
    }),
    requestReason: text("request_reason").notNull(),
    promiseToPayDate: timestamp("promise_to_pay_date", { withTimezone: true }),
    approvalMethod: varchar("approval_method", { length: 50 })
      .default("MANAGER_PIN")
      .notNull(),
    status: approvalStatusEnum("status").default("PENDING").notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_maker_checker_tenant_status").on(table.tenantId, table.status),
    index("idx_maker_checker_ref").on(
      table.tenantId,
      table.referenceEntityTable,
      table.referenceEntityId
    ),
  ]
);

/**
 * 2.7 IMMUTABLE_AUDIT_LOGS — Tamper-evident audit trail (`FR-GOV-03`) recording
 * Who, When, IP/Device, Old JSON Value, New JSON Value, and Reason.
 */
export const immutableAuditLogs = pgTable(
  "immutable_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    actorUserId: uuid("actor_user_id").references(() => globalUsers.id),
    moduleName: varchar("module_name", { length: 80 }).notNull(),
    actionType: varchar("action_type", { length: 80 }).notNull(),
    entityTable: varchar("entity_table", { length: 100 }).notNull(),
    entityId: uuid("entity_id").notNull(),
    oldValues: jsonb("old_values"),
    newValues: jsonb("new_values"),
    reason: text("reason"),
    ipAddress: varchar("ip_address", { length: 64 }),
    deviceInfo: varchar("device_info", { length: 255 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_audit_logs_tenant_created").on(table.tenantId, table.createdAt),
    index("idx_audit_logs_tenant_module_created").on(
      table.tenantId,
      table.moduleName,
      table.createdAt
    ),
    index("idx_audit_logs_entity").on(
      table.tenantId,
      table.entityTable,
      table.entityId
    ),
  ]
);
