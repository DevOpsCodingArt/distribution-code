import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  numeric,
  date,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenants, globalUsers } from "./01-tenant-and-network";
import { products } from "./03-catalog-uom-pricing";
import { warehouses, inventoryBatches } from "./04-warehouse-fefo-depot";
import { suppliers, grnLineItems } from "./05-supplier-procurement-grn";
import {
  customers,
  salesInvoices,
  salesOrderLines,
} from "./06-customer-schemes-sales";
import {
  orderChannelEnum,
  claimSettlementSpeedModeEnum,
  customerClaimCategoryEnum,
  customerClaimStatusEnum,
  claimSettlementMethodEnum,
  inspectionDispositionEnum,
  supplierClaimTypeEnum,
  supplierClaimStatusEnum,
} from "./00-enums";

// ============================================================================
// DOMAIN 6: BIDIRECTIONAL STOCK CLAIMS & RETURNS (DOWNSTREAM & UPSTREAM)
// (`FR-CLM-CUS-01` to `FR-CLM-CUS-09`, `FR-CLM-SUP-01` to `FR-CLM-SUP-08`, `EC-01`, `EC-09`, `EC-10`)
// ============================================================================

/**
 * 7.1 CUSTOMER_CLAIMS_RMA — Downstream Customer Claim / Return Header (`FR-CLM-CUS-01` to `FR-CLM-CUS-09`).
 * Supports Dual-Mode Settlement Speed (Locked Decision #5):
 * - Mode 1: `INSTANT_SPOT_WITHIN_THRESHOLD` (POS Counter & Van Sales <= e.g. Rs. 2,000 with photo)
 * - Mode 2: `WAREHOUSE_INSPECTION_REQUIRED` (RMA Driver Pickup -> Quarantine Inspection -> Credit Note)
 */
export const customerClaimsRma = pgTable(
  "customer_claims_rma",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    warehouseId: uuid("warehouse_id")
      .references(() => warehouses.id)
      .notNull(),
    customerId: uuid("customer_id")
      .references(() => customers.id, { onDelete: "restrict" })
      .notNull(),
    originalInvoiceId: uuid("original_invoice_id").references(
      () => salesInvoices.id
    ),
    rmaNumber: varchar("rma_number", { length: 80 }).notNull(),
    initiatedChannel: orderChannelEnum("initiated_channel").notNull(),
    settlementSpeedMode: claimSettlementSpeedModeEnum("settlement_speed_mode")
      .default("WAREHOUSE_INSPECTION_REQUIRED")
      .notNull(),
    claimCategory: customerClaimCategoryEnum("claim_category").notNull(),
    status: customerClaimStatusEnum("status").default("INITIATED").notNull(),
    settlementMethod: claimSettlementMethodEnum("settlement_method")
      .default("CREDIT_NOTE_TO_KHATA")
      .notNull(),
    assignedPickupDriverUserId: uuid(
      "assigned_pickup_driver_user_id"
    ).references(() => globalUsers.id),
    totalClaimedGrossAmount: numeric("total_claimed_gross_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    schemeClawbackDeductedAmount: numeric("scheme_clawback_deducted_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    approvedNetCreditAmount: numeric("approved_net_credit_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    generatedCreditNoteNumber: varchar("generated_credit_note_number", {
      length: 80,
    }),
    inspectedByUserId: uuid("inspected_by_user_id").references(
      () => globalUsers.id
    ),
    approvedByManagerUserId: uuid("approved_by_manager_user_id").references(
      () => globalUsers.id
    ),
    rejectionOrInspectionNotes: text("rejection_or_inspection_notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    settledAt: timestamp("settled_at", { withTimezone: true }),
  },
  (table) => [
    index("idx_cust_claims_tenant_status").on(table.tenantId, table.status),
    index("idx_cust_claims_tenant_customer").on(
      table.tenantId,
      table.customerId
    ),
    uniqueIndex("uq_cust_claim_rma_number").on(table.tenantId, table.rmaNumber),
  ]
);

/**
 * 7.2 CUSTOMER_CLAIM_LINES — Line-item inspection, Anti-Fraud Batch Purchase Check (`EC-09`),
 * Pro-Rata Net Price snapshot (`EC-01`), Mandatory Evidence Photo, and Quarantine Grading.
 */
export const customerClaimLines = pgTable(
  "customer_claim_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    customerClaimId: uuid("customer_claim_id")
      .references(() => customerClaimsRma.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    batchId: uuid("batch_id")
      .references(() => inventoryBatches.id)
      .notNull(),
    batchPurchaseVerified: boolean("batch_purchase_verified")
      .default(false)
      .notNull(),
    claimedBaseQty: numeric("claimed_base_qty", {
      precision: 14,
      scale: 4,
    }).notNull(),
    approvedBaseQty: numeric("approved_base_qty", {
      precision: 14,
      scale: 4,
    })
      .default("0.0000")
      .notNull(),
    originalStandardUnitPrice: numeric("original_standard_unit_price", {
      precision: 14,
      scale: 2,
    }).notNull(),
    originalNetBilledUnitPriceAfterScheme: numeric(
      "original_net_billed_unit_price_after_scheme",
      { precision: 14, scale: 4 }
    ).notNull(),
    lineApprovedRefundAmount: numeric("line_approved_refund_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    mandatoryEvidencePhotoUrls: jsonb("mandatory_evidence_photo_urls")
      .$type<string[]>()
      .default([])
      .notNull(),
    inspectionDisposition: inspectionDispositionEnum("inspection_disposition")
      .default("PENDING_INSPECTION")
      .notNull(),
  },
  (table) => [
    index("idx_cust_claim_lines_tenant").on(table.tenantId),
    index("idx_cust_claim_lines_claim").on(table.customerClaimId),
  ]
);

/**
 * 7.3 SUPPLIER_CLAIM_DOSSIERS — Upstream Distributor-to-Supplier Claim Recovery (`Layout P-03`,
 * `FR-CLM-SUP-01` to `FR-CLM-SUP-08`).
 * Aggregates:
 * 1) Inbound GRN Shortages & Damages
 * 2) Market Return Damaged/Expired Stock
 * 3) Secondary Sales Trade Scheme & Free Goods Reimbursements
 * 4) Price Drop Protection
 * 5) Company Depot Stock Expiry/Damage (`FR-DEPOT-08`)
 */
export const supplierClaimDossiers = pgTable(
  "supplier_claim_dossiers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    supplierId: uuid("supplier_id")
      .references(() => suppliers.id, { onDelete: "restrict" })
      .notNull(),
    dossierNumber: varchar("dossier_number", { length: 80 }).notNull(),
    claimType: supplierClaimTypeEnum("claim_type").notNull(),
    claimPeriodStart: date("claim_period_start").notNull(),
    claimPeriodEnd: date("claim_period_end").notNull(),
    totalClaimedAmount: numeric("total_claimed_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    supplierApprovedAmount: numeric("supplier_approved_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    disallowedVarianceExpenseAmount: numeric(
      "disallowed_variance_expense_amount",
      { precision: 14, scale: 2 }
    )
      .default("0.00")
      .notNull(),
    disallowanceReason: text("disallowance_reason"),
    generatedDebitNoteNumber: varchar("generated_debit_note_number", {
      length: 80,
    }),
    onSiteDestructionCertUrl: text("on_site_destruction_cert_url"),
    supplierRepSignOffName: varchar("supplier_rep_sign_off_name", {
      length: 150,
    }),
    status: supplierClaimStatusEnum("status")
      .default("ACCUMULATING_DRAFT")
      .notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_sup_claims_tenant_status").on(table.tenantId, table.status),
    index("idx_sup_claims_tenant_supplier").on(
      table.tenantId,
      table.supplierId
    ),
    uniqueIndex("uq_sup_claim_dossier_number").on(
      table.tenantId,
      table.dossierNumber
    ),
  ]
);

/**
 * 7.4 SUPPLIER_CLAIM_LINES — Links each Upstream Supplier Claim line back to its exact
 * source (`customer_claim_line`, `grn_line_item`, or `sales_order_line` free scheme).
 */
export const supplierClaimLines = pgTable(
  "supplier_claim_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    supplierClaimId: uuid("supplier_claim_id")
      .references(() => supplierClaimDossiers.id, { onDelete: "cascade" })
      .notNull(),
    sourceCustomerClaimLineId: uuid("source_customer_claim_line_id").references(
      () => customerClaimLines.id
    ),
    sourceGrnLineId: uuid("source_grn_line_id").references(
      () => grnLineItems.id
    ),
    sourceSalesOrderLineId: uuid("source_sales_order_line_id").references(
      () => salesOrderLines.id
    ),
    productId: uuid("product_id")
      .references(() => products.id)
      .notNull(),
    batchId: uuid("batch_id").references(() => inventoryBatches.id),
    claimBaseQty: numeric("claim_base_qty", {
      precision: 14,
      scale: 4,
    }).notNull(),
    unitClaimCostOrRate: numeric("unit_claim_cost_or_rate", {
      precision: 14,
      scale: 4,
    }).notNull(),
    lineClaimedAmount: numeric("line_claimed_amount", {
      precision: 14,
      scale: 2,
    }).notNull(),
    lineSupplierApprovedAmount: numeric("line_supplier_approved_amount", {
      precision: 14,
      scale: 2,
    }).default("0.00"),
  },
  (table) => [
    index("idx_sup_claim_lines_tenant").on(table.tenantId),
    index("idx_sup_claim_lines_dossier").on(table.supplierClaimId),
  ]
);
