import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  numeric,
  date,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenants, tenantBranches, globalUsers } from "./01-tenant-and-network";
import { products } from "./03-catalog-uom-pricing";
import {
  warehouseTypeEnum,
  stockOwnershipTypeEnum,
  stockBucketEnum,
  softLockStatusEnum,
  companyDepotModeEnum,
  companyDepotMovementTypeEnum,
  serialStatusEnum,
  orderChannelEnum,
} from "./00-enums";

// ============================================================================
// DOMAIN 3: MULTI-WAREHOUSE WMS, FEFO BATCHES, SOFT-LOCKS & COMPANY DEPOT HUB
// (`FR-INV-05` to `FR-INV-14`, `FR-DEPOT-01` to `FR-DEPOT-08`, `EC-02`, `EC-05`)
// ============================================================================

/**
 * 4.1 WAREHOUSES — Physical Godowns, Retail POS Counters, Cold Storage,
 * Quarantine Zones, and Mobile Van Sales Vehicles (`FR-INV-05`).
 */
export const warehouses = pgTable(
  "warehouses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    branchId: uuid("branch_id")
      .references(() => tenantBranches.id, { onDelete: "cascade" })
      .notNull(),
    warehouseCode: varchar("warehouse_code", { length: 50 }).notNull(),
    warehouseName: varchar("warehouse_name", { length: 255 }).notNull(),
    warehouseType: warehouseTypeEnum("warehouse_type")
      .default("MAIN_GODOWN")
      .notNull(),
    assignedVehicleUserId: uuid("assigned_vehicle_user_id").references(
      () => globalUsers.id,
      { onDelete: "set null" }
    ),
    vehiclePlateNumber: varchar("vehicle_plate_number", { length: 50 }),
    maxCapacityWeightKg: numeric("max_capacity_weight_kg", {
      precision: 14,
      scale: 2,
    }),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_warehouses_tenant").on(table.tenantId),
    index("idx_warehouses_tenant_type").on(table.tenantId, table.warehouseType),
    uniqueIndex("uq_warehouse_code").on(table.tenantId, table.warehouseCode),
  ]
);

/**
 * 4.2 WAREHOUSE_BINS — `Zone -> Aisle -> Rack -> Shelf -> Bin` (`FR-INV-06`).
 */
export const warehouseBins = pgTable(
  "warehouse_bins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    warehouseId: uuid("warehouse_id")
      .references(() => warehouses.id, { onDelete: "cascade" })
      .notNull(),
    binCode: varchar("bin_code", { length: 80 }).notNull(),
    zoneCode: varchar("zone_code", { length: 30 }).notNull(),
    aisleCode: varchar("aisle_code", { length: 30 }),
    rackCode: varchar("rack_code", { length: 30 }),
    shelfLevel: varchar("shelf_level", { length: 30 }),
    pickingSequenceOrder: numeric("picking_sequence_order", {
      precision: 10,
      scale: 0,
    })
      .default("1")
      .notNull(),
    isQuarantineBin: boolean("is_quarantine_bin").default(false).notNull(),
  },
  (table) => [
    index("idx_warehouse_bins_tenant").on(table.tenantId),
    uniqueIndex("uq_warehouse_bin_code").on(
      table.tenantId,
      table.warehouseId,
      table.binCode
    ),
  ]
);

/**
 * 4.3 INVENTORY_BATCHES — Batch/Lot, Manufacturing & Expiry Date (for strict FEFO),
 * Purchase Cost, Landed Cost (`FR-SUP-12`), and Batch-Specific MRP (`FR-INV-10`, `EC-02`).
 */
export const inventoryBatches = pgTable(
  "inventory_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    supplierId: uuid("supplier_id"),
    batchLotNumber: varchar("batch_lot_number", { length: 100 }).notNull(),
    manufacturingDate: date("manufacturing_date"),
    expiryDate: date("expiry_date"),
    purchaseUnitCost: numeric("purchase_unit_cost", {
      precision: 14,
      scale: 4,
    }).notNull(),
    landedUnitCost: numeric("landed_unit_cost", {
      precision: 14,
      scale: 4,
    }).notNull(),
    printedMrpPrice: numeric("printed_mrp_price", {
      precision: 14,
      scale: 2,
    }).notNull(),
    batchRetailerPriceOverride: numeric("batch_retailer_price_override", {
      precision: 14,
      scale: 2,
    }),
    isExpiredBlocked: boolean("is_expired_blocked").default(false).notNull(),
    isRecalledByPrincipal: boolean("is_recalled_by_principal")
      .default(false)
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_batches_tenant_product_fefo").on(
      table.tenantId,
      table.productId,
      table.expiryDate
    ),
    index("idx_batches_tenant_expiry_radar").on(
      table.tenantId,
      table.expiryDate
    ),
    uniqueIndex("uq_batch_product_lot").on(
      table.tenantId,
      table.productId,
      table.batchLotNumber
    ),
  ]
);

/**
 * 4.4 SERIAL_NUMBERS — Optional IMEI / Serial Number tracking for Electronics & Appliances (`FR-INV-12`).
 */
export const serialNumbers = pgTable(
  "serial_numbers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    batchId: uuid("batch_id").references(() => inventoryBatches.id),
    warehouseId: uuid("warehouse_id").references(() => warehouses.id),
    serialOrImeiCode: varchar("serial_or_imei_code", { length: 120 }).notNull(),
    status: serialStatusEnum("status").default("IN_WAREHOUSE").notNull(),
    inboundGrnId: uuid("inbound_grn_id"),
    outboundInvoiceId: uuid("outbound_invoice_id"),
    warrantyExpiresAt: date("warranty_expires_at"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_serials_tenant_product").on(table.tenantId, table.productId),
    uniqueIndex("uq_serial_imei_tenant").on(
      table.tenantId,
      table.serialOrImeiCode
    ),
  ]
);

/**
 * 4.5 STOCK_BALANCES — Atomic base-unit stock segregated by:
 * 1) `ownership_type`: `DISTRIBUTOR_OWN` vs. `COMPANY_DEPOT_CONSIGNMENT` ("Store for Company", Locked Decision #2)
 * 2) `stock_bucket`: `SALEABLE`, `SOFT_LOCKED_RESERVED`, `QUARANTINE_INSPECTION`, `DAMAGED_SUPPLIER_CLAIM`, etc.
 */
export const stockBalances = pgTable(
  "stock_balances",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    warehouseId: uuid("warehouse_id")
      .references(() => warehouses.id, { onDelete: "restrict" })
      .notNull(),
    binId: uuid("bin_id").references(() => warehouseBins.id, {
      onDelete: "set null",
    }),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    batchId: uuid("batch_id")
      .references(() => inventoryBatches.id, { onDelete: "restrict" })
      .notNull(),
    ownershipType: stockOwnershipTypeEnum("ownership_type")
      .default("DISTRIBUTOR_OWN")
      .notNull(),
    ownerSupplierId: uuid("owner_supplier_id"),
    stockBucket: stockBucketEnum("stock_bucket").default("SALEABLE").notNull(),
    quantityInBaseUom: numeric("quantity_in_base_uom", {
      precision: 14,
      scale: 4,
    })
      .default("0.0000")
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_stock_balances_lookup").on(
      table.tenantId,
      table.warehouseId,
      table.productId,
      table.ownershipType,
      table.stockBucket
    ),
    index("idx_stock_balances_depot_owner").on(
      table.tenantId,
      table.ownershipType,
      table.ownerSupplierId
    ),
  ]
);

/**
 * 4.6 STOCK_RESERVATIONS — Smart Soft-Lock Reservation (`FR-B2B-04`, Locked Decision #4).
 * Uses `soft_lock_expires_at > NOW()` in pure PostgreSQL SQL (zero Redis/BullMQ worker dependency)
 * and tracks `OVERRIDDEN_BY_POS_PRIORITY` when an urgent walk-in POS sale reallocates stock.
 */
export const stockReservations = pgTable(
  "stock_reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    stockBalanceId: uuid("stock_balance_id")
      .references(() => stockBalances.id, { onDelete: "cascade" })
      .notNull(),
    salesOrderId: uuid("sales_order_id").notNull(),
    productId: uuid("product_id")
      .references(() => products.id)
      .notNull(),
    batchId: uuid("batch_id")
      .references(() => inventoryBatches.id)
      .notNull(),
    channelSource: orderChannelEnum("channel_source").notNull(),
    reservedBaseQty: numeric("reserved_base_qty", {
      precision: 14,
      scale: 4,
    }).notNull(),
    reservedAt: timestamp("reserved_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    softLockExpiresAt: timestamp("soft_lock_expires_at", {
      withTimezone: true,
    }).notNull(),
    status: softLockStatusEnum("status").default("ACTIVE_LOCK").notNull(),
    overriddenByUserId: uuid("overridden_by_user_id").references(
      () => globalUsers.id
    ),
    overriddenForPosInvoiceId: uuid("overridden_for_pos_invoice_id"),
    overrideNotes: text("override_notes"),
  },
  (table) => [
    index("idx_stock_res_active_sql_timer").on(
      table.tenantId,
      table.productId,
      table.status,
      table.softLockExpiresAt
    ),
    index("idx_stock_res_order").on(table.tenantId, table.salesOrderId),
  ]
);

/**
 * 4.7 COMPANY_DEPOT_AGREEMENTS — Governs "Store for Company" (`FR-DEPOT-01` to `FR-DEPOT-08`).
 * Defines storage rent, handling fees, and C&F delivery commission rates.
 */
export const companyDepotAgreements = pgTable(
  "company_depot_agreements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    companySupplierId: uuid("company_supplier_id").notNull(),
    linkedPrincipalTenantId: uuid("linked_principal_tenant_id").references(
      () => tenants.id
    ),
    operationMode: companyDepotModeEnum("operation_mode")
      .default("HYBRID_ALL")
      .notNull(),
    monthlyStorageFeeRs: numeric("monthly_storage_fee_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    perCartonHandlingFeeRs: numeric("per_carton_handling_fee_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    cfDispatchCommissionPct: numeric("cf_dispatch_commission_pct", {
      precision: 6,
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
    index("idx_depot_agreements_tenant").on(table.tenantId),
    uniqueIndex("uq_depot_agreement_supplier").on(
      table.tenantId,
      table.companySupplierId
    ),
  ]
);

/**
 * 4.8 COMPANY_DEPOT_MOVEMENTS — Tracks every Inward Receipt, Mode A (C&F Dispatch on Company's
 * behalf + accrued commission), Mode B (Instant Conversion to Distributor's Own Purchase), and Depot Expiry Claim.
 */
export const companyDepotMovements = pgTable(
  "company_depot_movements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    agreementId: uuid("agreement_id")
      .references(() => companyDepotAgreements.id, { onDelete: "restrict" })
      .notNull(),
    warehouseId: uuid("warehouse_id")
      .references(() => warehouses.id)
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id)
      .notNull(),
    batchId: uuid("batch_id")
      .references(() => inventoryBatches.id)
      .notNull(),
    movementType: companyDepotMovementTypeEnum("movement_type").notNull(),
    quantityBaseUom: numeric("quantity_base_uom", {
      precision: 14,
      scale: 4,
    }).notNull(),
    destinationBuyerName: varchar("destination_buyer_name", { length: 255 }),
    generatedPurchaseOrderId: uuid("generated_purchase_order_id"),
    accruedDistributorCommissionRs: numeric(
      "accrued_distributor_commission_rs",
      { precision: 14,
        scale: 2 }
    )
      .default("0.00")
      .notNull(),
    epodVerified: boolean("epod_verified").default(false).notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_depot_movements_tenant_agreement").on(
      table.tenantId,
      table.agreementId,
      table.movementType
    ),
  ]
);
