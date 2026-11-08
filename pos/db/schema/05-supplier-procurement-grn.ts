import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  numeric,
  date,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenants, brandDivisions, globalUsers } from "./01-tenant-and-network";
import { products } from "./03-catalog-uom-pricing";
import { warehouses, inventoryBatches } from "./04-warehouse-fefo-depot";
import {
  purchaseOrderStatusEnum,
  grnOwnershipModeEnum,
  grnStatusEnum,
  landedCostMethodEnum,
  uomLevelEnum,
} from "./00-enums";

// ============================================================================
// DOMAIN 4: UPSTREAM SUPPLIERS, SMART REPLENISHMENT, ASN & BLIND GRN
// (`FR-SUP-01` to `FR-SUP-13`)
// ============================================================================

/**
 * 5.1 SUPPLIERS — Manufacturers, Brand Principals, Importers & Linked Network Suppliers (`FR-SUP-01` to `FR-SUP-04`).
 */
export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    linkedNetworkTenantId: uuid("linked_network_tenant_id").references(
      () => tenants.id,
      { onDelete: "set null" }
    ),
    brandDivisionId: uuid("brand_division_id").references(
      () => brandDivisions.id,
      { onDelete: "set null" }
    ),
    supplierCode: varchar("supplier_code", { length: 50 }).notNull(),
    supplierName: varchar("supplier_name", { length: 255 }).notNull(),
    contactPerson: varchar("contact_person", { length: 150 }),
    phone: varchar("phone", { length: 30 }),
    email: varchar("email", { length: 255 }),
    taxRegistrationNo: varchar("tax_registration_no", { length: 100 }),
    dispatchAddress: text("dispatch_address"),
    standardLeadTimeDays: integer("standard_lead_time_days")
      .default(3)
      .notNull(),
    creditDaysTerm: integer("credit_days_term").default(15).notNull(),
    creditLimitGrantedBySupplier: numeric("credit_limit_granted_by_supplier", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    earlyPaymentDiscountPct: numeric("early_payment_discount_pct", {
      precision: 6,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    minShelfLifeAcceptancePct: numeric("min_shelf_life_acceptance_pct", {
      precision: 6,
      scale: 2,
    })
      .default("75.00")
      .notNull(),
    currentPayableBalance: numeric("current_payable_balance", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_suppliers_tenant").on(table.tenantId),
    uniqueIndex("uq_supplier_code").on(table.tenantId, table.supplierCode),
  ]
);

/**
 * 5.2 PURCHASE_ORDERS — Outbound Purchase Orders to Suppliers (`FR-SUP-05` to `FR-SUP-07`).
 * If connected via `tenant_network_links`, auto-syncs as an incoming Sales Order for the Supplier (`FR-SAAS-06`).
 */
export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    supplierId: uuid("supplier_id")
      .references(() => suppliers.id, { onDelete: "restrict" })
      .notNull(),
    targetWarehouseId: uuid("target_warehouse_id")
      .references(() => warehouses.id)
      .notNull(),
    poNumber: varchar("po_number", { length: 80 }).notNull(),
    syncedUpstreamSalesOrderId: uuid("synced_upstream_sales_order_id"),
    orderDate: date("order_date").notNull(),
    expectedDeliveryDate: date("expected_delivery_date"),
    grossAmount: numeric("gross_amount", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    tradeDiscountAmount: numeric("trade_discount_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    taxAmount: numeric("tax_amount", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    netAmount: numeric("net_amount", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    status: purchaseOrderStatusEnum("status").default("DRAFT").notNull(),
    createdByUserId: uuid("created_by_user_id").references(
      () => globalUsers.id
    ),
    approvedByUserId: uuid("approved_by_user_id").references(
      () => globalUsers.id
    ),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_po_tenant_status").on(table.tenantId, table.status),
    index("idx_po_tenant_supplier").on(table.tenantId, table.supplierId),
    uniqueIndex("uq_po_number").on(table.tenantId, table.poNumber),
  ]
);

/**
 * 5.3 PURCHASE_ORDER_LINES — Captures ordered UOM, billed qty, and supplier promotional free qty (`FR-SUP-06`).
 */
export const purchaseOrderLines = pgTable(
  "purchase_order_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    purchaseOrderId: uuid("purchase_order_id")
      .references(() => purchaseOrders.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    orderedUom: uomLevelEnum("ordered_uom").notNull(),
    orderedQty: numeric("ordered_qty", { precision: 14, scale: 4 }).notNull(),
    freeSchemeQty: numeric("free_scheme_qty", { precision: 14, scale: 4 })
      .default("0.0000")
      .notNull(),
    receivedBaseQtySoFar: numeric("received_base_qty_so_far", {
      precision: 14,
      scale: 4,
    })
      .default("0.0000")
      .notNull(),
    unitPurchasePrice: numeric("unit_purchase_price", {
      precision: 14,
      scale: 4,
    }).notNull(),
    discountPct: numeric("discount_pct", { precision: 6, scale: 2 })
      .default("0.00")
      .notNull(),
    taxAmount: numeric("tax_amount", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    lineNetTotal: numeric("line_net_total", {
      precision: 14,
      scale: 2,
    }).notNull(),
  },
  (table) => [
    index("idx_po_lines_tenant").on(table.tenantId),
    index("idx_po_lines_po").on(table.purchaseOrderId),
  ]
);

/**
 * 5.4 GOODS_RECEIPT_NOTES (GRN) — Blind Receiving, 3-Way Match, Landed Cost Allocation
 * (`FR-SUP-09` to `FR-SUP-13`), and Dual Ownership Mode (`DIRECT_PURCHASE` vs. `COMPANY_DEPOT_STORAGE`).
 */
export const goodsReceiptNotes = pgTable(
  "goods_receipt_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    supplierId: uuid("supplier_id")
      .references(() => suppliers.id, { onDelete: "restrict" })
      .notNull(),
    purchaseOrderId: uuid("purchase_order_id").references(
      () => purchaseOrders.id
    ),
    warehouseId: uuid("warehouse_id")
      .references(() => warehouses.id)
      .notNull(),
    grnNumber: varchar("grn_number", { length: 80 }).notNull(),
    receiptOwnershipMode: grnOwnershipModeEnum("receipt_ownership_mode")
      .default("DIRECT_PURCHASE")
      .notNull(),
    supplierInvoiceNumber: varchar("supplier_invoice_number", { length: 100 }),
    supplierInvoiceDate: date("supplier_invoice_date"),
    vehicleGatePassNumber: varchar("vehicle_gate_pass_number", { length: 80 }),
    isPreFilledFromNetworkAsn: boolean("is_pre_filled_from_network_asn")
      .default(false)
      .notNull(),
    blindCountVerified: boolean("blind_count_verified")
      .default(false)
      .notNull(),
    landedCostAllocationMethod: landedCostMethodEnum(
      "landed_cost_allocation_method"
    )
      .default("BY_VALUE")
      .notNull(),
    freightExpenseRs: numeric("freight_expense_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    unloadingLaborExpenseRs: numeric("unloading_labor_expense_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    otherInboundExpenseRs: numeric("other_inbound_expense_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    totalSupplierBilledAmount: numeric("total_supplier_billed_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    totalGoodAcceptedAmount: numeric("total_good_accepted_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    autoClaimedDiscrepancyAmount: numeric("auto_claimed_discrepancy_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    status: grnStatusEnum("status")
      .default("BLIND_COUNT_IN_PROGRESS")
      .notNull(),
    receivedByUserId: uuid("received_by_user_id").references(
      () => globalUsers.id
    ),
    approvedByUserId: uuid("approved_by_user_id").references(
      () => globalUsers.id
    ),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_grn_tenant_status").on(table.tenantId, table.status),
    index("idx_grn_tenant_supplier").on(table.tenantId, table.supplierId),
    uniqueIndex("uq_grn_number").on(table.tenantId, table.grnNumber),
  ]
);

/**
 * 5.5 GRN_LINE_ITEMS — Splits incoming quantities into `physical_good_qty` (`SALEABLE`),
 * `shortage_missing_qty` (Upstream Supplier Claim), and `transit_damaged_qty` (`DAMAGED_SUPPLIER_CLAIM`).
 */
export const grnLineItems = pgTable(
  "grn_line_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    grnId: uuid("grn_id")
      .references(() => goodsReceiptNotes.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    batchId: uuid("batch_id")
      .references(() => inventoryBatches.id, { onDelete: "restrict" })
      .notNull(),
    uomName: uomLevelEnum("uom_name").notNull(),
    billedQtyBySupplier: numeric("billed_qty_by_supplier", {
      precision: 14,
      scale: 4,
    }).notNull(),
    freeSchemeQtyReceived: numeric("free_scheme_qty_received", {
      precision: 14,
      scale: 4,
    })
      .default("0.0000")
      .notNull(),
    physicalGoodQtyReceived: numeric("physical_good_qty_received", {
      precision: 14,
      scale: 4,
    }).notNull(),
    shortageMissingQty: numeric("shortage_missing_qty", {
      precision: 14,
      scale: 4,
    })
      .default("0.0000")
      .notNull(),
    transitDamagedQty: numeric("transit_damaged_qty", {
      precision: 14,
      scale: 4,
    })
      .default("0.0000")
      .notNull(),
    unitBilledCost: numeric("unit_billed_cost", {
      precision: 14,
      scale: 4,
    }).notNull(),
    allocatedLandedCostPerUnit: numeric("allocated_landed_cost_per_unit", {
      precision: 14,
      scale: 4,
    }).notNull(),
    discrepancyPhotoUrls: jsonb("discrepancy_photo_urls")
      .$type<string[]>()
      .default([]),
  },
  (table) => [
    index("idx_grn_lines_tenant").on(table.tenantId),
    index("idx_grn_lines_grn").on(table.grnId),
  ]
);
