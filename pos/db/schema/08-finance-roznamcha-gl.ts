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
import { customers, salesInvoices, routeBeats } from "./06-customer-schemes-sales";
import {
  paymentModeEnum,
  collectionVerificationStatusEnum,
  pdcChequeStatusEnum,
  glAccountCategoryEnum,
  journalSourceTypeEnum,
} from "./00-enums";

// ============================================================================
// DOMAIN 7: SIMPLE ROZNAMCHA/KHATA UI + AUTOMATED DOUBLE-ENTRY GL,
// EOD CASH HANDOVER, PDC VAULT, EMPTIES LEDGER & OFFLINE SYNC OUTBOX
// (`FR-FIN-01` to `FR-FIN-09`, `FR-AST-01` to `FR-AST-03`, `FR-TGT-01`, `EC-11`, `EC-12`)
// ============================================================================

/**
 * 8.1 PAYMENT_COLLECTIONS — Field, Counter, or Online Customer Collections (`FR-FIN-03`, `FR-FIN-04`).
 * Immediately triggers a WhatsApp/SMS Provisional Receipt (`provisional_receipt_number`).
 */
export const paymentCollections = pgTable(
  "payment_collections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    customerId: uuid("customer_id")
      .references(() => customers.id, { onDelete: "restrict" })
      .notNull(),
    collectedByUserId: uuid("collected_by_user_id")
      .references(() => globalUsers.id)
      .notNull(),
    eodHandoverId: uuid("eod_handover_id"),
    provisionalReceiptNumber: varchar("provisional_receipt_number", {
      length: 80,
    }).notNull(),
    paymentMode: paymentModeEnum("payment_mode").default("CASH").notNull(),
    amountCollected: numeric("amount_collected", {
      precision: 14,
      scale: 2,
    }).notNull(),
    bankReferenceOrTxnId: varchar("bank_reference_or_txn_id", { length: 120 }),
    verificationStatus: collectionVerificationStatusEnum("verification_status")
      .default("PROVISIONAL_COLLECTED_IN_FIELD")
      .notNull(),
    collectedAt: timestamp("collected_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_collections_tenant_customer").on(
      table.tenantId,
      table.customerId
    ),
    index("idx_collections_tenant_status").on(
      table.tenantId,
      table.verificationStatus
    ),
    uniqueIndex("uq_provisional_receipt_no").on(
      table.tenantId,
      table.provisionalReceiptNumber
    ),
  ]
);

/**
 * 8.2 COLLECTION_INVOICE_ALLOCATIONS — Bill-by-Bill FIFO Receipt Allocation (`FR-FIN-03`).
 */
export const collectionInvoiceAllocations = pgTable(
  "collection_invoice_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    collectionId: uuid("collection_id")
      .references(() => paymentCollections.id, { onDelete: "cascade" })
      .notNull(),
    invoiceId: uuid("invoice_id")
      .references(() => salesInvoices.id, { onDelete: "restrict" })
      .notNull(),
    allocatedAmount: numeric("allocated_amount", {
      precision: 14,
      scale: 2,
    }).notNull(),
  },
  (table) => [
    index("idx_coll_alloc_tenant").on(table.tenantId),
    index("idx_coll_alloc_invoice").on(table.invoiceId),
  ]
);

/**
 * 8.3 POST_DATED_CHEQUE_VAULT (PDC) — Tracks cheques from field collection to bank clearance
 * or bounce reversal + Warehouse Gate-Stop Freeze (`FR-FIN-06`, `EC-11`).
 */
export const postDatedChequeVault = pgTable(
  "post_dated_cheque_vault",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    collectionId: uuid("collection_id")
      .references(() => paymentCollections.id, { onDelete: "cascade" })
      .notNull(),
    customerId: uuid("customer_id")
      .references(() => customers.id)
      .notNull(),
    bankName: varchar("bank_name", { length: 150 }).notNull(),
    branchName: varchar("branch_name", { length: 150 }),
    chequeNumber: varchar("cheque_number", { length: 80 }).notNull(),
    chequeAmount: numeric("cheque_amount", {
      precision: 14,
      scale: 2,
    }).notNull(),
    chequeMaturityDate: date("cheque_maturity_date").notNull(),
    chequePhotoUrl: text("cheque_photo_url"),
    status: pdcChequeStatusEnum("status")
      .default("COLLECTED_IN_FIELD")
      .notNull(),
    bouncePenaltyChargedRs: numeric("bounce_penalty_charged_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    bounceReason: text("bounce_reason"),
    bouncedAt: timestamp("bounced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_pdc_vault_tenant_maturity").on(
      table.tenantId,
      table.status,
      table.chequeMaturityDate
    ),
    index("idx_pdc_vault_customer").on(table.tenantId, table.customerId),
  ]
);

/**
 * 8.4 SALESMAN_EOD_HANDOVERS — Cashier EOD Currency Denomination Count (`Screen D-04`, `FR-FIN-05`).
 * Automatically debits any cash shortage to the Salesman/Driver's Staff Shortage Ledger.
 */
export const salesmanEodHandovers = pgTable(
  "salesman_eod_handovers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    fieldStaffUserId: uuid("field_staff_user_id")
      .references(() => globalUsers.id)
      .notNull(),
    verifiedByCashierUserId: uuid("verified_by_cashier_user_id")
      .references(() => globalUsers.id)
      .notNull(),
    handoverNumber: varchar("handover_number", { length: 80 }).notNull(),
    routeDate: date("route_date").notNull(),
    systemExpectedCash: numeric("system_expected_cash", {
      precision: 14,
      scale: 2,
    }).notNull(),
    physicalCashHandedOver: numeric("physical_cash_handed_over", {
      precision: 14,
      scale: 2,
    }).notNull(),
    currencyDenominationBreakdown: jsonb("currency_denomination_breakdown")
      .$type<Record<string, number>>()
      .default({})
      .notNull(),
    shortagePostedToStaffLedger: numeric("shortage_posted_to_staff_ledger", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_eod_handover_tenant_date").on(table.tenantId, table.routeDate),
    uniqueIndex("uq_eod_handover_number").on(
      table.tenantId,
      table.handoverNumber
    ),
  ]
);

/**
 * 8.5 CHART_OF_ACCOUNTS (COA) — Automated Double-Entry General Ledger Accounts (`FR-FIN-07`).
 */
export const chartOfAccounts = pgTable(
  "chart_of_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    accountCode: varchar("account_code", { length: 40 }).notNull(),
    accountName: varchar("account_name", { length: 200 }).notNull(),
    accountCategory: glAccountCategoryEnum("account_category").notNull(),
    parentAccountId: uuid("parent_account_id"),
    isSystemControlAccount: boolean("is_system_control_account")
      .default(true)
      .notNull(),
    currentBalance: numeric("current_balance", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (table) => [
    index("idx_coa_tenant_category").on(table.tenantId, table.accountCategory),
    uniqueIndex("uq_coa_account_code").on(table.tenantId, table.accountCode),
  ]
);

/**
 * 8.6 JOURNAL_ENTRIES — Powers both the Simple Daily Roznamcha (`roznamcha_summary_narration`,
 * `roznamcha_cash_in_rs`, `roznamcha_cash_out_rs`) AND the Double-Entry GL (`Locked Decision #6`).
 */
export const journalEntries = pgTable(
  "journal_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    voucherNumber: varchar("voucher_number", { length: 80 }).notNull(),
    entryDate: date("entry_date").notNull(),
    sourceType: journalSourceTypeEnum("source_type").notNull(),
    sourceDocumentId: uuid("source_document_id"),
    roznamchaSummaryNarration: text("roznamcha_summary_narration").notNull(),
    roznamchaCashInRs: numeric("roznamcha_cash_in_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    roznamchaCashOutRs: numeric("roznamcha_cash_out_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    isAutoGeneratedByEngine: boolean("is_auto_generated_by_engine")
      .default(true)
      .notNull(),
    createdByUserId: uuid("created_by_user_id").references(
      () => globalUsers.id
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_journals_tenant_roznamcha_date").on(
      table.tenantId,
      table.entryDate
    ),
    index("idx_journals_tenant_source").on(
      table.tenantId,
      table.sourceType,
      table.sourceDocumentId
    ),
    uniqueIndex("uq_journal_voucher_no").on(
      table.tenantId,
      table.voucherNumber
    ),
  ]
);

/**
 * 8.7 JOURNAL_LINES — Balanced Double-Entry Debit/Credit lines (`SUM(debit) === SUM(credit)`)
 * with direct party links to Customer AR Khata, Supplier AP Khata, or Staff Ledger.
 */
export const journalLines = pgTable(
  "journal_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    journalEntryId: uuid("journal_entry_id")
      .references(() => journalEntries.id, { onDelete: "cascade" })
      .notNull(),
    glAccountId: uuid("gl_account_id")
      .references(() => chartOfAccounts.id, { onDelete: "restrict" })
      .notNull(),
    partyCustomerId: uuid("party_customer_id").references(() => customers.id),
    partySupplierId: uuid("party_supplier_id"),
    partyStaffUserId: uuid("party_staff_user_id").references(
      () => globalUsers.id
    ),
    debitAmount: numeric("debit_amount", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    creditAmount: numeric("credit_amount", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    lineNarration: text("line_narration"),
  },
  (table) => [
    index("idx_journal_lines_tenant_entry").on(
      table.tenantId,
      table.journalEntryId
    ),
    index("idx_journal_lines_customer_khata").on(
      table.tenantId,
      table.partyCustomerId
    ),
    index("idx_journal_lines_supplier_khata").on(
      table.tenantId,
      table.partySupplierId
    ),
  ]
);

/**
 * 8.8 RETURNABLE_ASSET_LEDGERS — Tracks Returnable Plastic Crates, Glass Bottles,
 * Cylinders & Pallets issued vs. returned per Customer (`FR-AST-01` to `FR-AST-03`).
 */
export const returnableAssetLedgers = pgTable(
  "returnable_asset_ledgers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    customerId: uuid("customer_id")
      .references(() => customers.id, { onDelete: "cascade" })
      .notNull(),
    returnableProductId: uuid("returnable_product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    totalQtyIssued: numeric("total_qty_issued", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    totalQtyReturned: numeric("total_qty_returned", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    runningUnreturnedBalance: numeric("running_unreturned_balance", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    securityDepositHeldRs: numeric("security_deposit_held_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_returnable_assets_tenant").on(table.tenantId, table.customerId),
    uniqueIndex("uq_returnable_customer_asset").on(
      table.tenantId,
      table.customerId,
      table.returnableProductId
    ),
  ]
);

/**
 * 8.9 SALES_TARGETS_AND_COMMISSIONS — Salesman / Route Monthly Targets & Commission Tracker (`FR-TGT-01`).
 */
export const salesTargetsAndCommissions = pgTable(
  "sales_targets_and_commissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    salesmanUserId: uuid("salesman_user_id")
      .references(() => globalUsers.id)
      .notNull(),
    routeBeatId: uuid("route_beat_id").references(() => routeBeats.id),
    targetMonth: varchar("target_month", { length: 20 }).notNull(),
    revenueTargetRs: numeric("revenue_target_rs", {
      precision: 14,
      scale: 2,
    }).notNull(),
    revenueAchievedRs: numeric("revenue_achieved_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    commissionRatePct: numeric("commission_rate_pct", {
      precision: 6,
      scale: 2,
    })
      .default("1.50")
      .notNull(),
    accruedCommissionRs: numeric("accrued_commission_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
  },
  (table) => [
    index("idx_sales_targets_tenant_month").on(
      table.tenantId,
      table.targetMonth
    ),
    uniqueIndex("uq_salesman_month_target").on(
      table.tenantId,
      table.salesmanUserId,
      table.targetMonth
    ),
  ]
);

/**
 * 8.10 SYNC_OUTBOX_LOGS — Server-side idempotency log for Offline-First Desktop POS (`Tauri`)
 * and Mobile (`Expo`) transaction pushes (`Doc 12 Section 3.6`).
 */
export const syncOutboxLogs = pgTable(
  "sync_outbox_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    clientMutationUuid: uuid("client_mutation_uuid").notNull(),
    deviceUserId: uuid("device_user_id")
      .references(() => globalUsers.id)
      .notNull(),
    mutationType: varchar("mutation_type", { length: 80 }).notNull(),
    payloadJson: jsonb("payload_json").notNull(),
    conflictResolutionNote: text("conflict_resolution_note"),
    processedAt: timestamp("processed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("uq_sync_client_mutation_uuid").on(
      table.tenantId,
      table.clientMutationUuid
    ),
    index("idx_sync_outbox_tenant_processed").on(
      table.tenantId,
      table.processedAt
    ),
  ]
);
