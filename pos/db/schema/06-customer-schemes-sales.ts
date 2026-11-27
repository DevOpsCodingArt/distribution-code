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
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenants, tenantBranches, brandDivisions, globalUsers } from "./01-tenant-and-network";
import { products } from "./03-catalog-uom-pricing";
import { warehouses, inventoryBatches } from "./04-warehouse-fefo-depot";
import {
  buyerTierEnum,
  customerChannelTypeEnum,
  orderChannelEnum,
  beatVisitOutcomeEnum,
  nonProductiveReasonEnum,
  schemeTypeEnum,
  creditGateStatusEnum,
  orderFulfillmentStatusEnum,
  epodStatusEnum,
  uomLevelEnum,
} from "./00-enums";

// ============================================================================
// DOMAIN 5: CUSTOMER 360, BEAT SFA, POS SHIFTS, TRADE SCHEMES, ORDERS & DISPATCH
// (`FR-CUS-01` to `FR-CUS-05`, `FR-OT-01` to `FR-OT-09`, `FR-POS-01` to `FR-POS-06`,
//  `FR-SCH-01` to `FR-SCH-04`, `FR-DSP-01` to `FR-DSP-04`)
// ============================================================================

/**
 * 6.1 ROUTE_BEATS — Geographic Beat / Route hierarchy (`Region -> City -> Territory -> Beat`).
 */
export const routeBeats = pgTable(
  "route_beats",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    branchId: uuid("branch_id")
      .references(() => tenantBranches.id, { onDelete: "cascade" })
      .notNull(),
    beatCode: varchar("beat_code", { length: 50 }).notNull(),
    beatName: varchar("beat_name", { length: 150 }).notNull(),
    cityOrZone: varchar("city_or_zone", { length: 100 }).notNull(),
    territoryName: varchar("territory_name", { length: 100 }),
    scheduledDayOfWeek: varchar("scheduled_day_of_week", { length: 30 }),
    assignedOrderTakerUserId: uuid("assigned_order_taker_user_id").references(
      () => globalUsers.id,
      { onDelete: "set null" }
    ),
    assignedDriverUserId: uuid("assigned_driver_user_id").references(
      () => globalUsers.id,
      { onDelete: "set null" }
    ),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (table) => [
    index("idx_route_beats_tenant").on(table.tenantId),
    uniqueIndex("uq_route_beat_code").on(table.tenantId, table.beatCode),
  ]
);

/**
 * 6.2 CUSTOMERS — Customer 360 Profile supporting Wholesalers (`Rs. 78`),
 * Business Retailers (`Rs. 85`), VIP Members (`Rs. 95`), and End Users (`Rs. 100`),
 * plus 4-Factor Credit Control (`FR-FIN-01`) and Parent-Child retail chains (`FR-CUS-03`).
 */
export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    parentChainCustomerId: uuid("parent_chain_customer_id"),
    linkedNetworkTenantId: uuid("linked_network_tenant_id").references(
      () => tenants.id,
      { onDelete: "set null" }
    ),
    assignedRouteBeatId: uuid("assigned_route_beat_id").references(
      () => routeBeats.id,
      { onDelete: "set null" }
    ),
    visitSequenceOrder: integer("visit_sequence_order").default(1).notNull(),
    customerCode: varchar("customer_code", { length: 60 }).notNull(),
    shopOrBuyerName: varchar("shop_or_buyer_name", { length: 255 }).notNull(),
    ownerContactName: varchar("owner_contact_name", { length: 150 }),
    phone: varchar("phone", { length: 30 }).notNull(),
    whatsappPhone: varchar("whatsapp_phone", { length: 30 }),
    buyerTier: buyerTierEnum("buyer_tier")
      .default("BUSINESS_RETAILER")
      .notNull(),
    channelType: customerChannelTypeEnum("channel_type")
      .default("GENERAL_TRADE_KIRANA")
      .notNull(),
    taxRegistrationNo: varchar("tax_registration_no", { length: 100 }),
    isTaxFiler: boolean("is_tax_filer").default(false).notNull(),
    address: text("address"),
    gpsLatitude: numeric("gps_latitude", { precision: 10, scale: 7 }),
    gpsLongitude: numeric("gps_longitude", { precision: 10, scale: 7 }),
    allowCreditBilling: boolean("allow_credit_billing").default(true).notNull(),
    allowChequePayment: boolean("allow_cheque_payment").default(true).notNull(),
    creditLimitAmount: numeric("credit_limit_amount", {
      precision: 14,
      scale: 2,
    })
      .default("50000.00")
      .notNull(),
    creditAgingLimitDays: integer("credit_aging_limit_days")
      .default(15)
      .notNull(),
    maxOpenUnpaidBills: integer("max_open_unpaid_bills").default(3).notNull(),
    currentOutstandingBalance: numeric("current_outstanding_balance", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    hasChequeBounceLock: boolean("has_cheque_bounce_lock")
      .default(false)
      .notNull(),
    maxAnnualDamageReturnPct: numeric("max_annual_damage_return_pct", {
      precision: 5,
      scale: 2,
    })
      .default("1.50")
      .notNull(),
    loyaltyPointsBalance: integer("loyalty_points_balance").default(0).notNull(),
    lastOrderDate: date("last_order_date"),
    averageOrderFrequencyDays: integer("average_order_frequency_days").default(
      7
    ),
    shopPhotoUrl: text("shop_photo_url"),
    documentPhotoUrl: text("document_photo_url"),
    isVerifiedActive: boolean("is_verified_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_customers_tenant_tier").on(table.tenantId, table.buyerTier),
    index("idx_customers_tenant_beat").on(
      table.tenantId,
      table.assignedRouteBeatId
    ),
    index("idx_customers_tenant_phone").on(table.tenantId, table.phone),
    uniqueIndex("uq_customer_code").on(table.tenantId, table.customerCode),
  ]
);

/**
 * 6.3 ORDER_TAKER_BEAT_VISITS — Field SFA Check-In, GPS Geofence Verification,
 * and Mandatory Non-Productive Call Logging (`FR-OT-01` to `FR-OT-03`).
 */
export const orderTakerBeatVisits = pgTable(
  "order_taker_beat_visits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    routeBeatId: uuid("route_beat_id").references(() => routeBeats.id),
    orderTakerUserId: uuid("order_taker_user_id")
      .references(() => globalUsers.id)
      .notNull(),
    customerId: uuid("customer_id")
      .references(() => customers.id, { onDelete: "cascade" })
      .notNull(),
    visitDate: date("visit_date").notNull(),
    gpsLatitude: numeric("gps_latitude", { precision: 10, scale: 7 }),
    gpsLongitude: numeric("gps_longitude", { precision: 10, scale: 7 }),
    distanceFromShopMeters: numeric("distance_from_shop_meters", {
      precision: 10,
      scale: 2,
    }),
    isWithinShopGeofence: boolean("is_within_shop_geofence")
      .default(true)
      .notNull(),
    outcome: beatVisitOutcomeEnum("outcome").notNull(),
    nonProductiveReason: nonProductiveReasonEnum("non_productive_reason"),
    shopFrontPhotoUrl: text("shop_front_photo_url"),
    notes: text("notes"),
    visitedAt: timestamp("visited_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_beat_visits_tenant_date").on(table.tenantId, table.visitDate),
    index("idx_beat_visits_salesman").on(
      table.tenantId,
      table.orderTakerUserId,
      table.visitDate
    ),
  ]
);

/**
 * 6.4 TRADE_SCHEMES — Automated Promotional Engine (`12+1 Free`, Cross-SKU, % Slabs,
 * Mix & Match) with Supplier-Funded vs. Distributor-Funded tagging (`FR-SCH-01` to `FR-SCH-04`).
 */
export const tradeSchemes = pgTable(
  "trade_schemes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    brandDivisionId: uuid("brand_division_id").references(
      () => brandDivisions.id
    ),
    schemeCode: varchar("scheme_code", { length: 60 }).notNull(),
    schemeName: varchar("scheme_name", { length: 255 }).notNull(),
    schemeType: schemeTypeEnum("scheme_type").notNull(),
    qualifyingProductId: uuid("qualifying_product_id").references(
      () => products.id
    ),
    minQualifyingBaseQty: numeric("min_qualifying_base_qty", {
      precision: 14,
      scale: 4,
    }).default("0.0000"),
    minQualifyingInvoiceValueRs: numeric("min_qualifying_invoice_value_rs", {
      precision: 14,
      scale: 2,
    }).default("0.00"),
    freeIssueProductId: uuid("free_issue_product_id").references(
      () => products.id
    ),
    freeIssueBaseQty: numeric("free_issue_base_qty", {
      precision: 14,
      scale: 4,
    }).default("0.0000"),
    isProRataRepeatable: boolean("is_pro_rata_repeatable")
      .default(true)
      .notNull(),
    flatDiscountPct: numeric("flat_discount_pct", {
      precision: 6,
      scale: 2,
    }).default("0.00"),
    eligibleBuyerTier: buyerTierEnum("eligible_buyer_tier"),
    supplierFundedRatioPct: numeric("supplier_funded_ratio_pct", {
      precision: 6,
      scale: 2,
    })
      .default("100.00")
      .notNull(),
    maxBudgetCapRs: numeric("max_budget_cap_rs", { precision: 14, scale: 2 }),
    consumedBudgetRs: numeric("consumed_budget_rs", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    validFrom: date("valid_from").notNull(),
    validTo: date("valid_to").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (table) => [
    index("idx_schemes_tenant_active").on(
      table.tenantId,
      table.isActive,
      table.validTo
    ),
    uniqueIndex("uq_scheme_code").on(table.tenantId, table.schemeCode),
  ]
);

/**
 * 6.5 POS_SHIFT_SESSIONS — Counter POS Shift Open/Close, Opening Float, Blind Cash Count,
 * and X-Report / Z-Report reconciliation (`FR-POS-05`).
 */
export const posShiftSessions = pgTable(
  "pos_shift_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    warehouseStoreId: uuid("warehouse_store_id")
      .references(() => warehouses.id)
      .notNull(),
    cashierUserId: uuid("cashier_user_id")
      .references(() => globalUsers.id)
      .notNull(),
    shiftNumber: varchar("shift_number", { length: 50 }).notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    openingFloatCash: numeric("opening_float_cash", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    systemExpectedCash: numeric("system_expected_cash", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    physicalCountedCash: numeric("physical_counted_cash", {
      precision: 14,
      scale: 2,
    }),
    cashVarianceShortOrExcess: numeric("cash_variance_short_or_excess", {
      precision: 14,
      scale: 2,
    }).default("0.00"),
    isClosed: boolean("is_closed").default(false).notNull(),
  },
  (table) => [
    index("idx_pos_shifts_tenant_store").on(
      table.tenantId,
      table.warehouseStoreId,
      table.isClosed
    ),
  ]
);

/**
 * 6.6 SALES_ORDERS — Unified Omnichannel Order header (Counter POS, Field Order Taker,
 * B2B/B2C Self-Service Portal, Van Sales, and Connected Network PO Sync).
 */
export const salesOrders = pgTable(
  "sales_orders",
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
    orderNumber: varchar("order_number", { length: 80 }).notNull(),
    orderChannel: orderChannelEnum("order_channel").notNull(),
    appliedBuyerTier: buyerTierEnum("applied_buyer_tier").notNull(),
    bookedByUserId: uuid("booked_by_user_id").references(() => globalUsers.id),
    creditGateStatus: creditGateStatusEnum("credit_gate_status")
      .default("PASSED")
      .notNull(),
    creditOverrideByUserId: uuid("credit_override_by_user_id").references(
      () => globalUsers.id
    ),
    fulfillmentStatus: orderFulfillmentStatusEnum("fulfillment_status")
      .default("SOFT_LOCKED_PENDING")
      .notNull(),
    isFrozenByChequeBounce: boolean("is_frozen_by_cheque_bounce")
      .default(false)
      .notNull(),
    grossTotalAmount: numeric("gross_total_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    schemeDiscountTotal: numeric("scheme_discount_total", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    bargainDiscountTotal: numeric("bargain_discount_total", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    taxTotalAmount: numeric("tax_total_amount", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    netPayableAmount: numeric("net_payable_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    offlineClientUuid: uuid("offline_client_uuid"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_sales_orders_tenant_status").on(
      table.tenantId,
      table.fulfillmentStatus
    ),
    index("idx_sales_orders_tenant_customer").on(
      table.tenantId,
      table.customerId
    ),
    uniqueIndex("uq_sales_order_number").on(table.tenantId, table.orderNumber),
  ]
);

/**
 * 6.7 SALES_ORDER_LINES — Captures FEFO batch allocation, Tier Price (`Rs. 100/85/78`),
 * Bargained Price (`>= Floor`), `effective_net_unit_price` for Pro-Rata Claim Clawback (`EC-01`),
 * and Supplier-Funded Scheme amount for Upstream Claim Recovery (`FR-CLM-SUP-03`).
 */
export const salesOrderLines = pgTable(
  "sales_order_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    salesOrderId: uuid("sales_order_id")
      .references(() => salesOrders.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    allocatedBatchId: uuid("allocated_batch_id").references(
      () => inventoryBatches.id
    ),
    orderedUom: uomLevelEnum("ordered_uom").notNull(),
    orderedQty: numeric("ordered_qty", { precision: 14, scale: 4 }).notNull(),
    orderedBaseQty: numeric("ordered_base_qty", {
      precision: 14,
      scale: 4,
    }).notNull(),
    freeSchemeBaseQty: numeric("free_scheme_base_qty", {
      precision: 14,
      scale: 4,
    })
      .default("0.0000")
      .notNull(),
    backorderedBaseQty: numeric("backordered_base_qty", {
      precision: 14,
      scale: 4,
    })
      .default("0.0000")
      .notNull(),
    standardTierUnitPrice: numeric("standard_tier_unit_price", {
      precision: 14,
      scale: 2,
    }).notNull(),
    negotiatedUnitPrice: numeric("negotiated_unit_price", {
      precision: 14,
      scale: 2,
    }).notNull(),
    minFloorPriceSnapshot: numeric("min_floor_price_snapshot", {
      precision: 14,
      scale: 2,
    }).notNull(),
    effectiveNetUnitPriceAfterScheme: numeric(
      "effective_net_unit_price_after_scheme",
      { precision: 14, scale: 4 }
    ).notNull(),
    appliedSchemeId: uuid("applied_scheme_id").references(
      () => tradeSchemes.id
    ),
    supplierFundedDiscountAmount: numeric("supplier_funded_discount_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    distributorFundedDiscountAmount: numeric(
      "distributor_funded_discount_amount",
      { precision: 14, scale: 2 }
    )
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
    index("idx_order_lines_tenant_order").on(
      table.tenantId,
      table.salesOrderId
    ),
    index("idx_order_lines_batch").on(table.tenantId, table.allocatedBatchId),
  ]
);

/**
 * 6.8 DISPATCH_LOAD_SHEETS — Consolidated Route Load Sheet & Master Pick List (`Layout P-02`).
 */
export const dispatchLoadSheets = pgTable(
  "dispatch_load_sheets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    warehouseId: uuid("warehouse_id")
      .references(() => warehouses.id)
      .notNull(),
    routeBeatId: uuid("route_beat_id").references(() => routeBeats.id),
    driverUserId: uuid("driver_user_id")
      .references(() => globalUsers.id)
      .notNull(),
    loadSheetNumber: varchar("load_sheet_number", { length: 80 }).notNull(),
    vehiclePlateNumber: varchar("vehicle_plate_number", { length: 50 }),
    dispatchDate: date("dispatch_date").notNull(),
    totalInvoicesCount: integer("total_invoices_count").default(0).notNull(),
    totalWeightKg: numeric("total_weight_kg", {
      precision: 14,
      scale: 2,
    }).default("0.00"),
    emptyCratesToCollectCount: integer("empty_crates_to_collect_count")
      .default(0)
      .notNull(),
    isDispatchedFromGate: boolean("is_dispatched_from_gate")
      .default(false)
      .notNull(),
    isEodSettled: boolean("is_eod_settled").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_load_sheets_tenant_date").on(table.tenantId, table.dispatchDate),
    uniqueIndex("uq_load_sheet_number").on(
      table.tenantId,
      table.loadSheetNumber
    ),
  ]
);

/**
 * 6.9 SALES_INVOICES — Final Tax Invoice / Counter POS Bill (`Layout P-01`), Split Tender
 * Breakdown (`FR-POS-04`), and Driver Delivery e-POD Verification (`FR-DSP-03`).
 */
export const salesInvoices = pgTable(
  "sales_invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    salesOrderId: uuid("sales_order_id")
      .references(() => salesOrders.id)
      .notNull(),
    customerId: uuid("customer_id")
      .references(() => customers.id)
      .notNull(),
    posShiftId: uuid("pos_shift_id").references(() => posShiftSessions.id),
    dispatchLoadSheetId: uuid("dispatch_load_sheet_id").references(
      () => dispatchLoadSheets.id
    ),
    invoiceNumber: varchar("invoice_number", { length: 80 }).notNull(),
    invoiceDate: date("invoice_date").notNull(),
    grossAmount: numeric("gross_amount", { precision: 14, scale: 2 }).notNull(),
    totalDiscountAmount: numeric("total_discount_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    spotClaimDeductedAmount: numeric("spot_claim_deducted_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    totalTaxAmount: numeric("total_tax_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    netPayableAmount: numeric("net_payable_amount", {
      precision: 14,
      scale: 2,
    }).notNull(),
    cashPaidAmount: numeric("cash_paid_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    cardOrQrPaidAmount: numeric("card_or_qr_paid_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    creditNoteAdjustedAmount: numeric("credit_note_adjusted_amount", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    balanceDueOnKhata: numeric("balance_due_on_khata", {
      precision: 14,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    epodStatus: epodStatusEnum("epod_status")
      .default("COUNTER_HANDOVER")
      .notNull(),
    deliveryOtpCode: varchar("delivery_otp_code", { length: 10 }),
    epodSignatureOrPhotoUrl: text("epod_signature_or_photo_url"),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_invoices_tenant_customer_aging").on(
      table.tenantId,
      table.customerId,
      table.invoiceDate
    ),
    index("idx_invoices_tenant_open_khata").on(
      table.tenantId,
      table.customerId,
      table.balanceDueOnKhata
    ),
    index("idx_invoices_tenant_date_epod").on(
      table.tenantId,
      table.invoiceDate,
      table.epodStatus
    ),
    index("idx_invoices_tenant_load_sheet").on(
      table.tenantId,
      table.dispatchLoadSheetId
    ),
    uniqueIndex("uq_sales_invoice_number").on(
      table.tenantId,
      table.invoiceNumber
    ),
  ]
);
