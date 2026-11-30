import { pgEnum } from "drizzle-orm/pg-core";

// ============================================================================
// DOMAIN 1: SAAS MULTI-TENANCY, WHITE-LABEL & NETWORK ENUMS
// ============================================================================

export const businessTypeEnum = pgEnum("business_type", [
  "COMPANY_PRINCIPAL",
  "DISTRIBUTOR",
  "WHOLESALER",
  "RETAIL_MART",
  "HYBRID",
]);

export const industryPresetEnum = pgEnum("industry_preset", [
  "FMCG_PHARMA",
  "ELECTRONICS_IMEI",
  "APPAREL_MATRIX",
  "GENERAL_WHOLESALE",
]);

export const subscriptionPlanEnum = pgEnum("subscription_plan", [
  "FREE_STARTER",
  "PROFESSIONAL",
  "ENTERPRISE",
]);

export const tenantStatusEnum = pgEnum("tenant_status", [
  "ACTIVE",
  "TRIAL",
  "SUSPENDED",
  "ARCHIVED",
]);

export const networkRelationshipTypeEnum = pgEnum("network_relationship_type", [
  "SUPPLIER_TO_DISTRIBUTOR",
  "COMPANY_DEPOT_HOST",
  "DISTRIBUTOR_TO_RETAILER_POS",
]);

export const networkLinkStatusEnum = pgEnum("network_link_status", [
  "PENDING",
  "ACTIVE",
  "PAUSED",
  "REVOKED",
]);

export const personaRoleTypeEnum = pgEnum("persona_role_type", [
  "SAAS_SUPER_ADMIN",
  "OWNER_CEO",
  "OPERATIONS_MANAGER",
  "BILLING_OPERATOR_POS",
  "PROCUREMENT_OFFICER",
  "WAREHOUSE_MANAGER",
  "ORDER_TAKER_SFA",
  "VAN_SALESMAN",
  "DELIVERY_DRIVER",
  "CLAIMS_INSPECTOR",
  "FINANCE_CASHIER",
  "B2B_RETAILER_BUYER",
  "B2C_END_USER_BUYER",
  "SUPPLIER_PRINCIPAL_REP",
]);

// ============================================================================
// DOMAIN 2: PRODUCT CATALOG, MULTI-UOM & MULTI-TIER PRICING ENUMS
// ============================================================================

export const uomLevelEnum = pgEnum("uom_level", [
  "PIECE",
  "DOZEN",
  "INNER_BOX",
  "MASTER_CARTON",
  "PALLET",
  "KG",
  "LITER",
  "METER",
]);

export const buyerTierEnum = pgEnum("buyer_tier", [
  "END_USER_MRP",
  "VIP_MEMBER",
  "BUSINESS_RETAILER",
  "WHOLESALER",
  "SUB_DISTRIBUTOR",
  "INSTITUTIONAL",
]);

// ============================================================================
// DOMAIN 3: WAREHOUSE WMS, FEFO, SOFT-LOCKS & COMPANY DEPOT ENUMS
// ============================================================================

export const warehouseTypeEnum = pgEnum("warehouse_type", [
  "MAIN_GODOWN",
  "RETAIL_POS_STORE",
  "VAN_VEHICLE",
  "COLD_STORAGE",
  "QUARANTINE_ZONE",
]);

export const stockOwnershipTypeEnum = pgEnum("stock_ownership_type", [
  "DISTRIBUTOR_OWN",
  "COMPANY_DEPOT_CONSIGNMENT",
]);

export const stockBucketEnum = pgEnum("stock_bucket", [
  "SALEABLE",
  "SOFT_LOCKED_RESERVED",
  "PROMO_QUOTA_HOLD",
  "QUARANTINE_INSPECTION",
  "DAMAGED_SUPPLIER_CLAIM",
  "FREE_PROMO_POOL",
  "IN_TRANSIT_GIT",
]);

export const softLockStatusEnum = pgEnum("soft_lock_status", [
  "ACTIVE_LOCK",
  "CONSUMED_BY_INVOICE",
  "EXPIRED",
  "OVERRIDDEN_BY_POS_PRIORITY",
  "CANCELLED",
]);

export const companyDepotModeEnum = pgEnum("company_depot_mode", [
  "MODE_A_3PL_CF_DISPATCH",
  "MODE_B_CONSIGNMENT_TO_PURCHASE",
  "MODE_C_AUTO_DRAWDOWN_ON_SALE",
  "HYBRID_ALL",
]);

export const companyDepotMovementTypeEnum = pgEnum(
  "company_depot_movement_type",
  [
    "INWARD_FROM_COMPANY",
    "DISPATCH_ON_COMPANY_BEHALF",
    "CONVERT_TO_DISTRIBUTOR_OWN_PURCHASE",
    "DEPOT_DAMAGE_OR_EXPIRY_CLAIM",
    "RETURN_FROM_CF_BUYER",
  ]
);

export const serialStatusEnum = pgEnum("serial_status", [
  "IN_WAREHOUSE",
  "SOLD_TO_CUSTOMER",
  "RETURNED_QUARANTINE",
  "RETURNED_TO_SUPPLIER",
]);

// ============================================================================
// DOMAIN 4: SUPPLIER PROCUREMENT, ASN & BLIND GRN ENUMS
// ============================================================================

export const purchaseOrderStatusEnum = pgEnum("purchase_order_status", [
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED_SENT",
  "PARTIALLY_RECEIVED",
  "FULLY_RECEIVED",
  "CANCELLED",
]);

export const grnOwnershipModeEnum = pgEnum("grn_ownership_mode", [
  "DIRECT_PURCHASE",
  "COMPANY_DEPOT_STORAGE",
]);

export const grnStatusEnum = pgEnum("grn_status", [
  "BLIND_COUNT_IN_PROGRESS",
  "DISCREPANCY_REVIEW",
  "VERIFIED_POSTED",
  "CANCELLED",
]);

export const landedCostMethodEnum = pgEnum("landed_cost_method", [
  "BY_VALUE",
  "BY_QUANTITY",
  "BY_WEIGHT",
  "BY_VOLUME",
]);

// ============================================================================
// DOMAIN 5: OMNICHANNEL SALES, SCHEMES, CREDIT GATE & DISPATCH ENUMS
// ============================================================================

export const customerChannelTypeEnum = pgEnum("customer_channel_type", [
  "GENERAL_TRADE_KIRANA",
  "WHOLESALE_SUB_DIST",
  "MODERN_TRADE_SUPERMARKET",
  "PHARMACY",
  "HORECA",
  "INSTITUTIONAL",
  "WALK_IN_END_USER",
]);

export const orderChannelEnum = pgEnum("order_channel", [
  "POS_COUNTER",
  "ORDER_TAKER_APP",
  "B2B_RETAILER_PORTAL",
  "B2C_END_USER_APP",
  "VAN_SALES",
  "TELE_SALES_DESK",
  "NETWORK_PO_SYNC",
]);

export const beatVisitOutcomeEnum = pgEnum("beat_visit_outcome", [
  "PRODUCTIVE_ORDER",
  "NON_PRODUCTIVE_NO_ORDER",
  "COLLECTION_ONLY",
  "CLAIM_PICKUP_ONLY",
]);

export const nonProductiveReasonEnum = pgEnum("non_productive_reason", [
  "SHOP_CLOSED",
  "OWNER_BUSY",
  "SUFFICIENT_STOCK_AVAILABLE",
  "PRICE_DISPUTE",
  "CREDIT_BLOCKED",
  "COMPETITOR_SCHEME",
]);

export const schemeTypeEnum = pgEnum("scheme_type", [
  "SAME_SKU_FREE_ISSUE",
  "CROSS_SKU_FREE_ISSUE",
  "QUANTITY_SLAB_DISCOUNT",
  "INVOICE_VALUE_DISCOUNT",
  "MIX_AND_MATCH_BUNDLE",
]);

export const creditGateStatusEnum = pgEnum("credit_gate_status", [
  "PASSED",
  "HELD_LIMIT_EXCEEDED",
  "HELD_OVERDUE_BILLS",
  "HELD_MAX_OPEN_BILLS",
  "HELD_CHEQUE_BOUNCE_LOCK",
  "MANAGER_OVERRIDDEN",
]);

export const orderFulfillmentStatusEnum = pgEnum("order_fulfillment_status", [
  "DRAFT_PARKED",
  "SOFT_LOCKED_PENDING",
  "PRICE_VARIANCE_HOLD",
  "APPROVED_FOR_PICKING",
  "PACKED_ON_LOAD_SHEET",
  "INVOICED_DISPATCHED",
  "DELIVERED_FULL",
  "DELIVERED_PARTIAL",
  "BACKORDERED_SHORT_STOCK",
  "CANCELLED_OR_REJECTED",
]);

export const epodStatusEnum = pgEnum("epod_status", [
  "COUNTER_HANDOVER",
  "IN_TRANSIT",
  "DELIVERED_OTP_VERIFIED",
  "DELIVERED_SIGNATURE_VERIFIED",
  "PARTIAL_DELIVERY_EXCEPTION",
  "REJECTED_AT_DOORSTEP",
]);

// ============================================================================
// DOMAIN 6: BIDIRECTIONAL STOCK CLAIMS (DOWNSTREAM & UPSTREAM) ENUMS
// ============================================================================

export const claimSettlementSpeedModeEnum = pgEnum(
  "claim_settlement_speed_mode",
  ["INSTANT_SPOT_WITHIN_THRESHOLD", "WAREHOUSE_INSPECTION_REQUIRED"]
);

export const customerClaimCategoryEnum = pgEnum("customer_claim_category", [
  "TRANSIT_DAMAGE_LEAKAGE",
  "SHORT_DELIVERY",
  "WRONG_SKU_OR_BATCH",
  "EXPIRED_OR_NEAR_EXPIRY",
  "MANUFACTURING_DEFECT",
  "PRODUCT_RECALL",
  "POS_COUNTER_EXCHANGE",
  "RATE_OR_SCHEME_OMISSION",
]);

export const customerClaimStatusEnum = pgEnum("customer_claim_status", [
  "INITIATED",
  "RMA_PICKUP_ASSIGNED",
  "PICKED_UP_IN_TRANSIT",
  "IN_WAREHOUSE_QUARANTINE",
  "INSPECTED_APPROVED",
  "SETTLED",
  "REJECTED_FRAUD_OR_POLICY",
]);

export const claimSettlementMethodEnum = pgEnum("claim_settlement_method", [
  "DEDUCTED_ON_CURRENT_BILL",
  "CREDIT_NOTE_TO_KHATA",
  "FREE_REPLACEMENT_ORDER",
  "CASH_REFUND",
]);

export const inspectionDispositionEnum = pgEnum("inspection_disposition", [
  "PENDING_INSPECTION",
  "GOOD_RESTOCK_TO_SALEABLE",
  "DAMAGED_EXPIRED_SUPPLIER_CLAIMABLE",
  "REJECTED_DISTRIBUTOR_WRITE_OFF",
]);

export const supplierClaimTypeEnum = pgEnum("supplier_claim_type", [
  "INBOUND_GRN_SHORTAGE_DAMAGE",
  "MARKET_RETURN_DAMAGE_EXPIRY",
  "SCHEME_FREE_GOODS_REIMBURSEMENT",
  "PRICE_DROP_STOCK_PROTECTION",
  "TARGET_REBATE_AND_HANDLING",
  "COMPANY_DEPOT_STOCK_EXPIRY_DAMAGE",
]);

export const supplierClaimStatusEnum = pgEnum("supplier_claim_status", [
  "ACCUMULATING_DRAFT",
  "SUBMITTED_TO_SUPPLIER",
  "QUERY_RAISED_BY_SUPPLIER",
  "APPROVED_FULL",
  "APPROVED_PARTIAL",
  "SETTLED_IN_AP_KHATA",
  "DISALLOWED_WRITTEN_OFF",
]);

// ============================================================================
// DOMAIN 7: ROZNAMCHA, KHATA, PDC VAULT, DOUBLE-ENTRY GL & SECURITY ENUMS
// ============================================================================

export const paymentModeEnum = pgEnum("payment_mode", [
  "CASH",
  "CARD_POS",
  "BANK_TRANSFER_QR",
  "CHEQUE_PDC",
  "MOBILE_WALLET",
  "CREDIT_NOTE_ADJUSTMENT",
  "SPLIT_TENDER",
]);

export const collectionVerificationStatusEnum = pgEnum(
  "collection_verification_status",
  [
    "PROVISIONAL_COLLECTED_IN_FIELD",
    "VERIFIED_IN_CASHIER_SAFE",
    "BOUNCED_REVERSED",
  ]
);

export const pdcChequeStatusEnum = pgEnum("pdc_cheque_status", [
  "COLLECTED_IN_FIELD",
  "IN_CASHIER_SAFE",
  "DEPOSITED_IN_BANK",
  "CLEARED",
  "BOUNCED_DISHONORED",
  "RETURNED_TO_CUSTOMER",
]);

export const glAccountCategoryEnum = pgEnum("gl_account_category", [
  "ASSET",
  "LIABILITY",
  "EQUITY",
  "REVENUE",
  "COST_OF_GOODS_SOLD",
  "EXPENSE",
]);

export const journalSourceTypeEnum = pgEnum("journal_source_type", [
  "POS_COUNTER_INVOICE",
  "POS_COUNTER_RETURN_REFUND",
  "ROUTE_DELIVERY_INVOICE",
  "VAN_SALES_INVOICE",
  "SUPPLIER_GRN_PURCHASE",
  "SUPPLIER_PAYMENT_SETTLEMENT",
  "COMPANY_DEPOT_CONVERSION",
  "CUSTOMER_PAYMENT_COLLECTION",
  "SALESMAN_EOD_CASH_SHORTAGE",
  "PDC_CHEQUE_BOUNCE_REVERSAL",
  "CUSTOMER_CLAIM_CREDIT_NOTE",
  "SUPPLIER_CLAIM_DEBIT_NOTE",
  "ROUTE_OR_PETTY_EXPENSE",
  "EXPENSE_VOID_REVERSAL",
  "MANUAL_ADJUSTMENT_VOUCHER",
]);

export const makerCheckerActionTypeEnum = pgEnum("maker_checker_action_type", [
  "FLOOR_PRICE_BARGAIN_OVERRIDE",
  "SOFT_LOCK_POS_PRIORITY_OVERRIDE",
  "CREDIT_GATE_HOLD_OVERRIDE",
  "STOCK_VARIANCE_WRITE_OFF",
  "HIGH_VALUE_CLAIM_APPROVAL",
  "OFFLINE_PRICE_VARIANCE_APPROVAL",
]);

export const approvalStatusEnum = pgEnum("approval_status", [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "EXPIRED",
]);

// ============================================================================
// DOMAIN 8: IN-APP NOTIFICATIONS, CHAT COALESCING & TICKER ANNOUNCEMENTS
// ============================================================================

export const notificationSeverityEnum = pgEnum("notification_severity", [
  "INFO",
  "SUCCESS",
  "WARNING",
  "URGENT",
  "CRITICAL",
]);

export const notificationEventTypeEnum = pgEnum("notification_event_type", [
  "ORDER_PLACED",
  "ORDER_APPROVED",
  "ORDER_REJECTED",
  "ORDER_DISPATCHED",
  "ORDER_DELIVERED",
  "CREDIT_HOLD",
  "SOFT_LOCK_PREEMPTED",
  "FLOOR_OVERRIDE_REQUEST",
  "OVERRIDE_DECISION",
  "CLAIM_SUBMITTED",
  "CLAIM_APPROVED",
  "CLAIM_REJECTED",
  "PAYMENT_RECEIPT",
  "PDC_BOUNCED",
  "LOW_STOCK_ALERT",
  "EXPIRY_WARNING",
  "CHAT_MESSAGE",
  "SYSTEM_BROADCAST",
]);

export const announcementAudienceEnum = pgEnum("announcement_audience", [
  "ALL_USERS",
  "COMPANY_STAFF_ONLY",
  "CUSTOMERS_ONLY",
  "SELECTED_USERS",
]);
