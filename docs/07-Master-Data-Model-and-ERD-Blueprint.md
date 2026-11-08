# 07 — Master Data Model & Entity-Relationship (ERD) Blueprint

> **Document Status:** Initial Research & Requirements Specification (Data Architecture Blueprint)  
> **Scope:** Complete Logical Data Model & Entity-Relationship Diagrams across all 7 Core Domains of the Enterprise Distribution & Hybrid POS (B2B + B2C) SaaS  
> **Design Principle:** Technology-agnostic relational & domain model incorporating all locked-in business decisions from our requirements research.

---

## 1. High-Level Domain Map

The data architecture is organized into **7 interconnected domains** so that every transaction—whether a walk-in End User buying 1 item at Rs. 100 on the POS Counter, an Order Taker booking 50 cartons at Rs. 85 on a field beat, a Company storing consignment stock in a Distributor's warehouse, or a Damaged Stock Claim—flows through a single source of truth.

```mermaid
flowchart TB
    D1["Domain 1: Multi-Tenant SaaS,\nWhite-Label & Connected Network"]
    D2["Domain 2: Product Catalog,\nMulti-UOM & Multi-Tier Pricing\n(Rs. 100 / Rs. 85 / Rs. 78 + Floor)"]
    D3["Domain 3: Multi-Warehouse Inventory,\nBatch/FEFO, Soft-Locks & Company Depot"]
    D4["Domain 4: Suppliers, Procurement,\nASN & Blind GRN"]
    D5["Domain 5: Omnichannel Sales\n(Counter POS, Order Taker, B2B/B2C App,\nVan Sales, Schemes & e-POD)"]
    D6["Domain 6: Bidirectional Stock Claims\n(Spot POS/Van Returns, Quarantine Inspection\n& Upstream Supplier Claims)"]
    D7["Domain 7: Simple Roznamcha/Khata +\nAutomated Double-Entry Accounting Engine"]

    D1 --> D2 & D3 & D4 & D5
    D2 --> D3 & D4 & D5
    D4 -->|"Inbound Stock & Depot Receipts"| D3
    D3 <-->|"Stock Soft-Lock, Priority Override & FEFO"| D5
    D5 -->|"Returns & Discrepancies"| D6
    D6 -->|"Quarantine / Restock / Supplier Claim Pool"| D3
    D4 & D5 & D6 -->|"Auto-Post Ledgers & Journals"| D7
```

---

## 2. Domain 1: Multi-Tenant SaaS, White-Label Branding & Connected Partner Network

Supports **Standalone Tenants**, **Connected B2B Tenant Networks** (`Company <-> Distributor <-> Retailer POS`), and the **Multi-Store Customer Switcher** (allowing one Retailer or End User to switch between multiple connected Distributors/Stores in one app).

### 2.1 ERD — Tenant, Branding & Network Connectivity

```mermaid
erDiagram
    TENANT ||--|| TENANT_BRAND_CONFIG : "white-labels"
    TENANT ||--o{ TENANT_BRANCH : "operates"
    TENANT ||--o{ BRAND_DIVISION : "segregates"
    TENANT ||--o{ TENANT_NETWORK_LINK : "connects upstream/downstream"
    GLOBAL_USER_IDENTITY ||--o{ TENANT_USER_MEMBERSHIP : "switches stores/tenants"
    TENANT ||--o{ TENANT_USER_MEMBERSHIP : "grants access"

    TENANT {
        uuid tenant_id PK
        string legal_name
        string business_type "COMPANY_PRINCIPAL | DISTRIBUTOR | WHOLESALER | RETAIL_MART | HYBRID"
        string industry_preset "FMCG_PHARMA | ELECTRONICS_IMEI | APPAREL_MATRIX | GENERAL_WHOLESALE"
        string subscription_plan
        jsonb workflow_rules_config "FEFO, Negative Stock, Soft-Lock Timer, Spot Claim Limit"
        string status "ACTIVE | SUSPENDED | TRIAL"
    }

    TENANT_BRAND_CONFIG {
        uuid config_id PK
        uuid tenant_id FK
        string display_brand_name
        string primary_logo_url
        string theme_primary_color
        string custom_domain
        string qr_store_invite_code UK "Scanned by Retailers/End-Users to load store"
        jsonb invoice_print_templates "Thermal 80mm, A4 Tax, Wholesale Challan"
    }

    TENANT_NETWORK_LINK {
        uuid link_id PK
        uuid upstream_tenant_id FK "e.g. Company or Distributor Tenant"
        uuid downstream_tenant_id FK "e.g. Distributor or Retailer POS Tenant"
        string relationship_type "SUPPLIER_TO_DISTRIBUTOR | COMPANY_DEPOT_HOST | DISTRIBUTOR_TO_RETAILER_POS"
        boolean auto_sync_po_to_sales_order
        boolean auto_sync_invoice_to_grn
        boolean live_depot_stock_visibility
        string link_status "PENDING | ACTIVE | REVOKED"
    }

    GLOBAL_USER_IDENTITY {
        uuid global_user_id PK
        string phone_number UK
        string email UK
        string password_hash
        string full_name
    }

    TENANT_USER_MEMBERSHIP {
        uuid membership_id PK
        uuid global_user_id FK
        uuid tenant_id FK
        string role_type "OWNER | ADMIN | POS_CASHIER | ORDER_TAKER | VAN_SALES | DRIVER | WAREHOUSE | RETAILER_BUYER | END_USER_BUYER"
        uuid linked_customer_id FK "If user is a Retailer/Wholesaler/End-User customer of this Tenant"
        uuid linked_supplier_id FK "If user is a Principal Company rep viewing this Tenant"
    }
```

---

## 3. Domain 2: Product Catalog, Multi-UOM & Multi-Tier Pricing Engine

Handles **Multi-UOM packaging** (`Pallet -> Carton -> Box -> Piece`), **Multi-Tier Pricing** (`Wholesaler Rs. 78`, `Retailer Rs. 85`, `VIP Member Rs. 95`, `End User Rs. 100`), and **Floor-Protected Bargaining (`min_selling_floor_price`)**.

### 3.1 ERD — Catalog, UOM Hierarchy & Tiered Pricing

```mermaid
erDiagram
    PRODUCT ||--o{ PRODUCT_VARIANT : "has size/color/style"
    PRODUCT ||--o{ PRODUCT_UOM_CONVERSION : "converts units"
    PRODUCT ||--o{ PRICE_TIER_RULE : "defines tiered & slab prices"
    PRODUCT ||--o{ CUSTOMER_SPECIAL_RATE : "custom contract price"

    PRODUCT {
        uuid product_id PK
        uuid tenant_id FK
        uuid brand_division_id FK
        string sku_code
        string product_name
        string base_uom_code "e.g. PIECE, KG, LITER"
        boolean track_batch_and_expiry "True for FMCG/Pharma/Food"
        boolean track_serial_imei "True for Electronics/Appliances"
        integer warranty_months
        uuid linked_returnable_empty_product_id FK "e.g. Empty Crate or Glass Bottle"
        decimal default_tax_rate_pct
        decimal min_shelf_life_days_at_grn
    }

    PRODUCT_UOM_CONVERSION {
        uuid uom_id PK
        uuid product_id FK
        string uom_name "PIECE | INNER_BOX | MASTER_CARTON | PALLET"
        decimal conversion_to_base_qty "e.g. 1 Carton = 288 Pieces"
        string barcode_ean_upc "Unique barcode per packaging level"
        boolean is_default_purchase_uom
        boolean is_default_wholesale_uom
        boolean is_default_retail_pos_uom
    }

    PRICE_TIER_RULE {
        uuid price_rule_id PK
        uuid product_id FK
        string buyer_tier "END_USER_MRP | VIP_MEMBER | BUSINESS_RETAILER | WHOLESALER | SUB_DISTRIBUTOR"
        string uom_name "Price per Piece vs Price per Carton"
        decimal min_slab_qty "e.g. 1+, 6+, 12+ quantity slab"
        decimal standard_tier_price "e.g. Rs. 100 (End User), Rs. 85 (Retailer), Rs. 78 (Wholesaler)"
        decimal min_selling_floor_price "Floor for Cashier/Order Taker bargaining (e.g. Rs. 82)"
        decimal cash_payment_discount_pct "Optional extra discount for instant cash"
        date effective_from
        date effective_to
    }

    CUSTOMER_SPECIAL_RATE {
        uuid special_rate_id PK
        uuid customer_id FK
        uuid product_id FK
        decimal agreed_net_price
        decimal fixed_discount_pct
    }
```

---

## 4. Domain 3: Multi-Warehouse Inventory, Batch/FEFO, Soft-Locks & Company Depot Hub

This domain enforces two critical innovations from our requirements:
1. **Dual-Ownership Stock Buckets (`ownership_type`):** Distinguishes between **`DISTRIBUTOR_OWN`** stock and **`COMPANY_DEPOT_CONSIGNMENT`** stock ("Store for Company") sitting inside the same physical warehouse.
2. **Smart Soft-Lock Reservation (`STOCK_RESERVATION`):** Immediately reserves stock for Field Order Takers and Online Buyers with an auto-expiry timer, while allowing a **POS / Warehouse Manager Priority Override** if an urgent walk-in counter sale requires that stock.

### 4.1 ERD — Inventory, Batches, Company Depot & Soft-Locks

```mermaid
erDiagram
    WAREHOUSE ||--o{ WAREHOUSE_BIN : "contains"
    WAREHOUSE ||--o{ STOCK_BALANCE : "stores"
    INVENTORY_BATCH ||--o{ STOCK_BALANCE : "tracked in"
    STOCK_BALANCE ||--o{ STOCK_RESERVATION : "soft-locked by"
    COMPANY_DEPOT_AGREEMENT ||--o{ COMPANY_DEPOT_MOVEMENT : "governs"

    WAREHOUSE {
        uuid warehouse_id PK
        uuid tenant_id FK
        uuid branch_id FK
        string warehouse_name
        string warehouse_type "MAIN_GODOWN | RETAIL_POS_STORE | VAN_VEHICLE | QUARANTINE_ZONE"
        uuid assigned_vehicle_user_id FK "For Van Sales mobile warehouse"
    }

    INVENTORY_BATCH {
        uuid batch_id PK
        uuid tenant_id FK
        uuid product_id FK
        string batch_lot_number
        date mfg_date
        date expiry_date "Used for strict FEFO sorting"
        decimal purchase_unit_cost
        decimal landed_unit_cost "Includes freight/handling allocation"
        decimal printed_mrp_price
    }

    STOCK_BALANCE {
        uuid stock_balance_id PK
        uuid tenant_id FK
        uuid warehouse_id FK
        uuid bin_id FK
        uuid product_id FK
        uuid batch_id FK
        string ownership_type "DISTRIBUTOR_OWN | COMPANY_DEPOT_CONSIGNMENT"
        uuid owner_supplier_id FK "Populated if ownership_type = COMPANY_DEPOT_CONSIGNMENT"
        string stock_bucket "SALEABLE | SOFT_LOCKED_RESERVED | QUARANTINE_INSPECTION | DAMAGED_SUPPLIER_CLAIM | FREE_PROMO_POOL"
        decimal quantity_in_base_uom
    }

    STOCK_RESERVATION {
        uuid reservation_id PK
        uuid stock_balance_id FK
        uuid sales_order_id FK
        string channel_source "ORDER_TAKER | B2B_APP | B2C_APP | POS_HOLD_BILL"
        decimal reserved_base_qty
        timestamp reserved_at
        timestamp soft_lock_expires_at "Auto-releases if order not invoiced before cutoff"
        string status "ACTIVE_LOCK | CONSUMED_BY_INVOICE | EXPIRED | OVERRIDDEN_BY_POS_PRIORITY"
        uuid overridden_by_user_id FK "If POS/Manager overrode soft-lock for urgent walk-in sale"
    }

    COMPANY_DEPOT_AGREEMENT {
        uuid agreement_id PK
        uuid distributor_tenant_id FK
        uuid company_supplier_id FK
        string operation_mode "MODE_A_3PL_CF_DISPATCH | MODE_B_CONSIGNMENT_TO_PURCHASE | HYBRID_BOTH"
        decimal monthly_storage_fee
        decimal per_carton_handling_fee
        decimal cf_dispatch_commission_pct
    }

    COMPANY_DEPOT_MOVEMENT {
        uuid depot_movement_id PK
        uuid agreement_id FK
        uuid product_id FK
        uuid batch_id FK
        string movement_type "INWARD_FROM_COMPANY | DISPATCH_ON_COMPANY_BEHALF | CONVERT_TO_DISTRIBUTOR_OWN_PURCHASE | DEPOT_DAMAGE_CLAIM"
        decimal quantity_base_uom
        uuid generated_purchase_invoice_id FK "If converted to Distributor's own stock (Mode B)"
        decimal accrued_commission_or_fee "Fee earned by Distributor (Mode A)"
    }
```

---

## 5. Domain 4: Upstream Suppliers, Procurement & Blind GRN

```mermaid
erDiagram
    SUPPLIER ||--o{ PURCHASE_ORDER : "receives"
    PURCHASE_ORDER ||--o{ PURCHASE_ORDER_LINE : "contains"
    PURCHASE_ORDER ||--o{ GOODS_RECEIPT_NOTE : "fulfilled via"
    GOODS_RECEIPT_NOTE ||--o{ GRN_LINE_ITEM : "records physical count"

    SUPPLIER {
        uuid supplier_id PK
        uuid tenant_id FK
        uuid linked_network_tenant_id FK "If Supplier is also a Tenant on this SaaS"
        string supplier_name
        integer credit_days_term
        decimal min_shelf_life_acceptance_pct
    }

    GOODS_RECEIPT_NOTE {
        uuid grn_id PK
        uuid tenant_id FK
        uuid supplier_id FK
        uuid purchase_order_id FK
        uuid warehouse_id FK
        string receipt_ownership_mode "DIRECT_PURCHASE | COMPANY_DEPOT_STORAGE"
        string supplier_invoice_no
        decimal freight_and_handling_cost
        boolean blind_count_verified
        string status "DRAFT_COUNT | VERIFIED_POSTED"
    }

    GRN_LINE_ITEM {
        uuid grn_line_id PK
        uuid grn_id FK
        uuid product_id FK
        uuid batch_id FK
        decimal billed_qty_by_supplier
        decimal free_scheme_qty_received
        decimal physical_good_qty_received "Moves to SALEABLE bucket"
        decimal shortage_missing_qty "Auto-triggers Upstream Supplier Claim"
        decimal transit_damaged_qty "Moves to DAMAGED_SUPPLIER_CLAIM bucket"
    }
```

---

## 6. Domain 5: Customer 360, Omnichannel Ordering (POS, Order Taker, B2B/B2C), Schemes & Dispatch

Unifies **Walk-In Counter POS**, **Order Taker Field Visits**, **Van Sales**, and **Customer Self-Service (B2B Retailer & B2C End-User Accounts)** under one order and invoicing pipeline.

### 6.1 ERD — Customers, Beats, POS Shifts, Orders, Schemes & Delivery

```mermaid
erDiagram
    CUSTOMER ||--o{ ORDER_TAKER_BEAT_VISIT : "visited on route"
    CUSTOMER ||--o{ SALES_ORDER : "places"
    POS_SHIFT_SESSION ||--o{ SALES_INVOICE : "bills at counter"
    SALES_ORDER ||--o{ SALES_ORDER_LINE : "contains"
    TRADE_SCHEME ||--o{ SALES_ORDER_LINE : "applies discount/freebie"
    SALES_ORDER ||--o{ SALES_INVOICE : "converts to"
    DISPATCH_LOAD_SHEET ||--o{ SALES_INVOICE : "consolidates for route"

    CUSTOMER {
        uuid customer_id PK
        uuid tenant_id FK
        uuid linked_network_tenant_id FK "If Retailer also uses our POS SaaS"
        string customer_code
        string shop_or_buyer_name
        string buyer_tier "END_USER_MRP | VIP_MEMBER | BUSINESS_RETAILER | WHOLESALER | SUB_DISTRIBUTOR"
        uuid assigned_route_beat_id FK
        boolean allow_credit_billing
        decimal credit_limit_amount
        integer credit_aging_limit_days
        integer max_open_unpaid_bills
        decimal current_outstanding_balance
        integer loyalty_points_balance "For End Users / VIP Members"
    }

    ORDER_TAKER_BEAT_VISIT {
        uuid visit_id PK
        uuid tenant_id FK
        uuid order_taker_user_id FK
        uuid customer_id FK
        date visit_date
        decimal gps_latitude
        decimal gps_longitude
        boolean is_within_shop_geofence
        string outcome "PRODUCTIVE_ORDER | NON_PRODUCTIVE_NO_ORDER | COLLECTION_ONLY"
        string non_productive_reason "SHOP_CLOSED | OWNER_BUSY | OVERSTOCKED | CREDIT_BLOCKED"
    }

    POS_SHIFT_SESSION {
        uuid pos_shift_id PK
        uuid tenant_id FK
        uuid warehouse_store_id FK
        uuid cashier_user_id FK
        timestamp opened_at
        timestamp closed_at
        decimal opening_float_cash
        decimal system_expected_cash
        decimal physical_counted_cash
        decimal cash_variance_short_excess
    }

    SALES_ORDER {
        uuid sales_order_id PK
        uuid tenant_id FK
        uuid customer_id FK
        string order_channel "POS_COUNTER | ORDER_TAKER_APP | B2B_RETAILER_PORTAL | B2C_END_USER_APP | VAN_SALES | NETWORK_PO_SYNC"
        string applied_price_tier "END_USER_MRP | BUSINESS_RETAILER | WHOLESALER"
        uuid booked_by_user_id FK "Order Taker, Cashier, or Self-Service User"
        string credit_gate_status "PASSED | HELD_LIMIT_EXCEEDED | HELD_OVERDUE_BILLS | MANAGER_OVERRIDDEN"
        uuid credit_override_by_user_id FK
        string fulfillment_status "DRAFT | SOFT_LOCKED | APPROVED_PICKING | DISPATCHED | DELIVERED | PARTIAL_OR_CANCELLED"
    }

    SALES_ORDER_LINE {
        uuid order_line_id PK
        uuid sales_order_id FK
        uuid product_id FK
        uuid allocated_batch_id FK "Auto-assigned via FEFO"
        string ordered_uom
        decimal ordered_qty
        decimal free_scheme_qty "Auto-calculated by Scheme Engine"
        decimal standard_tier_unit_price "e.g. Rs. 100 or Rs. 85"
        decimal negotiated_unit_price "After Cashier/Order Taker bargaining >= Floor Price"
        decimal min_floor_price_snapshot "Recorded for margin audit"
        uuid applied_scheme_id FK
        decimal supplier_funded_discount_amount "Tracked for Upstream Supplier Claim"
        decimal distributor_funded_discount_amount
    }

    SALES_INVOICE {
        uuid invoice_id PK
        uuid tenant_id FK
        uuid sales_order_id FK
        uuid pos_shift_id FK "Populated if billed at POS Counter"
        uuid dispatch_load_sheet_id FK "Populated if delivered via Route Vehicle"
        string invoice_number UK
        decimal gross_amount
        decimal total_scheme_discount
        decimal total_tax_amount
        decimal net_payable_amount
        decimal paid_amount
        decimal balance_due_amount
        string delivery_epod_status "COUNTER_HANDOVER | IN_TRANSIT | DELIVERED_OTP_VERIFIED | PARTIAL_DELIVERY | REJECTED"
        string epod_signature_or_photo_url
    }
```

---

## 7. Domain 6: Bidirectional Stock Claims & Returns (Downstream & Upstream)

Supports **Dual-Mode Claim Settlement Speed (Locked Decision #5)**:
* **Instant Spot Settlement** at the POS Counter or during Van Sales (within threshold + photo proof).
* **Warehouse Quarantine Inspection First** for Order Taker beat claims and high-value returns, automatically feeding eligible damages, expiries, and scheme freebies into the **Upstream Supplier Claim Dossier**.

### 7.1 ERD — Downstream Customer Claims & Upstream Supplier Claims

```mermaid
erDiagram
    CUSTOMER_CLAIM_RMA ||--o{ CUSTOMER_CLAIM_LINE : "contains items"
    CUSTOMER_CLAIM_LINE ||--o| SUPPLIER_CLAIM_LINE : "feeds into upstream recovery"
    SUPPLIER_CLAIM_DOSSIER ||--o{ SUPPLIER_CLAIM_LINE : "aggregates"

    CUSTOMER_CLAIM_RMA {
        uuid customer_claim_id PK
        uuid tenant_id FK
        uuid customer_id FK
        uuid original_invoice_id FK
        string initiated_via "POS_COUNTER_INSTANT | VAN_SALES_SPOT | ORDER_TAKER_BEAT | B2B_B2C_CUSTOMER_APP | DRIVER_EPOD"
        string settlement_speed_mode "INSTANT_SPOT_WITHIN_THRESHOLD | WAREHOUSE_INSPECTION_REQUIRED"
        string claim_category "TRANSIT_DAMAGE | SHORT_DELIVERY | EXPIRED_NEAR_EXPIRY | MANUFACTURING_DEFECT | POS_EXCHANGE | SCHEME_RATE_DISPUTE"
        string status "INITIATED | PICKUP_ASSIGNED | IN_QUARANTINE | INSPECTED_APPROVED | SETTLED | REJECTED"
        string settlement_method "DEDUCTED_ON_CURRENT_BILL | CREDIT_NOTE_TO_LEDGER | FREE_REPLACEMENT_ORDER | CASH_REFUND"
        uuid generated_credit_note_id FK
    }

    CUSTOMER_CLAIM_LINE {
        uuid claim_line_id PK
        uuid customer_claim_id FK
        uuid product_id FK
        uuid batch_id FK
        boolean batch_purchase_verified "Verifies customer actually bought this batch from us"
        decimal claimed_qty
        decimal original_net_billed_unit_price "Net of original schemes/freebies"
        string mandatory_evidence_photo_url
        string inspection_disposition "PENDING | GOOD_RESTOCK_TO_SALEABLE | DAMAGED_EXPIRED_SUPPLIER_CLAIMABLE | REJECTED_DISTRIBUTOR_LOSS"
        uuid inspected_by_user_id FK
    }

    SUPPLIER_CLAIM_DOSSIER {
        uuid supplier_claim_id PK
        uuid tenant_id FK
        uuid supplier_id FK
        string claim_type "MARKET_RETURN_DAMAGE_EXPIRY | INBOUND_GRN_SHORTAGE_DAMAGE | SCHEME_FREE_GOODS_REIMBURSEMENT | PRICE_DROP_PROTECTION | DEPOT_STOCK_CLAIM"
        decimal total_claimed_amount
        decimal supplier_approved_amount
        decimal disallowed_variance_amount
        string destruction_certificate_url "Signed photo/video proof if destroyed on-site"
        string status "ACCUMULATING_DRAFT | SUBMITTED_TO_SUPPLIER | UNDER_QUERY | APPROVED | SETTLED_IN_AP_LEDGER"
        uuid generated_debit_note_id FK
    }

    SUPPLIER_CLAIM_LINE {
        uuid sup_claim_line_id PK
        uuid supplier_claim_id FK
        uuid source_customer_claim_line_id FK "Link to Downstream Market Return"
        uuid source_grn_line_id FK "Link to Inbound GRN Shortage/Damage"
        uuid source_sales_order_line_id FK "Link to Secondary Sales Free Scheme Issued"
        uuid product_id FK
        uuid batch_id FK
        decimal claim_qty
        decimal claim_amount
    }
```

---

## 8. Domain 7: Simple Roznamcha/Khata UI + Automated Double-Entry Accounting & Empties Ledger

Implements **Locked Decision #6**: Simple day-to-day operational tables (**Roznamcha Daybook, Customer/Supplier Khata, Salesman EOD Cash Handover, PDC Cheque Vault, Returnable Crates/Bottles Ledger**) that automatically post balanced **Double-Entry Journal Entries** in the background.

### 8.1 ERD — Collections, Roznamcha, Khata, Double-Entry GL & Returnable Empties

```mermaid
erDiagram
    PAYMENT_COLLECTION ||--o{ COLLECTION_INVOICE_ALLOCATION : "settles bills"
    PAYMENT_COLLECTION ||--o| POST_DATED_CHEQUE_VAULT : "tracks cheque"
    SALESMAN_EOD_HANDOVER ||--o{ PAYMENT_COLLECTION : "reconciles cash"
    PAYMENT_COLLECTION ||--|| JOURNAL_ENTRY : "auto-posts double entry"
    JOURNAL_ENTRY ||--o{ JOURNAL_LINE : "debits & credits"
    CHART_OF_ACCOUNT ||--o{ JOURNAL_LINE : "updates GL balance"

    PAYMENT_COLLECTION {
        uuid collection_id PK
        uuid tenant_id FK
        uuid customer_id FK
        uuid collected_by_user_id FK "Cashier, Order Taker, Driver, or Online Gateway"
        string payment_mode "CASH | CARD_POS | BANK_TRANSFER_QR | CHEQUE_PDC | WALLET | CREDIT_NOTE_ADJUST"
        decimal amount_collected
        string provisional_receipt_no
        string verification_status "COLLECTED_IN_FIELD | VERIFIED_BY_CASHIER | BOUNCED_REVERSED"
    }

    POST_DATED_CHEQUE_VAULT {
        uuid pdc_id PK
        uuid collection_id FK
        string bank_name
        string cheque_number
        date cheque_maturity_date
        string cheque_photo_url
        string cheque_status "IN_SAFE | DEPOSITED | CLEARED | BOUNCED_DISHONORED"
        decimal bounce_penalty_charged
    }

    SALESMAN_EOD_HANDOVER {
        uuid handover_id PK
        uuid tenant_id FK
        uuid field_staff_user_id FK "Order Taker / Van Salesman / Driver"
        uuid verified_by_cashier_id FK
        date route_date
        decimal system_expected_cash
        decimal physical_cash_handed_over
        jsonb currency_denomination_breakdown "e.g. 5000x10, 1000x25, 500x12"
        decimal shortage_posted_to_staff_ledger
    }

    CHART_OF_ACCOUNT {
        uuid gl_account_id PK
        uuid tenant_id FK
        string account_code "e.g. 1010 Cash, 1200 AR Khata, 1300 Inventory, 2100 AP Supplier, 4000 Sales"
        string account_name
        string account_Category "ASSET | LIABILITY | EQUITY | REVENUE | COST_OF_GOODS | EXPENSE"
        decimal current_balance
    }

    JOURNAL_ENTRY {
        uuid journal_id PK
        uuid tenant_id FK
        string source_document_type "POS_BILL | ROUTE_INVOICE | GRN_PURCHASE | CUSTOMER_COLLECTION | STOCK_CLAIM_CN | EXPENSE_VOUCHER"
        uuid source_document_id
        timestamp entry_timestamp
        boolean is_auto_generated_by_engine "True for 99% of daily operations"
        string roznamcha_summary_narration "Simple human-readable text for Roznamcha screen"
    }

    JOURNAL_LINE {
        uuid journal_line_id PK
        uuid journal_id FK
        uuid gl_account_id FK
        uuid party_customer_or_supplier_id FK "Links directly to Customer/Supplier Khata"
        decimal debit_amount
        decimal credit_amount
    }

    RETURNABLE_ASSET_LEDGER {
        uuid asset_ledger_id PK
        uuid tenant_id FK
        uuid customer_id FK
        uuid returnable_product_id FK "Crate, Glass Bottle, Gas Cylinder, Pallet"
        decimal qty_issued_to_customer
        decimal qty_returned_by_customer
        decimal running_unreturned_balance
        decimal security_deposit_held
    }
```
