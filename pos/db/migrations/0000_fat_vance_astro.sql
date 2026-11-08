CREATE TYPE "public"."approval_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."beat_visit_outcome" AS ENUM('PRODUCTIVE_ORDER', 'NON_PRODUCTIVE_NO_ORDER', 'COLLECTION_ONLY', 'CLAIM_PICKUP_ONLY');--> statement-breakpoint
CREATE TYPE "public"."business_type" AS ENUM('COMPANY_PRINCIPAL', 'DISTRIBUTOR', 'WHOLESALER', 'RETAIL_MART', 'HYBRID');--> statement-breakpoint
CREATE TYPE "public"."buyer_tier" AS ENUM('END_USER_MRP', 'VIP_MEMBER', 'BUSINESS_RETAILER', 'WHOLESALER', 'SUB_DISTRIBUTOR', 'INSTITUTIONAL');--> statement-breakpoint
CREATE TYPE "public"."claim_settlement_method" AS ENUM('DEDUCTED_ON_CURRENT_BILL', 'CREDIT_NOTE_TO_KHATA', 'FREE_REPLACEMENT_ORDER', 'CASH_REFUND');--> statement-breakpoint
CREATE TYPE "public"."claim_settlement_speed_mode" AS ENUM('INSTANT_SPOT_WITHIN_THRESHOLD', 'WAREHOUSE_INSPECTION_REQUIRED');--> statement-breakpoint
CREATE TYPE "public"."collection_verification_status" AS ENUM('PROVISIONAL_COLLECTED_IN_FIELD', 'VERIFIED_IN_CASHIER_SAFE', 'BOUNCED_REVERSED');--> statement-breakpoint
CREATE TYPE "public"."company_depot_mode" AS ENUM('MODE_A_3PL_CF_DISPATCH', 'MODE_B_CONSIGNMENT_TO_PURCHASE', 'MODE_C_AUTO_DRAWDOWN_ON_SALE', 'HYBRID_ALL');--> statement-breakpoint
CREATE TYPE "public"."company_depot_movement_type" AS ENUM('INWARD_FROM_COMPANY', 'DISPATCH_ON_COMPANY_BEHALF', 'CONVERT_TO_DISTRIBUTOR_OWN_PURCHASE', 'DEPOT_DAMAGE_OR_EXPIRY_CLAIM', 'RETURN_FROM_CF_BUYER');--> statement-breakpoint
CREATE TYPE "public"."credit_gate_status" AS ENUM('PASSED', 'HELD_LIMIT_EXCEEDED', 'HELD_OVERDUE_BILLS', 'HELD_MAX_OPEN_BILLS', 'HELD_CHEQUE_BOUNCE_LOCK', 'MANAGER_OVERRIDDEN');--> statement-breakpoint
CREATE TYPE "public"."customer_channel_type" AS ENUM('GENERAL_TRADE_KIRANA', 'WHOLESALE_SUB_DIST', 'MODERN_TRADE_SUPERMARKET', 'PHARMACY', 'HORECA', 'INSTITUTIONAL', 'WALK_IN_END_USER');--> statement-breakpoint
CREATE TYPE "public"."customer_claim_category" AS ENUM('TRANSIT_DAMAGE_LEAKAGE', 'SHORT_DELIVERY', 'WRONG_SKU_OR_BATCH', 'EXPIRED_OR_NEAR_EXPIRY', 'MANUFACTURING_DEFECT', 'PRODUCT_RECALL', 'POS_COUNTER_EXCHANGE', 'RATE_OR_SCHEME_OMISSION');--> statement-breakpoint
CREATE TYPE "public"."customer_claim_status" AS ENUM('INITIATED', 'RMA_PICKUP_ASSIGNED', 'PICKED_UP_IN_TRANSIT', 'IN_WAREHOUSE_QUARANTINE', 'INSPECTED_APPROVED', 'SETTLED', 'REJECTED_FRAUD_OR_POLICY');--> statement-breakpoint
CREATE TYPE "public"."epod_status" AS ENUM('COUNTER_HANDOVER', 'IN_TRANSIT', 'DELIVERED_OTP_VERIFIED', 'DELIVERED_SIGNATURE_VERIFIED', 'PARTIAL_DELIVERY_EXCEPTION', 'REJECTED_AT_DOORSTEP');--> statement-breakpoint
CREATE TYPE "public"."gl_account_category" AS ENUM('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'COST_OF_GOODS_SOLD', 'EXPENSE');--> statement-breakpoint
CREATE TYPE "public"."grn_ownership_mode" AS ENUM('DIRECT_PURCHASE', 'COMPANY_DEPOT_STORAGE');--> statement-breakpoint
CREATE TYPE "public"."grn_status" AS ENUM('BLIND_COUNT_IN_PROGRESS', 'DISCREPANCY_REVIEW', 'VERIFIED_POSTED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."industry_preset" AS ENUM('FMCG_PHARMA', 'ELECTRONICS_IMEI', 'APPAREL_MATRIX', 'GENERAL_WHOLESALE');--> statement-breakpoint
CREATE TYPE "public"."inspection_disposition" AS ENUM('PENDING_INSPECTION', 'GOOD_RESTOCK_TO_SALEABLE', 'DAMAGED_EXPIRED_SUPPLIER_CLAIMABLE', 'REJECTED_DISTRIBUTOR_WRITE_OFF');--> statement-breakpoint
CREATE TYPE "public"."journal_source_type" AS ENUM('POS_COUNTER_INVOICE', 'ROUTE_DELIVERY_INVOICE', 'VAN_SALES_INVOICE', 'SUPPLIER_GRN_PURCHASE', 'COMPANY_DEPOT_CONVERSION', 'CUSTOMER_PAYMENT_COLLECTION', 'SALESMAN_EOD_CASH_SHORTAGE', 'PDC_CHEQUE_BOUNCE_REVERSAL', 'CUSTOMER_CLAIM_CREDIT_NOTE', 'SUPPLIER_CLAIM_DEBIT_NOTE', 'ROUTE_OR_PETTY_EXPENSE', 'MANUAL_ADJUSTMENT_VOUCHER');--> statement-breakpoint
CREATE TYPE "public"."landed_cost_method" AS ENUM('BY_VALUE', 'BY_QUANTITY', 'BY_WEIGHT', 'BY_VOLUME');--> statement-breakpoint
CREATE TYPE "public"."maker_checker_action_type" AS ENUM('FLOOR_PRICE_BARGAIN_OVERRIDE', 'SOFT_LOCK_POS_PRIORITY_OVERRIDE', 'CREDIT_GATE_HOLD_OVERRIDE', 'STOCK_VARIANCE_WRITE_OFF', 'HIGH_VALUE_CLAIM_APPROVAL', 'OFFLINE_PRICE_VARIANCE_APPROVAL');--> statement-breakpoint
CREATE TYPE "public"."network_link_status" AS ENUM('PENDING', 'ACTIVE', 'PAUSED', 'REVOKED');--> statement-breakpoint
CREATE TYPE "public"."network_relationship_type" AS ENUM('SUPPLIER_TO_DISTRIBUTOR', 'COMPANY_DEPOT_HOST', 'DISTRIBUTOR_TO_RETAILER_POS');--> statement-breakpoint
CREATE TYPE "public"."non_productive_reason" AS ENUM('SHOP_CLOSED', 'OWNER_BUSY', 'SUFFICIENT_STOCK_AVAILABLE', 'PRICE_DISPUTE', 'CREDIT_BLOCKED', 'COMPETITOR_SCHEME');--> statement-breakpoint
CREATE TYPE "public"."order_channel" AS ENUM('POS_COUNTER', 'ORDER_TAKER_APP', 'B2B_RETAILER_PORTAL', 'B2C_END_USER_APP', 'VAN_SALES', 'TELE_SALES_DESK', 'NETWORK_PO_SYNC');--> statement-breakpoint
CREATE TYPE "public"."order_fulfillment_status" AS ENUM('DRAFT_PARKED', 'SOFT_LOCKED_PENDING', 'PRICE_VARIANCE_HOLD', 'APPROVED_FOR_PICKING', 'PACKED_ON_LOAD_SHEET', 'INVOICED_DISPATCHED', 'DELIVERED_FULL', 'DELIVERED_PARTIAL', 'BACKORDERED_SHORT_STOCK', 'CANCELLED_OR_REJECTED');--> statement-breakpoint
CREATE TYPE "public"."payment_mode" AS ENUM('CASH', 'CARD_POS', 'BANK_TRANSFER_QR', 'CHEQUE_PDC', 'MOBILE_WALLET', 'CREDIT_NOTE_ADJUSTMENT', 'SPLIT_TENDER');--> statement-breakpoint
CREATE TYPE "public"."pdc_cheque_status" AS ENUM('COLLECTED_IN_FIELD', 'IN_CASHIER_SAFE', 'DEPOSITED_IN_BANK', 'CLEARED', 'BOUNCED_DISHONORED', 'RETURNED_TO_CUSTOMER');--> statement-breakpoint
CREATE TYPE "public"."persona_role_type" AS ENUM('SAAS_SUPER_ADMIN', 'OWNER_CEO', 'OPERATIONS_MANAGER', 'BILLING_OPERATOR_POS', 'PROCUREMENT_OFFICER', 'WAREHOUSE_MANAGER', 'ORDER_TAKER_SFA', 'VAN_SALESMAN', 'DELIVERY_DRIVER', 'CLAIMS_INSPECTOR', 'FINANCE_CASHIER', 'B2B_RETAILER_BUYER', 'B2C_END_USER_BUYER', 'SUPPLIER_PRINCIPAL_REP');--> statement-breakpoint
CREATE TYPE "public"."purchase_order_status" AS ENUM('DRAFT', 'PENDING_APPROVAL', 'APPROVED_SENT', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."scheme_type" AS ENUM('SAME_SKU_FREE_ISSUE', 'CROSS_SKU_FREE_ISSUE', 'QUANTITY_SLAB_DISCOUNT', 'INVOICE_VALUE_DISCOUNT', 'MIX_AND_MATCH_BUNDLE');--> statement-breakpoint
CREATE TYPE "public"."serial_status" AS ENUM('IN_WAREHOUSE', 'SOLD_TO_CUSTOMER', 'RETURNED_QUARANTINE', 'RETURNED_TO_SUPPLIER');--> statement-breakpoint
CREATE TYPE "public"."soft_lock_status" AS ENUM('ACTIVE_LOCK', 'CONSUMED_BY_INVOICE', 'EXPIRED', 'OVERRIDDEN_BY_POS_PRIORITY', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."stock_bucket" AS ENUM('SALEABLE', 'SOFT_LOCKED_RESERVED', 'PROMO_QUOTA_HOLD', 'QUARANTINE_INSPECTION', 'DAMAGED_SUPPLIER_CLAIM', 'FREE_PROMO_POOL', 'IN_TRANSIT_GIT');--> statement-breakpoint
CREATE TYPE "public"."stock_ownership_type" AS ENUM('DISTRIBUTOR_OWN', 'COMPANY_DEPOT_CONSIGNMENT');--> statement-breakpoint
CREATE TYPE "public"."subscription_plan" AS ENUM('FREE_STARTER', 'PROFESSIONAL', 'ENTERPRISE');--> statement-breakpoint
CREATE TYPE "public"."supplier_claim_status" AS ENUM('ACCUMULATING_DRAFT', 'SUBMITTED_TO_SUPPLIER', 'QUERY_RAISED_BY_SUPPLIER', 'APPROVED_FULL', 'APPROVED_PARTIAL', 'SETTLED_IN_AP_KHATA', 'DISALLOWED_WRITTEN_OFF');--> statement-breakpoint
CREATE TYPE "public"."supplier_claim_type" AS ENUM('INBOUND_GRN_SHORTAGE_DAMAGE', 'MARKET_RETURN_DAMAGE_EXPIRY', 'SCHEME_FREE_GOODS_REIMBURSEMENT', 'PRICE_DROP_STOCK_PROTECTION', 'TARGET_REBATE_AND_HANDLING', 'COMPANY_DEPOT_STOCK_EXPIRY_DAMAGE');--> statement-breakpoint
CREATE TYPE "public"."tenant_status" AS ENUM('ACTIVE', 'TRIAL', 'SUSPENDED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."uom_level" AS ENUM('PIECE', 'DOZEN', 'INNER_BOX', 'MASTER_CARTON', 'PALLET', 'KG', 'LITER', 'METER');--> statement-breakpoint
CREATE TYPE "public"."warehouse_type" AS ENUM('MAIN_GODOWN', 'RETAIL_POS_STORE', 'VAN_VEHICLE', 'COLD_STORAGE', 'QUARANTINE_ZONE');--> statement-breakpoint
CREATE TABLE "brand_divisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"division_code" varchar(50) NOT NULL,
	"division_name" varchar(255) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "global_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone" varchar(30) NOT NULL,
	"email" varchar(255),
	"password_hash" text NOT NULL,
	"full_name" varchar(255) NOT NULL,
	"preferred_locale" varchar(10) DEFAULT 'en' NOT NULL,
	"avatar_url" text,
	"is_platform_super_admin" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenant_branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"branch_code" varchar(50) NOT NULL,
	"branch_name" varchar(255) NOT NULL,
	"city" varchar(100) NOT NULL,
	"address" text,
	"phone" varchar(30),
	"is_head_office" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenant_brand_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"display_brand_name" varchar(255) NOT NULL,
	"primary_logo_url" text,
	"secondary_logo_url" text,
	"theme_primary_hex" varchar(20) DEFAULT '#0284c7' NOT NULL,
	"theme_secondary_hex" varchar(20) DEFAULT '#0f172a' NOT NULL,
	"custom_domain" varchar(255),
	"qr_store_invite_code" varchar(64) NOT NULL,
	"default_locale" varchar(10) DEFAULT 'en' NOT NULL,
	"enable_pos_counter" boolean DEFAULT true NOT NULL,
	"enable_order_taker_sfa" boolean DEFAULT true NOT NULL,
	"enable_b2b_retailer_portal" boolean DEFAULT true NOT NULL,
	"enable_b2c_end_user_portal" boolean DEFAULT true NOT NULL,
	"enable_company_depot_hub" boolean DEFAULT true NOT NULL,
	"receipt_header_text" text,
	"receipt_footer_text" text,
	"invoice_terms_text" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenant_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"global_user_id" uuid NOT NULL,
	"branch_id" uuid,
	"brand_division_id" uuid,
	"role_type" "persona_role_type" NOT NULL,
	"employee_code" varchar(50),
	"manager_override_pin_hash" text,
	"linked_customer_id" uuid,
	"linked_supplier_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenant_network_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"upstream_tenant_id" uuid NOT NULL,
	"downstream_tenant_id" uuid NOT NULL,
	"relationship_type" "network_relationship_type" DEFAULT 'SUPPLIER_TO_DISTRIBUTOR' NOT NULL,
	"auto_sync_po_to_sales_order" boolean DEFAULT true NOT NULL,
	"auto_sync_invoice_to_grn" boolean DEFAULT true NOT NULL,
	"live_depot_stock_visibility" boolean DEFAULT false NOT NULL,
	"status" "network_link_status" DEFAULT 'PENDING' NOT NULL,
	"connected_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(100) NOT NULL,
	"legal_name" varchar(255) NOT NULL,
	"trade_name" varchar(255) NOT NULL,
	"business_type" "business_type" DEFAULT 'HYBRID' NOT NULL,
	"industry_preset" "industry_preset" DEFAULT 'FMCG_PHARMA' NOT NULL,
	"subscription_plan" "subscription_plan" DEFAULT 'FREE_STARTER' NOT NULL,
	"tax_registration_number" varchar(100),
	"sales_tax_number" varchar(100),
	"partner_connection_invite_code" varchar(32) NOT NULL,
	"workflow_rules_config" jsonb DEFAULT '{"strictFefoEnabled":true,"allowNegativeStockBilling":false,"softLockExpiryMinutes":240,"instantSpotClaimThresholdRs":2000,"requireGeofenceForOrderTaker":false,"geofenceRadiusMeters":100,"creditLimitHardBlock":false,"countSelfServiceOrdersInSalesmanTarget":true,"schemeReturnPolicy":"PRO_RATA_NET_REFUND","defaultCurrencyCode":"PKR"}'::jsonb NOT NULL,
	"status" "tenant_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"global_user_id" uuid NOT NULL,
	"active_tenant_id" uuid,
	"token_hash" varchar(255) NOT NULL,
	"device_name" varchar(150),
	"ip_address" varchar(64),
	"is_revoked" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "immutable_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"module_name" varchar(80) NOT NULL,
	"action_type" varchar(80) NOT NULL,
	"entity_table" varchar(100) NOT NULL,
	"entity_id" uuid NOT NULL,
	"old_values" jsonb,
	"new_values" jsonb,
	"reason" text,
	"ip_address" varchar(64),
	"device_info" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "maker_checker_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"action_type" "maker_checker_action_type" NOT NULL,
	"reference_entity_table" varchar(100) NOT NULL,
	"reference_entity_id" uuid NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"approved_by_user_id" uuid,
	"requested_amount_or_rate" numeric(14, 2),
	"threshold_floor_or_limit" numeric(14, 2),
	"request_reason" text NOT NULL,
	"promise_to_pay_date" timestamp with time zone,
	"approval_method" varchar(50) DEFAULT 'MANAGER_PIN' NOT NULL,
	"status" "approval_status" DEFAULT 'PENDING' NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "permission_group_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "permission_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"group_name" varchar(100) NOT NULL,
	"description" text,
	"is_system_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(120) NOT NULL,
	"module_name" varchar(60) NOT NULL,
	"action_name" varchar(60) NOT NULL,
	"description" text NOT NULL,
	"is_sensitive_financial_or_cost" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_permission_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL,
	"is_granted" boolean NOT NULL,
	"reason" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_special_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"agreed_net_unit_price" numeric(14, 2) NOT NULL,
	"min_floor_price_override" numeric(14, 2),
	"fixed_trade_discount_pct" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "price_tier_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"buyer_tier" "buyer_tier" NOT NULL,
	"uom_name" "uom_level" DEFAULT 'PIECE' NOT NULL,
	"min_slab_base_qty" numeric(14, 4) DEFAULT '1.0000' NOT NULL,
	"standard_tier_unit_price" numeric(14, 2) NOT NULL,
	"min_selling_floor_price" numeric(14, 2) NOT NULL,
	"cash_payment_discount_pct" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_bundle_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"parent_bundle_product_id" uuid NOT NULL,
	"component_product_id" uuid NOT NULL,
	"component_base_qty" numeric(14, 4) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_uom_conversions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"uom_name" "uom_level" NOT NULL,
	"conversion_to_base_qty" numeric(14, 4) NOT NULL,
	"barcode_ean_upc" varchar(100),
	"is_default_purchase_uom" boolean DEFAULT false NOT NULL,
	"is_default_wholesale_uom" boolean DEFAULT false NOT NULL,
	"is_default_retail_pos_uom" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_sku_code" varchar(100) NOT NULL,
	"size_label" varchar(50),
	"color_label" varchar(50),
	"style_label" varchar(50),
	"barcode_ean_upc" varchar(100),
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"brand_division_id" uuid,
	"sku_code" varchar(80) NOT NULL,
	"product_name" varchar(255) NOT NULL,
	"product_name_urdu" varchar(255),
	"category_name" varchar(120),
	"base_uom" "uom_level" DEFAULT 'PIECE' NOT NULL,
	"track_batch_and_expiry" boolean DEFAULT true NOT NULL,
	"track_serial_imei" boolean DEFAULT false NOT NULL,
	"has_matrix_variants" boolean DEFAULT false NOT NULL,
	"is_combo_kit_bundle" boolean DEFAULT false NOT NULL,
	"is_returnable_empty_asset" boolean DEFAULT false NOT NULL,
	"linked_returnable_empty_product_id" uuid,
	"returnable_empty_ratio_per_base_unit" numeric(10, 4) DEFAULT '0.0000',
	"warranty_months" integer DEFAULT 0 NOT NULL,
	"min_remaining_shelf_life_days_at_grn" integer DEFAULT 90 NOT NULL,
	"abc_velocity_class" varchar(10) DEFAULT 'A' NOT NULL,
	"is_must_sell_focus_sku" boolean DEFAULT false NOT NULL,
	"default_tax_rate_pct" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"hsn_or_tax_code" varchar(50),
	"unit_weight_kg" numeric(10, 4) DEFAULT '0.0000',
	"image_url" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "company_depot_agreements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"company_supplier_id" uuid NOT NULL,
	"linked_principal_tenant_id" uuid,
	"operation_mode" "company_depot_mode" DEFAULT 'HYBRID_ALL' NOT NULL,
	"monthly_storage_fee_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"per_carton_handling_fee_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"cf_dispatch_commission_pct" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "company_depot_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"agreement_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"movement_type" "company_depot_movement_type" NOT NULL,
	"quantity_base_uom" numeric(14, 4) NOT NULL,
	"destination_buyer_name" varchar(255),
	"generated_purchase_order_id" uuid,
	"accrued_distributor_commission_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"epod_verified" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"supplier_id" uuid,
	"batch_lot_number" varchar(100) NOT NULL,
	"manufacturing_date" date,
	"expiry_date" date,
	"purchase_unit_cost" numeric(14, 4) NOT NULL,
	"landed_unit_cost" numeric(14, 4) NOT NULL,
	"printed_mrp_price" numeric(14, 2) NOT NULL,
	"batch_retailer_price_override" numeric(14, 2),
	"is_expired_blocked" boolean DEFAULT false NOT NULL,
	"is_recalled_by_principal" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "serial_numbers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"batch_id" uuid,
	"warehouse_id" uuid,
	"serial_or_imei_code" varchar(120) NOT NULL,
	"status" serial_status DEFAULT 'IN_WAREHOUSE' NOT NULL,
	"inbound_grn_id" uuid,
	"outbound_invoice_id" uuid,
	"warranty_expires_at" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_balances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"bin_id" uuid,
	"product_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"ownership_type" "stock_ownership_type" DEFAULT 'DISTRIBUTOR_OWN' NOT NULL,
	"owner_supplier_id" uuid,
	"stock_bucket" "stock_bucket" DEFAULT 'SALEABLE' NOT NULL,
	"quantity_in_base_uom" numeric(14, 4) DEFAULT '0.0000' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"stock_balance_id" uuid NOT NULL,
	"sales_order_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"channel_source" "order_channel" NOT NULL,
	"reserved_base_qty" numeric(14, 4) NOT NULL,
	"reserved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"soft_lock_expires_at" timestamp with time zone NOT NULL,
	"status" "soft_lock_status" DEFAULT 'ACTIVE_LOCK' NOT NULL,
	"overridden_by_user_id" uuid,
	"overridden_for_pos_invoice_id" uuid,
	"override_notes" text
);
--> statement-breakpoint
CREATE TABLE "warehouse_bins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"bin_code" varchar(80) NOT NULL,
	"zone_code" varchar(30) NOT NULL,
	"aisle_code" varchar(30),
	"rack_code" varchar(30),
	"shelf_level" varchar(30),
	"picking_sequence_order" numeric(10, 0) DEFAULT '1' NOT NULL,
	"is_quarantine_bin" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"warehouse_code" varchar(50) NOT NULL,
	"warehouse_name" varchar(255) NOT NULL,
	"warehouse_type" "warehouse_type" DEFAULT 'MAIN_GODOWN' NOT NULL,
	"assigned_vehicle_user_id" uuid,
	"vehicle_plate_number" varchar(50),
	"max_capacity_weight_kg" numeric(14, 2),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goods_receipt_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"supplier_id" uuid NOT NULL,
	"purchase_order_id" uuid,
	"warehouse_id" uuid NOT NULL,
	"grn_number" varchar(80) NOT NULL,
	"receipt_ownership_mode" "grn_ownership_mode" DEFAULT 'DIRECT_PURCHASE' NOT NULL,
	"supplier_invoice_number" varchar(100),
	"supplier_invoice_date" date,
	"vehicle_gate_pass_number" varchar(80),
	"is_pre_filled_from_network_asn" boolean DEFAULT false NOT NULL,
	"blind_count_verified" boolean DEFAULT false NOT NULL,
	"landed_cost_allocation_method" "landed_cost_method" DEFAULT 'BY_VALUE' NOT NULL,
	"freight_expense_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"unloading_labor_expense_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"other_inbound_expense_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"total_supplier_billed_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"total_good_accepted_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"auto_claimed_discrepancy_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"status" "grn_status" DEFAULT 'BLIND_COUNT_IN_PROGRESS' NOT NULL,
	"received_by_user_id" uuid,
	"approved_by_user_id" uuid,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grn_line_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"grn_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"uom_name" "uom_level" NOT NULL,
	"billed_qty_by_supplier" numeric(14, 4) NOT NULL,
	"free_scheme_qty_received" numeric(14, 4) DEFAULT '0.0000' NOT NULL,
	"physical_good_qty_received" numeric(14, 4) NOT NULL,
	"shortage_missing_qty" numeric(14, 4) DEFAULT '0.0000' NOT NULL,
	"transit_damaged_qty" numeric(14, 4) DEFAULT '0.0000' NOT NULL,
	"unit_billed_cost" numeric(14, 4) NOT NULL,
	"allocated_landed_cost_per_unit" numeric(14, 4) NOT NULL,
	"discrepancy_photo_urls" jsonb DEFAULT '[]'::jsonb
);
--> statement-breakpoint
CREATE TABLE "purchase_order_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"purchase_order_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"ordered_uom" "uom_level" NOT NULL,
	"ordered_qty" numeric(14, 4) NOT NULL,
	"free_scheme_qty" numeric(14, 4) DEFAULT '0.0000' NOT NULL,
	"received_base_qty_so_far" numeric(14, 4) DEFAULT '0.0000' NOT NULL,
	"unit_purchase_price" numeric(14, 4) NOT NULL,
	"discount_pct" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"tax_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"line_net_total" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"supplier_id" uuid NOT NULL,
	"target_warehouse_id" uuid NOT NULL,
	"po_number" varchar(80) NOT NULL,
	"synced_upstream_sales_order_id" uuid,
	"order_date" date NOT NULL,
	"expected_delivery_date" date,
	"gross_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"trade_discount_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"tax_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"net_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"status" "purchase_order_status" DEFAULT 'DRAFT' NOT NULL,
	"created_by_user_id" uuid,
	"approved_by_user_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"linked_network_tenant_id" uuid,
	"brand_division_id" uuid,
	"supplier_code" varchar(50) NOT NULL,
	"supplier_name" varchar(255) NOT NULL,
	"contact_person" varchar(150),
	"phone" varchar(30),
	"email" varchar(255),
	"tax_registration_no" varchar(100),
	"dispatch_address" text,
	"standard_lead_time_days" integer DEFAULT 3 NOT NULL,
	"credit_days_term" integer DEFAULT 15 NOT NULL,
	"credit_limit_granted_by_supplier" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"early_payment_discount_pct" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"min_shelf_life_acceptance_pct" numeric(6, 2) DEFAULT '75.00' NOT NULL,
	"current_payable_balance" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"parent_chain_customer_id" uuid,
	"linked_network_tenant_id" uuid,
	"assigned_route_beat_id" uuid,
	"visit_sequence_order" integer DEFAULT 1 NOT NULL,
	"customer_code" varchar(60) NOT NULL,
	"shop_or_buyer_name" varchar(255) NOT NULL,
	"owner_contact_name" varchar(150),
	"phone" varchar(30) NOT NULL,
	"whatsapp_phone" varchar(30),
	"buyer_tier" "buyer_tier" DEFAULT 'BUSINESS_RETAILER' NOT NULL,
	"channel_type" "customer_channel_type" DEFAULT 'GENERAL_TRADE_KIRANA' NOT NULL,
	"tax_registration_no" varchar(100),
	"is_tax_filer" boolean DEFAULT false NOT NULL,
	"address" text,
	"gps_latitude" numeric(10, 7),
	"gps_longitude" numeric(10, 7),
	"allow_credit_billing" boolean DEFAULT true NOT NULL,
	"allow_cheque_payment" boolean DEFAULT true NOT NULL,
	"credit_limit_amount" numeric(14, 2) DEFAULT '50000.00' NOT NULL,
	"credit_aging_limit_days" integer DEFAULT 15 NOT NULL,
	"max_open_unpaid_bills" integer DEFAULT 3 NOT NULL,
	"current_outstanding_balance" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"has_cheque_bounce_lock" boolean DEFAULT false NOT NULL,
	"max_annual_damage_return_pct" numeric(5, 2) DEFAULT '1.50' NOT NULL,
	"loyalty_points_balance" integer DEFAULT 0 NOT NULL,
	"last_order_date" date,
	"average_order_frequency_days" integer DEFAULT 7,
	"is_verified_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dispatch_load_sheets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"route_beat_id" uuid,
	"driver_user_id" uuid NOT NULL,
	"load_sheet_number" varchar(80) NOT NULL,
	"vehicle_plate_number" varchar(50),
	"dispatch_date" date NOT NULL,
	"total_invoices_count" integer DEFAULT 0 NOT NULL,
	"total_weight_kg" numeric(14, 2) DEFAULT '0.00',
	"empty_crates_to_collect_count" integer DEFAULT 0 NOT NULL,
	"is_dispatched_from_gate" boolean DEFAULT false NOT NULL,
	"is_eod_settled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "order_taker_beat_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"route_beat_id" uuid,
	"order_taker_user_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"visit_date" date NOT NULL,
	"gps_latitude" numeric(10, 7),
	"gps_longitude" numeric(10, 7),
	"distance_from_shop_meters" numeric(10, 2),
	"is_within_shop_geofence" boolean DEFAULT true NOT NULL,
	"outcome" "beat_visit_outcome" NOT NULL,
	"non_productive_reason" "non_productive_reason",
	"shop_front_photo_url" text,
	"notes" text,
	"visited_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pos_shift_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"warehouse_store_id" uuid NOT NULL,
	"cashier_user_id" uuid NOT NULL,
	"shift_number" varchar(50) NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"opening_float_cash" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"system_expected_cash" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"physical_counted_cash" numeric(14, 2),
	"cash_variance_short_or_excess" numeric(14, 2) DEFAULT '0.00',
	"is_closed" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "route_beats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"beat_code" varchar(50) NOT NULL,
	"beat_name" varchar(150) NOT NULL,
	"city_or_zone" varchar(100) NOT NULL,
	"territory_name" varchar(100),
	"scheduled_day_of_week" varchar(30),
	"assigned_order_taker_user_id" uuid,
	"assigned_driver_user_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sales_order_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"pos_shift_id" uuid,
	"dispatch_load_sheet_id" uuid,
	"invoice_number" varchar(80) NOT NULL,
	"invoice_date" date NOT NULL,
	"gross_amount" numeric(14, 2) NOT NULL,
	"total_discount_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"spot_claim_deducted_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"total_tax_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"net_payable_amount" numeric(14, 2) NOT NULL,
	"cash_paid_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"card_or_qr_paid_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"credit_note_adjusted_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"balance_due_on_khata" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"epod_status" "epod_status" DEFAULT 'COUNTER_HANDOVER' NOT NULL,
	"delivery_otp_code" varchar(10),
	"epod_signature_or_photo_url" text,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_order_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sales_order_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"allocated_batch_id" uuid,
	"ordered_uom" "uom_level" NOT NULL,
	"ordered_qty" numeric(14, 4) NOT NULL,
	"ordered_base_qty" numeric(14, 4) NOT NULL,
	"free_scheme_base_qty" numeric(14, 4) DEFAULT '0.0000' NOT NULL,
	"backordered_base_qty" numeric(14, 4) DEFAULT '0.0000' NOT NULL,
	"standard_tier_unit_price" numeric(14, 2) NOT NULL,
	"negotiated_unit_price" numeric(14, 2) NOT NULL,
	"min_floor_price_snapshot" numeric(14, 2) NOT NULL,
	"effective_net_unit_price_after_scheme" numeric(14, 4) NOT NULL,
	"applied_scheme_id" uuid,
	"supplier_funded_discount_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"distributor_funded_discount_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"tax_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"line_net_total" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"order_number" varchar(80) NOT NULL,
	"order_channel" "order_channel" NOT NULL,
	"applied_buyer_tier" "buyer_tier" NOT NULL,
	"booked_by_user_id" uuid,
	"credit_gate_status" "credit_gate_status" DEFAULT 'PASSED' NOT NULL,
	"credit_override_by_user_id" uuid,
	"fulfillment_status" "order_fulfillment_status" DEFAULT 'SOFT_LOCKED_PENDING' NOT NULL,
	"is_frozen_by_cheque_bounce" boolean DEFAULT false NOT NULL,
	"gross_total_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"scheme_discount_total" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"bargain_discount_total" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"tax_total_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"net_payable_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"offline_client_uuid" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trade_schemes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"brand_division_id" uuid,
	"scheme_code" varchar(60) NOT NULL,
	"scheme_name" varchar(255) NOT NULL,
	"scheme_type" "scheme_type" NOT NULL,
	"qualifying_product_id" uuid,
	"min_qualifying_base_qty" numeric(14, 4) DEFAULT '0.0000',
	"min_qualifying_invoice_value_rs" numeric(14, 2) DEFAULT '0.00',
	"free_issue_product_id" uuid,
	"free_issue_base_qty" numeric(14, 4) DEFAULT '0.0000',
	"is_pro_rata_repeatable" boolean DEFAULT true NOT NULL,
	"flat_discount_pct" numeric(6, 2) DEFAULT '0.00',
	"eligible_buyer_tier" "buyer_tier",
	"supplier_funded_ratio_pct" numeric(6, 2) DEFAULT '100.00' NOT NULL,
	"max_budget_cap_rs" numeric(14, 2),
	"consumed_budget_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_claim_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"customer_claim_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"batch_purchase_verified" boolean DEFAULT false NOT NULL,
	"claimed_base_qty" numeric(14, 4) NOT NULL,
	"approved_base_qty" numeric(14, 4) DEFAULT '0.0000' NOT NULL,
	"original_standard_unit_price" numeric(14, 2) NOT NULL,
	"original_net_billed_unit_price_after_scheme" numeric(14, 4) NOT NULL,
	"line_approved_refund_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"mandatory_evidence_photo_urls" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"inspection_disposition" "inspection_disposition" DEFAULT 'PENDING_INSPECTION' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_claims_rma" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"original_invoice_id" uuid,
	"rma_number" varchar(80) NOT NULL,
	"initiated_channel" "order_channel" NOT NULL,
	"settlement_speed_mode" "claim_settlement_speed_mode" DEFAULT 'WAREHOUSE_INSPECTION_REQUIRED' NOT NULL,
	"claim_category" "customer_claim_category" NOT NULL,
	"status" "customer_claim_status" DEFAULT 'INITIATED' NOT NULL,
	"settlement_method" "claim_settlement_method" DEFAULT 'CREDIT_NOTE_TO_KHATA' NOT NULL,
	"assigned_pickup_driver_user_id" uuid,
	"total_claimed_gross_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"scheme_clawback_deducted_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"approved_net_credit_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"generated_credit_note_number" varchar(80),
	"inspected_by_user_id" uuid,
	"approved_by_manager_user_id" uuid,
	"rejection_or_inspection_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "supplier_claim_dossiers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"supplier_id" uuid NOT NULL,
	"dossier_number" varchar(80) NOT NULL,
	"claim_type" "supplier_claim_type" NOT NULL,
	"claim_period_start" date NOT NULL,
	"claim_period_end" date NOT NULL,
	"total_claimed_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"supplier_approved_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"disallowed_variance_expense_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"disallowance_reason" text,
	"generated_debit_note_number" varchar(80),
	"on_site_destruction_cert_url" text,
	"supplier_rep_sign_off_name" varchar(150),
	"status" "supplier_claim_status" DEFAULT 'ACCUMULATING_DRAFT' NOT NULL,
	"submitted_at" timestamp with time zone,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "supplier_claim_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"supplier_claim_id" uuid NOT NULL,
	"source_customer_claim_line_id" uuid,
	"source_grn_line_id" uuid,
	"source_sales_order_line_id" uuid,
	"product_id" uuid NOT NULL,
	"batch_id" uuid,
	"claim_base_qty" numeric(14, 4) NOT NULL,
	"unit_claim_cost_or_rate" numeric(14, 4) NOT NULL,
	"line_claimed_amount" numeric(14, 2) NOT NULL,
	"line_supplier_approved_amount" numeric(14, 2) DEFAULT '0.00'
);
--> statement-breakpoint
CREATE TABLE "chart_of_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"account_code" varchar(40) NOT NULL,
	"account_name" varchar(200) NOT NULL,
	"account_category" "gl_account_category" NOT NULL,
	"parent_account_id" uuid,
	"is_system_control_account" boolean DEFAULT true NOT NULL,
	"current_balance" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collection_invoice_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"allocated_amount" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journal_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"voucher_number" varchar(80) NOT NULL,
	"entry_date" date NOT NULL,
	"source_type" "journal_source_type" NOT NULL,
	"source_document_id" uuid,
	"roznamcha_summary_narration" text NOT NULL,
	"roznamcha_cash_in_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"roznamcha_cash_out_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"is_auto_generated_by_engine" boolean DEFAULT true NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journal_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"journal_entry_id" uuid NOT NULL,
	"gl_account_id" uuid NOT NULL,
	"party_customer_id" uuid,
	"party_supplier_id" uuid,
	"party_staff_user_id" uuid,
	"debit_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"credit_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"line_narration" text
);
--> statement-breakpoint
CREATE TABLE "payment_collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"collected_by_user_id" uuid NOT NULL,
	"eod_handover_id" uuid,
	"provisional_receipt_number" varchar(80) NOT NULL,
	"payment_mode" "payment_mode" DEFAULT 'CASH' NOT NULL,
	"amount_collected" numeric(14, 2) NOT NULL,
	"bank_reference_or_txn_id" varchar(120),
	"verification_status" "collection_verification_status" DEFAULT 'PROVISIONAL_COLLECTED_IN_FIELD' NOT NULL,
	"collected_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "post_dated_cheque_vault" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"bank_name" varchar(150) NOT NULL,
	"branch_name" varchar(150),
	"cheque_number" varchar(80) NOT NULL,
	"cheque_amount" numeric(14, 2) NOT NULL,
	"cheque_maturity_date" date NOT NULL,
	"cheque_photo_url" text,
	"status" "pdc_cheque_status" DEFAULT 'COLLECTED_IN_FIELD' NOT NULL,
	"bounce_penalty_charged_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"bounce_reason" text,
	"bounced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "returnable_asset_ledgers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"returnable_product_id" uuid NOT NULL,
	"total_qty_issued" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"total_qty_returned" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"running_unreturned_balance" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"security_deposit_held_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_targets_and_commissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"salesman_user_id" uuid NOT NULL,
	"route_beat_id" uuid,
	"target_month" varchar(20) NOT NULL,
	"revenue_target_rs" numeric(14, 2) NOT NULL,
	"revenue_achieved_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"commission_rate_pct" numeric(6, 2) DEFAULT '1.50' NOT NULL,
	"accrued_commission_rs" numeric(14, 2) DEFAULT '0.00' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "salesman_eod_handovers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"field_staff_user_id" uuid NOT NULL,
	"verified_by_cashier_user_id" uuid NOT NULL,
	"handover_number" varchar(80) NOT NULL,
	"route_date" date NOT NULL,
	"system_expected_cash" numeric(14, 2) NOT NULL,
	"physical_cash_handed_over" numeric(14, 2) NOT NULL,
	"currency_denomination_breakdown" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"shortage_posted_to_staff_ledger" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_outbox_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"client_mutation_uuid" uuid NOT NULL,
	"device_user_id" uuid NOT NULL,
	"mutation_type" varchar(80) NOT NULL,
	"payload_json" jsonb NOT NULL,
	"conflict_resolution_note" text,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "brand_divisions" ADD CONSTRAINT "brand_divisions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_branches" ADD CONSTRAINT "tenant_branches_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_brand_configs" ADD CONSTRAINT "tenant_brand_configs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_global_user_id_global_users_id_fk" FOREIGN KEY ("global_user_id") REFERENCES "public"."global_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_branch_id_tenant_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."tenant_branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_brand_division_id_brand_divisions_id_fk" FOREIGN KEY ("brand_division_id") REFERENCES "public"."brand_divisions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_network_links" ADD CONSTRAINT "tenant_network_links_upstream_tenant_id_tenants_id_fk" FOREIGN KEY ("upstream_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_network_links" ADD CONSTRAINT "tenant_network_links_downstream_tenant_id_tenants_id_fk" FOREIGN KEY ("downstream_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_refresh_tokens" ADD CONSTRAINT "auth_refresh_tokens_global_user_id_global_users_id_fk" FOREIGN KEY ("global_user_id") REFERENCES "public"."global_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_refresh_tokens" ADD CONSTRAINT "auth_refresh_tokens_active_tenant_id_tenants_id_fk" FOREIGN KEY ("active_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "immutable_audit_logs" ADD CONSTRAINT "immutable_audit_logs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "immutable_audit_logs" ADD CONSTRAINT "immutable_audit_logs_actor_user_id_global_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maker_checker_approvals" ADD CONSTRAINT "maker_checker_approvals_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maker_checker_approvals" ADD CONSTRAINT "maker_checker_approvals_requested_by_user_id_global_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maker_checker_approvals" ADD CONSTRAINT "maker_checker_approvals_approved_by_user_id_global_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_items" ADD CONSTRAINT "permission_group_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_items" ADD CONSTRAINT "permission_group_items_group_id_permission_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."permission_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_items" ADD CONSTRAINT "permission_group_items_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_groups" ADD CONSTRAINT "permission_groups_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permission_overrides" ADD CONSTRAINT "user_permission_overrides_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permission_overrides" ADD CONSTRAINT "user_permission_overrides_membership_id_tenant_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."tenant_memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permission_overrides" ADD CONSTRAINT "user_permission_overrides_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_special_rates" ADD CONSTRAINT "customer_special_rates_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_special_rates" ADD CONSTRAINT "customer_special_rates_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_tier_rules" ADD CONSTRAINT "price_tier_rules_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_tier_rules" ADD CONSTRAINT "price_tier_rules_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_bundle_items" ADD CONSTRAINT "product_bundle_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_bundle_items" ADD CONSTRAINT "product_bundle_items_parent_bundle_product_id_products_id_fk" FOREIGN KEY ("parent_bundle_product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_bundle_items" ADD CONSTRAINT "product_bundle_items_component_product_id_products_id_fk" FOREIGN KEY ("component_product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_uom_conversions" ADD CONSTRAINT "product_uom_conversions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_uom_conversions" ADD CONSTRAINT "product_uom_conversions_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_brand_division_id_brand_divisions_id_fk" FOREIGN KEY ("brand_division_id") REFERENCES "public"."brand_divisions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_depot_agreements" ADD CONSTRAINT "company_depot_agreements_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_depot_agreements" ADD CONSTRAINT "company_depot_agreements_linked_principal_tenant_id_tenants_id_fk" FOREIGN KEY ("linked_principal_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_depot_movements" ADD CONSTRAINT "company_depot_movements_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_depot_movements" ADD CONSTRAINT "company_depot_movements_agreement_id_company_depot_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."company_depot_agreements"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_depot_movements" ADD CONSTRAINT "company_depot_movements_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_depot_movements" ADD CONSTRAINT "company_depot_movements_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_depot_movements" ADD CONSTRAINT "company_depot_movements_batch_id_inventory_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."inventory_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "serial_numbers" ADD CONSTRAINT "serial_numbers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "serial_numbers" ADD CONSTRAINT "serial_numbers_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "serial_numbers" ADD CONSTRAINT "serial_numbers_batch_id_inventory_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."inventory_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "serial_numbers" ADD CONSTRAINT "serial_numbers_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_bin_id_warehouse_bins_id_fk" FOREIGN KEY ("bin_id") REFERENCES "public"."warehouse_bins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_batch_id_inventory_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."inventory_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_stock_balance_id_stock_balances_id_fk" FOREIGN KEY ("stock_balance_id") REFERENCES "public"."stock_balances"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_batch_id_inventory_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."inventory_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_overridden_by_user_id_global_users_id_fk" FOREIGN KEY ("overridden_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_bins" ADD CONSTRAINT "warehouse_bins_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_bins" ADD CONSTRAINT "warehouse_bins_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_branch_id_tenant_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."tenant_branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_assigned_vehicle_user_id_global_users_id_fk" FOREIGN KEY ("assigned_vehicle_user_id") REFERENCES "public"."global_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_purchase_order_id_purchase_orders_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_received_by_user_id_global_users_id_fk" FOREIGN KEY ("received_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_approved_by_user_id_global_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grn_line_items" ADD CONSTRAINT "grn_line_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grn_line_items" ADD CONSTRAINT "grn_line_items_grn_id_goods_receipt_notes_id_fk" FOREIGN KEY ("grn_id") REFERENCES "public"."goods_receipt_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grn_line_items" ADD CONSTRAINT "grn_line_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grn_line_items" ADD CONSTRAINT "grn_line_items_batch_id_inventory_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."inventory_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "purchase_order_lines_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "purchase_order_lines_purchase_order_id_purchase_orders_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "purchase_order_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_target_warehouse_id_warehouses_id_fk" FOREIGN KEY ("target_warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_created_by_user_id_global_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_approved_by_user_id_global_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_linked_network_tenant_id_tenants_id_fk" FOREIGN KEY ("linked_network_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_brand_division_id_brand_divisions_id_fk" FOREIGN KEY ("brand_division_id") REFERENCES "public"."brand_divisions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_linked_network_tenant_id_tenants_id_fk" FOREIGN KEY ("linked_network_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_assigned_route_beat_id_route_beats_id_fk" FOREIGN KEY ("assigned_route_beat_id") REFERENCES "public"."route_beats"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispatch_load_sheets" ADD CONSTRAINT "dispatch_load_sheets_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispatch_load_sheets" ADD CONSTRAINT "dispatch_load_sheets_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispatch_load_sheets" ADD CONSTRAINT "dispatch_load_sheets_route_beat_id_route_beats_id_fk" FOREIGN KEY ("route_beat_id") REFERENCES "public"."route_beats"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispatch_load_sheets" ADD CONSTRAINT "dispatch_load_sheets_driver_user_id_global_users_id_fk" FOREIGN KEY ("driver_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_taker_beat_visits" ADD CONSTRAINT "order_taker_beat_visits_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_taker_beat_visits" ADD CONSTRAINT "order_taker_beat_visits_route_beat_id_route_beats_id_fk" FOREIGN KEY ("route_beat_id") REFERENCES "public"."route_beats"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_taker_beat_visits" ADD CONSTRAINT "order_taker_beat_visits_order_taker_user_id_global_users_id_fk" FOREIGN KEY ("order_taker_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_taker_beat_visits" ADD CONSTRAINT "order_taker_beat_visits_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_shift_sessions" ADD CONSTRAINT "pos_shift_sessions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_shift_sessions" ADD CONSTRAINT "pos_shift_sessions_warehouse_store_id_warehouses_id_fk" FOREIGN KEY ("warehouse_store_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_shift_sessions" ADD CONSTRAINT "pos_shift_sessions_cashier_user_id_global_users_id_fk" FOREIGN KEY ("cashier_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "route_beats" ADD CONSTRAINT "route_beats_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "route_beats" ADD CONSTRAINT "route_beats_branch_id_tenant_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."tenant_branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "route_beats" ADD CONSTRAINT "route_beats_assigned_order_taker_user_id_global_users_id_fk" FOREIGN KEY ("assigned_order_taker_user_id") REFERENCES "public"."global_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "route_beats" ADD CONSTRAINT "route_beats_assigned_driver_user_id_global_users_id_fk" FOREIGN KEY ("assigned_driver_user_id") REFERENCES "public"."global_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_invoices" ADD CONSTRAINT "sales_invoices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_invoices" ADD CONSTRAINT "sales_invoices_sales_order_id_sales_orders_id_fk" FOREIGN KEY ("sales_order_id") REFERENCES "public"."sales_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_invoices" ADD CONSTRAINT "sales_invoices_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_invoices" ADD CONSTRAINT "sales_invoices_pos_shift_id_pos_shift_sessions_id_fk" FOREIGN KEY ("pos_shift_id") REFERENCES "public"."pos_shift_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_invoices" ADD CONSTRAINT "sales_invoices_dispatch_load_sheet_id_dispatch_load_sheets_id_fk" FOREIGN KEY ("dispatch_load_sheet_id") REFERENCES "public"."dispatch_load_sheets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "sales_order_lines_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "sales_order_lines_sales_order_id_sales_orders_id_fk" FOREIGN KEY ("sales_order_id") REFERENCES "public"."sales_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "sales_order_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "sales_order_lines_allocated_batch_id_inventory_batches_id_fk" FOREIGN KEY ("allocated_batch_id") REFERENCES "public"."inventory_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "sales_order_lines_applied_scheme_id_trade_schemes_id_fk" FOREIGN KEY ("applied_scheme_id") REFERENCES "public"."trade_schemes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_booked_by_user_id_global_users_id_fk" FOREIGN KEY ("booked_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_credit_override_by_user_id_global_users_id_fk" FOREIGN KEY ("credit_override_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trade_schemes" ADD CONSTRAINT "trade_schemes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trade_schemes" ADD CONSTRAINT "trade_schemes_brand_division_id_brand_divisions_id_fk" FOREIGN KEY ("brand_division_id") REFERENCES "public"."brand_divisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trade_schemes" ADD CONSTRAINT "trade_schemes_qualifying_product_id_products_id_fk" FOREIGN KEY ("qualifying_product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trade_schemes" ADD CONSTRAINT "trade_schemes_free_issue_product_id_products_id_fk" FOREIGN KEY ("free_issue_product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_claim_lines" ADD CONSTRAINT "customer_claim_lines_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_claim_lines" ADD CONSTRAINT "customer_claim_lines_customer_claim_id_customer_claims_rma_id_fk" FOREIGN KEY ("customer_claim_id") REFERENCES "public"."customer_claims_rma"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_claim_lines" ADD CONSTRAINT "customer_claim_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_claim_lines" ADD CONSTRAINT "customer_claim_lines_batch_id_inventory_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."inventory_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_claims_rma" ADD CONSTRAINT "customer_claims_rma_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_claims_rma" ADD CONSTRAINT "customer_claims_rma_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_claims_rma" ADD CONSTRAINT "customer_claims_rma_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_claims_rma" ADD CONSTRAINT "customer_claims_rma_original_invoice_id_sales_invoices_id_fk" FOREIGN KEY ("original_invoice_id") REFERENCES "public"."sales_invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_claims_rma" ADD CONSTRAINT "customer_claims_rma_assigned_pickup_driver_user_id_global_users_id_fk" FOREIGN KEY ("assigned_pickup_driver_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_claims_rma" ADD CONSTRAINT "customer_claims_rma_inspected_by_user_id_global_users_id_fk" FOREIGN KEY ("inspected_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_claims_rma" ADD CONSTRAINT "customer_claims_rma_approved_by_manager_user_id_global_users_id_fk" FOREIGN KEY ("approved_by_manager_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_claim_dossiers" ADD CONSTRAINT "supplier_claim_dossiers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_claim_dossiers" ADD CONSTRAINT "supplier_claim_dossiers_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_claim_lines" ADD CONSTRAINT "supplier_claim_lines_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_claim_lines" ADD CONSTRAINT "supplier_claim_lines_supplier_claim_id_supplier_claim_dossiers_id_fk" FOREIGN KEY ("supplier_claim_id") REFERENCES "public"."supplier_claim_dossiers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_claim_lines" ADD CONSTRAINT "supplier_claim_lines_source_customer_claim_line_id_customer_claim_lines_id_fk" FOREIGN KEY ("source_customer_claim_line_id") REFERENCES "public"."customer_claim_lines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_claim_lines" ADD CONSTRAINT "supplier_claim_lines_source_grn_line_id_grn_line_items_id_fk" FOREIGN KEY ("source_grn_line_id") REFERENCES "public"."grn_line_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_claim_lines" ADD CONSTRAINT "supplier_claim_lines_source_sales_order_line_id_sales_order_lines_id_fk" FOREIGN KEY ("source_sales_order_line_id") REFERENCES "public"."sales_order_lines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_claim_lines" ADD CONSTRAINT "supplier_claim_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_claim_lines" ADD CONSTRAINT "supplier_claim_lines_batch_id_inventory_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."inventory_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chart_of_accounts" ADD CONSTRAINT "chart_of_accounts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_invoice_allocations" ADD CONSTRAINT "collection_invoice_allocations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_invoice_allocations" ADD CONSTRAINT "collection_invoice_allocations_collection_id_payment_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."payment_collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_invoice_allocations" ADD CONSTRAINT "collection_invoice_allocations_invoice_id_sales_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."sales_invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_created_by_user_id_global_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_gl_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("gl_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_party_customer_id_customers_id_fk" FOREIGN KEY ("party_customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_party_staff_user_id_global_users_id_fk" FOREIGN KEY ("party_staff_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_collections" ADD CONSTRAINT "payment_collections_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_collections" ADD CONSTRAINT "payment_collections_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_collections" ADD CONSTRAINT "payment_collections_collected_by_user_id_global_users_id_fk" FOREIGN KEY ("collected_by_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_dated_cheque_vault" ADD CONSTRAINT "post_dated_cheque_vault_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_dated_cheque_vault" ADD CONSTRAINT "post_dated_cheque_vault_collection_id_payment_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."payment_collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_dated_cheque_vault" ADD CONSTRAINT "post_dated_cheque_vault_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "returnable_asset_ledgers" ADD CONSTRAINT "returnable_asset_ledgers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "returnable_asset_ledgers" ADD CONSTRAINT "returnable_asset_ledgers_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "returnable_asset_ledgers" ADD CONSTRAINT "returnable_asset_ledgers_returnable_product_id_products_id_fk" FOREIGN KEY ("returnable_product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_targets_and_commissions" ADD CONSTRAINT "sales_targets_and_commissions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_targets_and_commissions" ADD CONSTRAINT "sales_targets_and_commissions_salesman_user_id_global_users_id_fk" FOREIGN KEY ("salesman_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_targets_and_commissions" ADD CONSTRAINT "sales_targets_and_commissions_route_beat_id_route_beats_id_fk" FOREIGN KEY ("route_beat_id") REFERENCES "public"."route_beats"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salesman_eod_handovers" ADD CONSTRAINT "salesman_eod_handovers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salesman_eod_handovers" ADD CONSTRAINT "salesman_eod_handovers_field_staff_user_id_global_users_id_fk" FOREIGN KEY ("field_staff_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salesman_eod_handovers" ADD CONSTRAINT "salesman_eod_handovers_verified_by_cashier_user_id_global_users_id_fk" FOREIGN KEY ("verified_by_cashier_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_outbox_logs" ADD CONSTRAINT "sync_outbox_logs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_outbox_logs" ADD CONSTRAINT "sync_outbox_logs_device_user_id_global_users_id_fk" FOREIGN KEY ("device_user_id") REFERENCES "public"."global_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_brand_divisions_tenant" ON "brand_divisions" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_brand_division_code" ON "brand_divisions" USING btree ("tenant_id","division_code");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_global_users_phone" ON "global_users" USING btree ("phone");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_global_users_email" ON "global_users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_tenant_branches_tenant" ON "tenant_branches" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_tenant_branch_code" ON "tenant_branches" USING btree ("tenant_id","branch_code");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_tenant_brand_tenant" ON "tenant_brand_configs" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_tenant_brand_qr_code" ON "tenant_brand_configs" USING btree ("qr_store_invite_code");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_tenant_brand_domain" ON "tenant_brand_configs" USING btree ("custom_domain");--> statement-breakpoint
CREATE INDEX "idx_memberships_tenant" ON "tenant_memberships" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_memberships_user" ON "tenant_memberships" USING btree ("global_user_id");--> statement-breakpoint
CREATE INDEX "idx_memberships_tenant_role" ON "tenant_memberships" USING btree ("tenant_id","role_type");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_membership_tenant_user_role" ON "tenant_memberships" USING btree ("tenant_id","global_user_id","role_type");--> statement-breakpoint
CREATE INDEX "idx_network_links_upstream" ON "tenant_network_links" USING btree ("upstream_tenant_id");--> statement-breakpoint
CREATE INDEX "idx_network_links_downstream" ON "tenant_network_links" USING btree ("downstream_tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_network_link_pair" ON "tenant_network_links" USING btree ("upstream_tenant_id","downstream_tenant_id","relationship_type");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_tenants_slug" ON "tenants" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_tenants_invite_code" ON "tenants" USING btree ("partner_connection_invite_code");--> statement-breakpoint
CREATE INDEX "idx_tenants_status" ON "tenants" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_refresh_tokens_hash" ON "auth_refresh_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "idx_refresh_tokens_user" ON "auth_refresh_tokens" USING btree ("global_user_id");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_tenant_created" ON "immutable_audit_logs" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_entity" ON "immutable_audit_logs" USING btree ("tenant_id","entity_table","entity_id");--> statement-breakpoint
CREATE INDEX "idx_maker_checker_tenant_status" ON "maker_checker_approvals" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "idx_maker_checker_ref" ON "maker_checker_approvals" USING btree ("tenant_id","reference_entity_table","reference_entity_id");--> statement-breakpoint
CREATE INDEX "idx_perm_group_items_tenant" ON "permission_group_items" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_perm_group_item" ON "permission_group_items" USING btree ("group_id","permission_id");--> statement-breakpoint
CREATE INDEX "idx_perm_groups_tenant" ON "permission_groups" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_perm_group_name" ON "permission_groups" USING btree ("tenant_id","group_name");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_permissions_slug" ON "permissions" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_permissions_module" ON "permissions" USING btree ("module_name");--> statement-breakpoint
CREATE INDEX "idx_user_perm_overrides_tenant" ON "user_permission_overrides" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_perm_override" ON "user_permission_overrides" USING btree ("membership_id","permission_id");--> statement-breakpoint
CREATE INDEX "idx_cust_special_rates_tenant" ON "customer_special_rates" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_cust_special_rate" ON "customer_special_rates" USING btree ("tenant_id","customer_id","product_id");--> statement-breakpoint
CREATE INDEX "idx_price_tiers_tenant_product" ON "price_tier_rules" USING btree ("tenant_id","product_id","buyer_tier");--> statement-breakpoint
CREATE INDEX "idx_price_tiers_slab_lookup" ON "price_tier_rules" USING btree ("tenant_id","product_id","buyer_tier","min_slab_base_qty");--> statement-breakpoint
CREATE INDEX "idx_bundle_items_tenant" ON "product_bundle_items" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_bundle_items_parent" ON "product_bundle_items" USING btree ("parent_bundle_product_id");--> statement-breakpoint
CREATE INDEX "idx_uom_conv_tenant" ON "product_uom_conversions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_uom_conv_barcode" ON "product_uom_conversions" USING btree ("tenant_id","barcode_ean_upc");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_product_uom_level" ON "product_uom_conversions" USING btree ("tenant_id","product_id","uom_name");--> statement-breakpoint
CREATE INDEX "idx_product_variants_tenant" ON "product_variants" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_product_variants_product" ON "product_variants" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_product_variant_sku" ON "product_variants" USING btree ("tenant_id","variant_sku_code");--> statement-breakpoint
CREATE INDEX "idx_products_tenant" ON "products" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_products_tenant_division" ON "products" USING btree ("tenant_id","brand_division_id");--> statement-breakpoint
CREATE INDEX "idx_products_tenant_category" ON "products" USING btree ("tenant_id","category_name");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_products_tenant_sku" ON "products" USING btree ("tenant_id","sku_code");--> statement-breakpoint
CREATE INDEX "idx_depot_agreements_tenant" ON "company_depot_agreements" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_depot_agreement_supplier" ON "company_depot_agreements" USING btree ("tenant_id","company_supplier_id");--> statement-breakpoint
CREATE INDEX "idx_depot_movements_tenant_agreement" ON "company_depot_movements" USING btree ("tenant_id","agreement_id","movement_type");--> statement-breakpoint
CREATE INDEX "idx_batches_tenant_product_fefo" ON "inventory_batches" USING btree ("tenant_id","product_id","expiry_date");--> statement-breakpoint
CREATE INDEX "idx_batches_tenant_expiry_radar" ON "inventory_batches" USING btree ("tenant_id","expiry_date");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_batch_product_lot" ON "inventory_batches" USING btree ("tenant_id","product_id","batch_lot_number");--> statement-breakpoint
CREATE INDEX "idx_serials_tenant_product" ON "serial_numbers" USING btree ("tenant_id","product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_serial_imei_tenant" ON "serial_numbers" USING btree ("tenant_id","serial_or_imei_code");--> statement-breakpoint
CREATE INDEX "idx_stock_balances_lookup" ON "stock_balances" USING btree ("tenant_id","warehouse_id","product_id","ownership_type","stock_bucket");--> statement-breakpoint
CREATE INDEX "idx_stock_balances_depot_owner" ON "stock_balances" USING btree ("tenant_id","ownership_type","owner_supplier_id");--> statement-breakpoint
CREATE INDEX "idx_stock_res_active_sql_timer" ON "stock_reservations" USING btree ("tenant_id","product_id","status","soft_lock_expires_at");--> statement-breakpoint
CREATE INDEX "idx_stock_res_order" ON "stock_reservations" USING btree ("tenant_id","sales_order_id");--> statement-breakpoint
CREATE INDEX "idx_warehouse_bins_tenant" ON "warehouse_bins" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_warehouse_bin_code" ON "warehouse_bins" USING btree ("tenant_id","warehouse_id","bin_code");--> statement-breakpoint
CREATE INDEX "idx_warehouses_tenant" ON "warehouses" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_warehouses_tenant_type" ON "warehouses" USING btree ("tenant_id","warehouse_type");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_warehouse_code" ON "warehouses" USING btree ("tenant_id","warehouse_code");--> statement-breakpoint
CREATE INDEX "idx_grn_tenant_status" ON "goods_receipt_notes" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "idx_grn_tenant_supplier" ON "goods_receipt_notes" USING btree ("tenant_id","supplier_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_grn_number" ON "goods_receipt_notes" USING btree ("tenant_id","grn_number");--> statement-breakpoint
CREATE INDEX "idx_grn_lines_tenant" ON "grn_line_items" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_grn_lines_grn" ON "grn_line_items" USING btree ("grn_id");--> statement-breakpoint
CREATE INDEX "idx_po_lines_tenant" ON "purchase_order_lines" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_po_lines_po" ON "purchase_order_lines" USING btree ("purchase_order_id");--> statement-breakpoint
CREATE INDEX "idx_po_tenant_status" ON "purchase_orders" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "idx_po_tenant_supplier" ON "purchase_orders" USING btree ("tenant_id","supplier_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_po_number" ON "purchase_orders" USING btree ("tenant_id","po_number");--> statement-breakpoint
CREATE INDEX "idx_suppliers_tenant" ON "suppliers" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_supplier_code" ON "suppliers" USING btree ("tenant_id","supplier_code");--> statement-breakpoint
CREATE INDEX "idx_customers_tenant_tier" ON "customers" USING btree ("tenant_id","buyer_tier");--> statement-breakpoint
CREATE INDEX "idx_customers_tenant_beat" ON "customers" USING btree ("tenant_id","assigned_route_beat_id");--> statement-breakpoint
CREATE INDEX "idx_customers_tenant_phone" ON "customers" USING btree ("tenant_id","phone");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_customer_code" ON "customers" USING btree ("tenant_id","customer_code");--> statement-breakpoint
CREATE INDEX "idx_load_sheets_tenant_date" ON "dispatch_load_sheets" USING btree ("tenant_id","dispatch_date");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_load_sheet_number" ON "dispatch_load_sheets" USING btree ("tenant_id","load_sheet_number");--> statement-breakpoint
CREATE INDEX "idx_beat_visits_tenant_date" ON "order_taker_beat_visits" USING btree ("tenant_id","visit_date");--> statement-breakpoint
CREATE INDEX "idx_beat_visits_salesman" ON "order_taker_beat_visits" USING btree ("tenant_id","order_taker_user_id","visit_date");--> statement-breakpoint
CREATE INDEX "idx_pos_shifts_tenant_store" ON "pos_shift_sessions" USING btree ("tenant_id","warehouse_store_id","is_closed");--> statement-breakpoint
CREATE INDEX "idx_route_beats_tenant" ON "route_beats" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_route_beat_code" ON "route_beats" USING btree ("tenant_id","beat_code");--> statement-breakpoint
CREATE INDEX "idx_invoices_tenant_customer_aging" ON "sales_invoices" USING btree ("tenant_id","customer_id","invoice_date");--> statement-breakpoint
CREATE INDEX "idx_invoices_tenant_load_sheet" ON "sales_invoices" USING btree ("tenant_id","dispatch_load_sheet_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_sales_invoice_number" ON "sales_invoices" USING btree ("tenant_id","invoice_number");--> statement-breakpoint
CREATE INDEX "idx_order_lines_tenant_order" ON "sales_order_lines" USING btree ("tenant_id","sales_order_id");--> statement-breakpoint
CREATE INDEX "idx_order_lines_batch" ON "sales_order_lines" USING btree ("tenant_id","allocated_batch_id");--> statement-breakpoint
CREATE INDEX "idx_sales_orders_tenant_status" ON "sales_orders" USING btree ("tenant_id","fulfillment_status");--> statement-breakpoint
CREATE INDEX "idx_sales_orders_tenant_customer" ON "sales_orders" USING btree ("tenant_id","customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_sales_order_number" ON "sales_orders" USING btree ("tenant_id","order_number");--> statement-breakpoint
CREATE INDEX "idx_schemes_tenant_active" ON "trade_schemes" USING btree ("tenant_id","is_active","valid_to");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_scheme_code" ON "trade_schemes" USING btree ("tenant_id","scheme_code");--> statement-breakpoint
CREATE INDEX "idx_cust_claim_lines_tenant" ON "customer_claim_lines" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_cust_claim_lines_claim" ON "customer_claim_lines" USING btree ("customer_claim_id");--> statement-breakpoint
CREATE INDEX "idx_cust_claims_tenant_status" ON "customer_claims_rma" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "idx_cust_claims_tenant_customer" ON "customer_claims_rma" USING btree ("tenant_id","customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_cust_claim_rma_number" ON "customer_claims_rma" USING btree ("tenant_id","rma_number");--> statement-breakpoint
CREATE INDEX "idx_sup_claims_tenant_status" ON "supplier_claim_dossiers" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "idx_sup_claims_tenant_supplier" ON "supplier_claim_dossiers" USING btree ("tenant_id","supplier_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_sup_claim_dossier_number" ON "supplier_claim_dossiers" USING btree ("tenant_id","dossier_number");--> statement-breakpoint
CREATE INDEX "idx_sup_claim_lines_tenant" ON "supplier_claim_lines" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_sup_claim_lines_dossier" ON "supplier_claim_lines" USING btree ("supplier_claim_id");--> statement-breakpoint
CREATE INDEX "idx_coa_tenant_category" ON "chart_of_accounts" USING btree ("tenant_id","account_category");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_coa_account_code" ON "chart_of_accounts" USING btree ("tenant_id","account_code");--> statement-breakpoint
CREATE INDEX "idx_coll_alloc_tenant" ON "collection_invoice_allocations" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_coll_alloc_invoice" ON "collection_invoice_allocations" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_journals_tenant_roznamcha_date" ON "journal_entries" USING btree ("tenant_id","entry_date");--> statement-breakpoint
CREATE INDEX "idx_journals_tenant_source" ON "journal_entries" USING btree ("tenant_id","source_type","source_document_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_journal_voucher_no" ON "journal_entries" USING btree ("tenant_id","voucher_number");--> statement-breakpoint
CREATE INDEX "idx_journal_lines_tenant_entry" ON "journal_lines" USING btree ("tenant_id","journal_entry_id");--> statement-breakpoint
CREATE INDEX "idx_journal_lines_customer_khata" ON "journal_lines" USING btree ("tenant_id","party_customer_id");--> statement-breakpoint
CREATE INDEX "idx_journal_lines_supplier_khata" ON "journal_lines" USING btree ("tenant_id","party_supplier_id");--> statement-breakpoint
CREATE INDEX "idx_collections_tenant_customer" ON "payment_collections" USING btree ("tenant_id","customer_id");--> statement-breakpoint
CREATE INDEX "idx_collections_tenant_status" ON "payment_collections" USING btree ("tenant_id","verification_status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_provisional_receipt_no" ON "payment_collections" USING btree ("tenant_id","provisional_receipt_number");--> statement-breakpoint
CREATE INDEX "idx_pdc_vault_tenant_maturity" ON "post_dated_cheque_vault" USING btree ("tenant_id","status","cheque_maturity_date");--> statement-breakpoint
CREATE INDEX "idx_pdc_vault_customer" ON "post_dated_cheque_vault" USING btree ("tenant_id","customer_id");--> statement-breakpoint
CREATE INDEX "idx_returnable_assets_tenant" ON "returnable_asset_ledgers" USING btree ("tenant_id","customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_returnable_customer_asset" ON "returnable_asset_ledgers" USING btree ("tenant_id","customer_id","returnable_product_id");--> statement-breakpoint
CREATE INDEX "idx_sales_targets_tenant_month" ON "sales_targets_and_commissions" USING btree ("tenant_id","target_month");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_salesman_month_target" ON "sales_targets_and_commissions" USING btree ("tenant_id","salesman_user_id","target_month");--> statement-breakpoint
CREATE INDEX "idx_eod_handover_tenant_date" ON "salesman_eod_handovers" USING btree ("tenant_id","route_date");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_eod_handover_number" ON "salesman_eod_handovers" USING btree ("tenant_id","handover_number");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_sync_client_mutation_uuid" ON "sync_outbox_logs" USING btree ("tenant_id","client_mutation_uuid");--> statement-breakpoint
CREATE INDEX "idx_sync_outbox_tenant_processed" ON "sync_outbox_logs" USING btree ("tenant_id","processed_at");