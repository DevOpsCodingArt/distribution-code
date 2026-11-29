import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import {
  businessTypeEnum,
  industryPresetEnum,
  subscriptionPlanEnum,
  tenantStatusEnum,
  networkRelationshipTypeEnum,
  networkLinkStatusEnum,
  personaRoleTypeEnum,
} from "./00-enums";

// ============================================================================
// DOMAIN 1: MULTI-TENANT SAAS, WHITE-LABEL BRANDING & CONNECTED B2B NETWORK
// ============================================================================

export interface TenantPlanQuotas {
  maxUsers: number;
  maxBranches: number;
  maxWarehouses: number;
}

export interface TenantWorkflowRulesConfig {
  strictFefoEnabled: boolean;
  allowNegativeStockBilling: boolean;
  softLockExpiryMinutes: number;
  instantSpotClaimThresholdRs: number;
  requireGeofenceForOrderTaker: boolean;
  geofenceRadiusMeters: number;
  creditLimitHardBlock: boolean;
  countSelfServiceOrdersInSalesmanTarget: boolean;
  schemeReturnPolicy: "PRO_RATA_NET_REFUND" | "CLAWBACK_FREE_GOODS";
  defaultCurrencyCode: string;
}

/**
 * 1.1 TENANTS — Root organization workspace for each subscribing Company,
 * Distributor, Super-Wholesaler, or Retail Mart (`FR-SAAS-01` to `FR-SAAS-05`).
 */
export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 100 }).notNull(),
    legalName: varchar("legal_name", { length: 255 }).notNull(),
    tradeName: varchar("trade_name", { length: 255 }).notNull(),
    businessType: businessTypeEnum("business_type")
      .default("HYBRID")
      .notNull(),
    industryPreset: industryPresetEnum("industry_preset")
      .default("FMCG_PHARMA")
      .notNull(),
    subscriptionPlan: subscriptionPlanEnum("subscription_plan")
      .default("FREE_STARTER")
      .notNull(),
    planQuotas: jsonb("plan_quotas")
      .$type<TenantPlanQuotas>()
      .default({
        maxUsers: 25,
        maxBranches: 3,
        maxWarehouses: 5,
      })
      .notNull(),
    taxRegistrationNumber: varchar("tax_registration_number", { length: 100 }),
    salesTaxNumber: varchar("sales_tax_number", { length: 100 }),
    partnerConnectionInviteCode: varchar("partner_connection_invite_code", {
      length: 32,
    }).notNull(),
    workflowRulesConfig: jsonb("workflow_rules_config")
      .$type<TenantWorkflowRulesConfig>()
      .default({
        strictFefoEnabled: true,
        allowNegativeStockBilling: false,
        softLockExpiryMinutes: 240,
        instantSpotClaimThresholdRs: 2000,
        requireGeofenceForOrderTaker: false,
        geofenceRadiusMeters: 100,
        creditLimitHardBlock: false,
        countSelfServiceOrdersInSalesmanTarget: true,
        schemeReturnPolicy: "PRO_RATA_NET_REFUND",
        defaultCurrencyCode: "PKR",
      })
      .notNull(),
    status: tenantStatusEnum("status").default("ACTIVE").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("uq_tenants_slug").on(table.slug),
    uniqueIndex("uq_tenants_invite_code").on(table.partnerConnectionInviteCode),
    index("idx_tenants_status").on(table.status),
  ]
);

/**
 * 1.2 TENANT_BRAND_CONFIGS — White-Label Branding, Dynamic CSS Variables
 * (`--primary`, `--secondary`), QR Storefront Invite Code & Print Templates (`FR-WL-01`, `FR-WL-02`).
 */
export const tenantBrandConfigs = pgTable(
  "tenant_brand_configs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    displayBrandName: varchar("display_brand_name", { length: 255 }).notNull(),
    primaryLogoUrl: text("primary_logo_url"),
    secondaryLogoUrl: text("secondary_logo_url"),
    themePrimaryHex: varchar("theme_primary_hex", { length: 20 })
      .default("#0284c7")
      .notNull(),
    themeSecondaryHex: varchar("theme_secondary_hex", { length: 20 })
      .default("#0f172a")
      .notNull(),
    customDomain: varchar("custom_domain", { length: 255 }),
    qrStoreInviteCode: varchar("qr_store_invite_code", {
      length: 64,
    }).notNull(),
    defaultLocale: varchar("default_locale", { length: 10 })
      .default("en")
      .notNull(),
    enablePosCounter: boolean("enable_pos_counter").default(true).notNull(),
    enableOrderTakerSfa: boolean("enable_order_taker_sfa")
      .default(true)
      .notNull(),
    enableB2bRetailerPortal: boolean("enable_b2b_retailer_portal")
      .default(true)
      .notNull(),
    enableB2cEndUserPortal: boolean("enable_b2c_end_user_portal")
      .default(true)
      .notNull(),
    enableCompanyDepotHub: boolean("enable_company_depot_hub")
      .default(true)
      .notNull(),
    receiptHeaderText: text("receipt_header_text"),
    receiptFooterText: text("receipt_footer_text"),
    invoiceTermsText: text("invoice_terms_text"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("uq_tenant_brand_tenant").on(table.tenantId),
    uniqueIndex("uq_tenant_brand_qr_code").on(table.qrStoreInviteCode),
    uniqueIndex("uq_tenant_brand_domain").on(table.customDomain),
  ]
);

/**
 * 1.3 TENANT_BRANCHES — Multi-Branch / Regional Depot locations under a Tenant (`FR-SAAS-02`).
 */
export const tenantBranches = pgTable(
  "tenant_branches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    branchCode: varchar("branch_code", { length: 50 }).notNull(),
    branchName: varchar("branch_name", { length: 255 }).notNull(),
    city: varchar("city", { length: 100 }).notNull(),
    address: text("address"),
    phone: varchar("phone", { length: 30 }),
    isHeadOffice: boolean("is_head_office").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_tenant_branches_tenant").on(table.tenantId),
    uniqueIndex("uq_tenant_branch_code").on(table.tenantId, table.branchCode),
  ]
);

/**
 * 1.4 BRAND_DIVISIONS — Principal / Brand Division segregation within a Distributor (`FR-SAAS-03`).
 */
export const brandDivisions = pgTable(
  "brand_divisions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    divisionCode: varchar("division_code", { length: 50 }).notNull(),
    divisionName: varchar("division_name", { length: 255 }).notNull(),
    description: text("description"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_brand_divisions_tenant").on(table.tenantId),
    uniqueIndex("uq_brand_division_code").on(
      table.tenantId,
      table.divisionCode
    ),
  ]
);

/**
 * 1.5 TENANT_NETWORK_LINKS — Connected B2B Tenant Network (`FR-SAAS-06`, Locked Decision #1).
 * Connects `Principal Company <-> Distributor <-> Retailer POS` for automatic
 * `PO <-> SO`, `Invoice <-> 1-Click GRN`, and live `Company Depot` visibility.
 */
export const tenantNetworkLinks = pgTable(
  "tenant_network_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    upstreamTenantId: uuid("upstream_tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    downstreamTenantId: uuid("downstream_tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    relationshipType: networkRelationshipTypeEnum("relationship_type")
      .default("SUPPLIER_TO_DISTRIBUTOR")
      .notNull(),
    autoSyncPoToSalesOrder: boolean("auto_sync_po_to_sales_order")
      .default(true)
      .notNull(),
    autoSyncInvoiceToGrn: boolean("auto_sync_invoice_to_grn")
      .default(true)
      .notNull(),
    liveDepotStockVisibility: boolean("live_depot_stock_visibility")
      .default(false)
      .notNull(),
    status: networkLinkStatusEnum("status").default("PENDING").notNull(),
    connectedAt: timestamp("connected_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_network_links_upstream").on(table.upstreamTenantId),
    index("idx_network_links_downstream").on(table.downstreamTenantId),
    uniqueIndex("uq_network_link_pair").on(
      table.upstreamTenantId,
      table.downstreamTenantId,
      table.relationshipType
    ),
  ]
);

/**
 * 1.6 GLOBAL_USERS — Single global identity so a Retailer or End User can use the
 * Multi-Store Switcher (`FR-SAAS-07`) across multiple connected Distributors with 1 login.
 */
export const globalUsers = pgTable(
  "global_users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    phone: varchar("phone", { length: 30 }).notNull(),
    email: varchar("email", { length: 255 }),
    passwordHash: text("password_hash").notNull(),
    fullName: varchar("full_name", { length: 255 }).notNull(),
    preferredLocale: varchar("preferred_locale", { length: 10 })
      .default("en")
      .notNull(),
    avatarUrl: text("avatar_url"),
    isPlatformSuperAdmin: boolean("is_platform_super_admin")
      .default(false)
      .notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("uq_global_users_phone").on(table.phone),
    uniqueIndex("uq_global_users_email").on(table.email),
  ]
);

/**
 * 1.7 TENANT_MEMBERSHIPS — Binds a `global_user` to one or more Tenants (Staff,
 * POS Cashier, Order Taker, Retailer Buyer, End-User Buyer, or Supplier Principal Rep).
 */
export const tenantMemberships = pgTable(
  "tenant_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    globalUserId: uuid("global_user_id")
      .references(() => globalUsers.id, { onDelete: "cascade" })
      .notNull(),
    branchId: uuid("branch_id").references(() => tenantBranches.id, {
      onDelete: "set null",
    }),
    brandDivisionId: uuid("brand_division_id").references(
      () => brandDivisions.id,
      { onDelete: "set null" }
    ),
    roleType: personaRoleTypeEnum("role_type").notNull(),
    permissionGroupId: uuid("permission_group_id"),
    employeeCode: varchar("employee_code", { length: 50 }),
    managerOverridePinHash: text("manager_override_pin_hash"),
    linkedCustomerId: uuid("linked_customer_id"),
    linkedSupplierId: uuid("linked_supplier_id"),
    isActive: boolean("is_active").default(true).notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_memberships_tenant").on(table.tenantId),
    index("idx_memberships_user").on(table.globalUserId),
    index("idx_memberships_tenant_role").on(table.tenantId, table.roleType),
    index("idx_memberships_perm_group").on(table.permissionGroupId),
    uniqueIndex("uq_membership_tenant_user_role").on(
      table.tenantId,
      table.globalUserId,
      table.roleType
    ),
  ]
);
