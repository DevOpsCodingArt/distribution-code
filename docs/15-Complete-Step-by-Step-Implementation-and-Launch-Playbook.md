# 15 — Complete Step-by-Step Implementation, Coding & `$0`-to-Paid Launch Playbook

> **Document Status:** Master End-to-End Developer Execution Blueprint (Step 1 to Production Launch)  
> **Scope:** Every exact step, file structure, database table, core-engine algorithm, API route, UI screen, Desktop `.exe` & Mobile `.apk` packaging step, `$0.00` Day-1 Free Deployment, and 15-Minute Paid VPS Migration Plan.

---

## 1. Master Overview: How Everything Fits Together From Start to Finish

```mermaid
flowchart TD
    subgraph StepA["PART A: LOCAL MONOREPO & SHARED CORE (Steps 1–3)"]
        S1["Step 1: Initialize Turborepo\n(Next.js + Tauri v2 + Expo + Drizzle)"]
        S2["Step 2: Build @dms/core-engine\n(Tier Pricing, Floor Guard, Schemes,\nUOM Carton-Break, FEFO, Auto-GL)"]
        S3["Step 3: Build @dms/database\n(PostgreSQL Schema + RLS Policies\n+ Local SQLite Offline Schema)"]
        S1 --> S2 --> S3
    end

    subgraph StepB["PART B: APPLICATION VERTICAL SLICES (Steps 4–10)"]
        S4["Step 4 (Phase 1): White-Label Auth,\nTenant Studio (W-01) & RBAC"]
        S5["Step 5 (Phase 2): Product Catalog,\nBlind GRN (D-03) & Company Depot WMS"]
        S6["Step 6 (Phase 3 - MVP #1): Hybrid Counter POS (D-01)\n+ Tauri Desktop .EXE + Silent Thermal Print"]
        S7["Step 7 (Phase 4): Daily Roznamcha, Khata (D-04),\n4-Factor Credit Gate, PDC Vault & Auto Double-Entry GL"]
        S8["Step 8 (Phase 5 - MVP #2): Offline Order Taker App (M-01),\nVan Sales, Soft-Lock Override (D-02) & Driver e-POD (M-03)"]
        S9["Step 9 (Phase 6): B2B/B2C Storefront (M-02 / W-02),\nMulti-Store QR Switcher & Connected Tenant Network"]
        S10["Step 10 (Phase 7): Bidirectional Stock Claims (Downstream +\nUpstream Dossier), Company Depot Portal (W-03) & BI (W-04)"]
        S3 --> S4 --> S5 --> S6 --> S7 --> S8 --> S9 --> S10
    end

    subgraph StepC["PART C: PACKAGING, $0 LAUNCH & PAID VPS UPGRADE (Steps 11–13)"]
        S11["Step 11: Public App Download Center (/download)\n+ GitHub Releases (.EXE & .APK) + Play Store"]
        S12["Step 12: Day-1 $0.00 Free Cloud Launch\n(Vercel + Neon/Supabase + Cloudflare Worker Gateway)"]
        S13["Step 13: 15-Minute Migration to Paid VPS\n(Hetzner/DigitalOcean + Coolify when Revenue Starts)"]
        S6 & S8 & S10 --> S11 --> S12 --> S13
    end
```

---

## 2. Clean "Brain vs. Body" Monorepo Blueprint (`Turborepo`)

To ensure your code **never gets messy or confusing**, the project is strictly split into **2 Clean Zones**:
1. **Zone 1 (`packages/` — The Shared Brain):** Pure TypeScript business rules (`@dms/core-engine`) and database schemas (`@dms/database`). Written **once** and imported by Web, Desktop, and Android via a 1-line `import`.
2. **Zone 2 (`apps/` — Cleanly Separated Device Folders):**
   * **`apps/web` (Next.js 16 Full-Stack):** Contains all Web + Desktop POS screens (`D-01` to `D-04`, `W-01` to `W-04`), `/download` Hub, and `/api/*` backend routes. *(Note: Currently initialized in `/pos` and moved into `apps/web` in Step 1, with `cacheComponents: false` in `next.config.ts` for live ERP/POS data).*
   * **`apps/desktop` (Tauri v2 Native Wrapper):** Contains **zero duplicate UI screens**! It wraps `apps/web` into an `~8 MB` Windows `.exe` (`~40 MB RAM`) and adds native Rust USB thermal printing & local SQLite caching.
   * **`apps/mobile` (React Native Expo):** Isolated folder for Android/iOS mobile screens (`M-01`, `M-02`, `M-03`). **No Android Studio needed on your PC (`0 GB`)**—test live on your real phone via the **Expo Go** QR code and build `.apk` files in the cloud via **Expo EAS / GitHub Actions** for free!

```text
distribution-pos-saas/
├── package.json                                  # Root workspace scripts (dev, build, db:push, test)
├── turbo.json                                    # Turborepo pipeline configuration
├── .env.example                                  # Environment variable template (Zero-Lock-In)
│
├── packages/                                     # 🧠 ZONE 1: THE SHARED BRAIN (Write Once!)
│   ├── core-engine/                              # 100% PURE TYPESCRIPT BUSINESS LOGIC (Zero UI/DB coupling)
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.ts                          # Exports all pure domain engines
│   │       ├── pricing/
│   │       │   ├── tier-resolver.ts              # Resolves End-User (Rs.100), VIP (95), Retailer (85), Wholesaler (78)
│   │       │   ├── slab-calculator.ts            # Auto-drops price when qty crosses Dozen/Carton slab (EC-03)
│   │       │   └── floor-bargain-guard.ts        # Enforces negotiated_price >= min_selling_floor_price (FR-PRC-03)
│   │       ├── schemes/
│   │       │   ├── scheme-evaluator.ts           # Calculates 12+1 Free, Cross-SKU Free, % Slabs & Mix-and-Match
│   │       │   ├── upsell-nudge.ts               # Generates "Add 2 more packs to unlock 1 Free!" prompts (FR-OT-06)
│   │       │   └── claim-clawback.ts             # Pro-rata net refund / free-good clawback on partial returns (EC-01)
│   │       ├── uom/
│   │       │   ├── uom-converter.ts              # Pallet <-> Carton <-> Inner Box <-> Piece atomic conversion
│   │       │   └── carton-breaker.ts             # Auto-breaks 1 Carton into Pieces on loose sale & rolls back (EC-06)
│   │       ├── inventory/
│   │       │   ├── fefo-allocator.ts             # Sorts batches by earliest expiry & splits multi-MRP lines (EC-02)
│   │       │   ├── soft-lock-evaluator.ts        # Evaluates active soft-locks (soft_lock_expires_at > NOW()) & POS override
│   │       │   ├── landed-cost.ts                # Distributes freight & labor across good GRN units (FR-SUP-12)
│   │       │   └── company-depot-rules.ts        # Mode A (3PL C&F Commission) & Mode B (Own Purchase Conversion)
│   │       ├── claims/
│   │       │   ├── batch-fraud-validator.ts      # Verifies customer actually bought claimed batch from us (EC-09)
│   │       │   └── spot-threshold-guard.ts       # Routes <= Rs.2,000 POS/Van claims to Instant vs. Quarantine (FR-CLM-CUS-09)
│   │       └── accounting/
│   │           ├── credit-gate.ts                # 4-Factor Credit Check (Limit, Aging Days, Max Bills, Bounced Cheque)
│   │           ├── roznamcha-gl-mapper.ts        # Converts simple POS/GRN/Collection/Expense into Double-Entry Journal lines
│   │           └── eod-handover-reconciler.ts    # Counts currency denominations & posts staff cash shortages (FR-FIN-05)
│   │
│   ├── database/                                 # DRIZZLE ORM + POSTGRESQL (CLOUD) + SQLITE (OFFLINE)
│   │   ├── package.json
│   │   ├── drizzle.config.ts
│   │   └── src/
│   │       ├── client.ts                         # Standard PostgreSQL connection via DATABASE_URL
│   │       ├── rls-policies.sql                  # Row-Level Security (tenant_id isolation + TenantNetworkLink rules)
│   │       ├── schema/
│   │       │   ├── 01-tenant-network.ts          # tenant, tenant_brand_config, tenant_branch, tenant_network_link, users
│   │       │   ├── 02-catalog-pricing.ts         # product, product_uom_conversion, price_tier_rule, customer_special_rate
│   │       │   ├── 03-warehouse-depot.ts         # warehouse, inventory_batch, stock_balance, stock_reservation, depot_movement
│   │       │   ├── 04-procurement-grn.ts         # supplier, purchase_order, goods_receipt_note, grn_line_item
│   │       │   ├── 05-omnichannel-sales.ts       # customer, beat_visit, pos_shift, sales_order, sales_invoice, load_sheet
│   │       │   ├── 06-claims-rma.ts              # customer_claim_rma, customer_claim_line, supplier_claim_dossier
│   │       │   └── 07-finance-gl.ts              # payment_collection, pdc_vault, eod_handover, chart_of_account, journal_entry
│   │       └── offline-sqlite/
│   │           ├── sqlite-schema.ts              # Local SQLite mirror tables + sync_outbox queue for Tauri & Expo
│   │           └── sync-client.ts                # Delta pull (/api/sync/pull) & Outbox push (/api/sync/push) engine
│   │
│   └── ui/                                       # SHARED UI COMPONENTS & PRINT TEMPLATES
│       └── src/
│           ├── print-templates/
│           │   ├── thermal-80mm-receipt.tsx      # Layout P-01 (B2C End-User vs. B2B Retailer with Khata summary)
│           │   ├── a4-wholesale-invoice.tsx      # Full Tax Invoice / Half-Page Wholesale Challan
│           │   ├── route-load-sheet.tsx          # Layout P-02 (Consolidated Truck Pick List & Gate Pass)
│           │   └── supplier-claim-dossier.tsx    # Layout P-03 (Upstream Claim Cover, Audit Table & Destruction Cert)
│           └── components/                       # Shared data tables, barcode scanner modal, keyboard shortcut hooks
│
├── apps/
│   ├── web/                                      # NEXT.JS FULL-STACK APP (Web UI + Backend /api/* + /download Hub)
│   │   └── src/app/
│   │       ├── (public)/download/page.tsx        # Public Download Page (.EXE, .APK, Play Store & QR Codes)
│   │       ├── (storefront)/store/[qrCode]/      # B2B Retailer & B2C End-User Storefront + Multi-Store Switcher (M-02/W-02)
│   │       ├── (depot-portal)/principal/         # Principal Company Depot & Claim Approval Portal (Screen W-03)
│   │       ├── (erp)/
│   │       │   ├── pos/page.tsx                  # Screen D-01: Hybrid Counter POS & Rapid Wholesale Billing
│   │       │   ├── orders/page.tsx               # Screen D-02: Omnichannel Order Desk & Soft-Lock Priority Override
│   │       │   ├── grn-depot/page.tsx            # Screen D-03: Blind GRN, Landed Cost & Company Depot Console
│   │       │   ├── roznamcha-khata/page.tsx      # Screen D-04: Daily Roznamcha, Party Khata, EOD Handover & PDC Vault
│   │       │   ├── claims/page.tsx               # Downstream Quarantine Inspection & Upstream Supplier Claim Dossier
│   │       │   ├── settings/white-label/page.tsx # Screen W-01: White-Label Branding & Business Rule Studio
│   │       │   └── analytics/page.tsx            # Screen W-04: Executive BI Command Center & Live Field Map
│   │       └── api/
│   │           ├── auth/[...all]/route.ts        # Better-Auth multi-tenant authentication
│   │           ├── sync/pull/route.ts            # Streams changed rows since last_sync_timestamp to Desktop/Mobile
│   │           ├── sync/push/route.ts            # Processes offline POS bills, beat orders, collections & e-PODs
│   │           ├── network/sync/route.ts         # Auto-syncs Connected Tenant PO <-> SO and Invoice <-> 1-Click GRN
│   │           ├── storage/upload/route.ts       # Portable storage adapter (Supabase/UploadThing Day 1 -> Cloudflare R2)
│   │           └── cron/daily/route.ts           # Daily Near-Expiry Radar (180/90/60/30d) & soft-lock cleanup
│   │
│   ├── desktop/                                  # TAURI v2 DESKTOP APP (Windows .EXE / macOS .DMG)
│   │   ├── src-tauri/                            # Rust native bridge for silent USB/LAN ESC/POS printing & local SQLite
│   │   └── src/                                  # Embeds Screen D-01, D-02, D-03, D-04 with 100% offline SQLite resilience
│   │
│   └── mobile/                                   # REACT NATIVE (EXPO) SUPER-APP (Android .APK / Play Store / iOS)
│       └── src/screens/
│           ├── order-taker/                      # Screen M-01: Offline Beat Plan, GPS Check-In, Rapid Order Grid, Van Sales
│           ├── customer-store/                   # Screen M-02: QR Multi-Store Switcher, 1-Tap Reorder, Khata & Claim Upload
│           └── driver-warehouse/                 # Screen M-03: Delivery OTP e-POD, Empties Return, Blind GRN & Quarantine
│
└── cloudflare-gateway/                           # FREE PERMANENT GATEWAY WORKER (*.workers.dev)
    └── worker.ts                                 # Forwards Desktop/Mobile traffic to Vercel (Stage 1) or VPS (Stage 2)
```

---

## 3. Step-by-Step Implementation Plan (Steps 1 to 13)

---

### STEP 1: Initialize the Monorepo & Tooling (Day 1)
1. **Create Workspace:** Initialize `package.json` with workspaces `["apps/*", "packages/*"]` and configure `turbo.json`.
2. **Setup Shared Config (`packages/config`):** Configure shared `tsconfig.json`, Tailwind CSS, and ESLint rules.
3. **Create `.env.example` with Zero-Lock-In Variables:**
   ```env
   # Database (Neon.tech or Supabase Free on Day 1 -> VPS Postgres on Stage 2)
   DATABASE_URL="postgresql://user:pass@host:5432/dms_db"

   # Auth Secret
   BETTER_AUTH_SECRET="your-secret-key"

   # Gateway / API URL (Cloudflare Worker *.workers.dev on Day 1 -> Custom Domain later)
   NEXT_PUBLIC_API_GATEWAY_URL="https://dms-gateway.yourname.workers.dev"

   # Storage Provider ("supabase" | "uploadthing" | "r2")
   STORAGE_PROVIDER="supabase"
   STORAGE_BUCKET_URL="..."
   STORAGE_SECRET_KEY="..."

   # App Download Links (GitHub Releases & Play Store)
   NEXT_PUBLIC_WINDOWS_EXE_URL="https://github.com/your-org/dms/releases/latest/download/DMS-POS-Setup.exe"
   NEXT_PUBLIC_ANDROID_APK_URL="https://github.com/your-org/dms/releases/latest/download/DMS-Mobile.apk"
   NEXT_PUBLIC_PLAY_STORE_URL="https://play.google.com/store/apps/details?id=com.dms.app"
   ```

---

### STEP 2: Build `@dms/core-engine` (Pure Business Logic + Unit Tests)
Before building any UI screen, we code and test the 6 core business formulas in `packages/core-engine`:

1. **Multi-Tier Pricing & Floor Bargaining (`src/pricing/`):**
   * **Input:** `productId`, `buyerTier` (`END_USER_MRP` | `VIP_MEMBER` | `BUSINESS_RETAILER` | `WHOLESALER`), `uom`, `qty`, `negotiatedPrice`, `hasManagerOverridePin`.
   * **Logic:**
     1. Look up tier base rate (e.g., `Rs. 100`, `Rs. 95`, `Rs. 85`, `Rs. 78`).
     2. Check if `qty` qualifies for a higher packaging/quantity slab (`EC-03`: e.g., walk-in buyer buying 12 pieces auto-drops to Carton rate).
     3. Validate `negotiatedPrice >= minSellingFloorPrice` (e.g., `Rs. 82`). If below floor and `hasManagerOverridePin == false`, return `BLOCKED_BELOW_FLOOR`.
2. **Compound UOM & Automatic Carton-Breaking (`src/uom/`):**
   * Converts any compound entry (e.g., `2 Cartons + 4 Boxes + 6 Pieces`) into atomic `base_uom_qty` (`Pieces`) and formats atomic stock back into human-readable `X Cartons + Y Pieces` (`EC-06`).
3. **Trade Schemes & Pro-Rata Claim Clawback (`src/schemes/`):**
   * Evaluates `12 + 1 Free`, Cross-SKU freebies, and % invoice slabs.
   * Calculates `effective_net_unit_price` (`Rs. 1,020 ÷ 13 = Rs. 78.46`) so partial customer returns (`EC-01`) never over-refund free scheme items.
4. **Strict FEFO Allocator & Multi-MRP Line Splitter (`src/inventory/`):**
   * Sorts available batches by earliest `expiry_date` (filtering out batches that violate the customer's minimum remaining shelf life).
   * If an order for 10 Cartons spans `Batch #10 (4 Ctns @ Rs. 80)` and `Batch #11 (6 Ctns @ Rs. 85)`, automatically splits the order into 2 invoice lines (`EC-02`).
5. **4-Factor Credit Gate (`src/accounting/credit-gate.ts`):**
   * Checks `Current Balance + Order > Credit Limit`, `Oldest Unpaid Invoice > Max Aging Days`, `Open Bills >= Max Open Bills`, and `hasBouncedChequeLock == true`.
6. **Roznamcha-to-Double-Entry GL Mapper (`src/accounting/roznamcha-gl-mapper.ts`):**
   * Automatically generates balanced `Dr / Cr` journal lines for every operational action:
     * **POS / Route Sale:** `Dr Cash / AR Khata` $\rightarrow$ `Cr Sales Revenue + Cr Tax Payable`; `Dr COGS` $\rightarrow$ `Cr Inventory`.
     * **Supplier GRN (Own Purchase):** `Dr Inventory (Landed Cost)` $\rightarrow$ `Cr Supplier AP Khata + Cr Cash/Freight Payable`.
     * **Company Depot Conversion (Mode B):** Moves stock from `COMPANY_DEPOT_CONSIGNMENT` to `DISTRIBUTOR_OWN` and posts `Dr Inventory` $\rightarrow$ `Cr Principal Company AP`.
     * **EOD Cash Handover with Shortage:** `Dr Cash in Safe (Actual) + Dr Staff Shortage Receivable (Variance)` $\rightarrow$ `Cr Customer AR Khata (Total Collected)`.

---

### STEP 3: Build `@dms/database` (PostgreSQL Schema, RLS & Offline SQLite)
Implement all 7 domain schemas from [07-Master-Data-Model-and-ERD-Blueprint.md](./07-Master-Data-Model-and-ERD-Blueprint.md) using **Drizzle ORM**:
1. **Domain 1 (`01-tenant-network.ts`):** `tenant`, `tenant_brand_config`, `tenant_branch`, `brand_division`, `tenant_network_link`, `global_user_identity`, `tenant_user_membership`.
2. **Domain 2 (`02-catalog-pricing.ts`):** `product`, `product_variant`, `product_uom_conversion`, `price_tier_rule`, `customer_special_rate`.
3. **Domain 3 (`03-warehouse-depot.ts`):** `warehouse`, `warehouse_bin`, `inventory_batch`, `stock_balance` (with `ownership_type` and `stock_bucket`), `stock_reservation` (with `soft_lock_expires_at`), `company_depot_agreement`, `company_depot_movement`.
4. **Domain 4 (`04-procurement-grn.ts`):** `supplier`, `purchase_order`, `purchase_order_line`, `goods_receipt_note`, `grn_line_item`.
5. **Domain 5 (`05-omnichannel-sales.ts`):** `customer`, `order_taker_beat_visit`, `pos_shift_session`, `trade_scheme`, `sales_order`, `sales_order_line`, `sales_invoice`, `dispatch_load_sheet`.
6. **Domain 6 (`06-claims-rma.ts`):** `customer_claim_rma`, `customer_claim_line`, `supplier_claim_dossier`, `supplier_claim_line`.
7. **Domain 7 (`07-finance-gl.ts`):** `payment_collection`, `collection_invoice_allocation`, `post_dated_cheque_vault`, `salesman_eod_handover`, `chart_of_account`, `journal_entry`, `journal_line`, `returnable_asset_ledger`.

---

### STEP 4 (Phase 1): White-Label Onboarding Studio (`Screen W-01`), Auth & RBAC
1. Build multi-tenant authentication (`Better-Auth`) supporting Phone/OTP and Email login plus **Tenant Switcher**.
2. Build **Screen `W-01` (White-Label Branding & Rule Studio)**:
   * Upload Company Logo, set Brand Primary Color, Tax IDs, Invoice Header/Footer text, and select **Industry Preset** (`FMCG/Pharma`, `Electronics/IMEI`, `Apparel/Matrix`, `General Wholesale`).
   * Configure Tenant Rules: `Soft-Lock Expiry Minutes (e.g., 240 mins)`, `Instant Spot Claim Limit (e.g., Rs. 2,000)`, `Strict FEFO Toggle`, and `Allow Negative Stock Toggle`.
3. Generate the tenant's unique **Store QR Code (`qr_store_invite_code`)** for Retailers and End Users to scan.

---

### STEP 5 (Phase 2): Product Master, Blind GRN (`Screen D-03`) & Company Depot WMS
1. Build **Product & Tier Pricing Setup UI**: Enter SKU, UOM hierarchy (`Carton -> Box -> Piece` + Barcodes), Tier Prices (`Rs. 100 / 95 / 85 / 78`), and `Minimum Selling Floor Price (Rs. 82)`.
2. Build **Screen `D-03` (Blind GRN, Landed Cost & Company Depot Console)**:
   * Toggle between **Mode 1: Direct Distributor Purchase** and **Mode 2: Company Depot Storage ("Store for Company")**.
   * Enter Blind Count quantities (`Good Qty`, `Shortage Qty`, `Transit Damaged Qty` + photo upload).
   * Auto-calculate Landed Cost (`+Freight / +Unloading Labor`) and auto-generate a **Draft Upstream Supplier Claim** for any shortage or transit damage.

---

### STEP 6 (Phase 3 — Shippable MVP #1): Hybrid Counter POS (`Screen D-01`) + Desktop `.EXE`
1. Build **Screen `D-01` (Hybrid Counter POS & Rapid Wholesale Billing Terminal)**:
   * Full keyboard shortcut engine (`F1` New Bill, `F2` Select Customer/Tier, `F3` Hold/Park Bill, `F4` Instant Spot Return/Exchange, `F8` Split Tender Cash/Card/QR/Credit, `F9` A4 Print, `F10` Thermal Print).
   * Instant **Buyer Tier Repricing** (`End-User Rs. 100` $\leftrightarrow$ `Retailer Rs. 85` $\leftrightarrow$ `Wholesaler Rs. 78`).
   * **Floor-Protected Bargaining** input with Manager PIN Override popup.
   * **Customer-Facing Pole / Secondary Screen** (strictly hiding wholesale/floor prices when billing an End User).
2. Package `apps/desktop` with **Tauri v2 + Local SQLite**:
   * Syncs catalog, batches, schemes, and customers to local SQLite so billing works at `0ms` even when shop internet is disconnected.
   * Connects to native USB/LAN 80mm thermal printers (`Layout P-01`) and A4 printers for silent 1-click printing.

---

### STEP 7 (Phase 4): Simple Roznamcha, Party Khata (`Screen D-04`), Credit Gate & Auto-GL
1. Build **Screen `D-04` (Daily Roznamcha & EOD Cashier Handover)**:
   * Left Pane: **Cash In** (POS Shift Cash, Driver Route Collections, Van Sales Cash).
   * Right Pane: **Cash Out** (Supplier Payments, Vehicle Fuel, Unloading Labor, Petty Expenses).
   * **Salesman/Driver EOD Denomination Counter:** Enter note counts (`5000×15`, `1000×13`); any shortage is automatically debited to the salesman's Staff Shortage Ledger.
2. Build **Customer & Supplier Khata** with aging buckets (`0–15`, `16–30`, `31–60`, `90+ days`) and 1-click WhatsApp PDF statement sharing.
3. Build **Post-Dated Cheque (PDC) Vault** with **1-Click Cheque Bounce Reversal & Warehouse Gate-Stop Freeze (`EC-11`)**.
4. Build **Automated Financial Reports** (Trial Balance, Profit & Loss, Balance Sheet, Inventory Valuation, and Returnable Empty Crates/Bottles Ledger).

---

### STEP 8 (Phase 5 — Shippable MVP #2): Mobile Order Taker (`Screen M-01`), Van Sales, Soft-Lock Override (`Screen D-02`) & Driver e-POD (`Screen M-03`)
1. Build **Screen `M-01` (Offline Field Order Taker & Van Sales App)** in `apps/mobile`:
   * Morning offline sync of today's Beat Plan (`PJP`), shop Khata balances, and live stock batches.
   * GPS Check-In & Geofence validation + Mandatory Non-Productive Call reason logging.
   * Rapid single-screen Order Grid with live scheme upsell banners, Floor-Protected Bargaining, On-Spot Collection logging (triggering instant WhatsApp Provisional Receipt), and Bluetooth Thermal Printing for Van Sales.
2. Build **Screen `D-02` (Omnichannel Order Desk & Soft-Lock Priority Override)**:
   * Places an instant SQL Soft-Lock (`soft_lock_expires_at = NOW() + 4 hours`) on stock when field/online orders arrive.
   * Includes the **POS Priority Override Modal** so a Manager can reallocate unbilled soft-locked stock to an urgent walk-in cash customer at the POS counter.
   * Generates the **Consolidated Route Load Sheet & Master FEFO Pick List (`Layout P-02`)**.
3. Build **Screen `M-03` (Driver Delivery e-POD App)**:
   * Turn-by-turn route sequence, **Customer OTP / Digital Signature e-POD**, Spot Partial Delivery / Rejection adjustment, and Returnable Empty Crates collection prompt.

---

### STEP 9 (Phase 6): B2B/B2C Self-Service Storefront (`Screen M-02` / `W-02`), Multi-Store QR Switcher & Connected Network
1. Build **Screen `M-02` (Customer & Retailer Self-Service App)** and **Screen `W-02` (Web Bulk Matrix Order Pad)**:
   * **Multi-Store QR Switcher (`FR-SAAS-07`):** Retailers scan a Distributor's QR code to connect, and switch between multiple connected Distributors in 1 tap.
   * **Dynamic Persona Pricing:** Logged-in Retailers see `Rs. 85` + Trade Schemes; Wholesalers see `Rs. 78` + Spreadsheet Order Pad; End Users see `Rs. 100 MRP`.
   * **1-Tap Repeat Last Order**, Barcode Scan-to-Cart, Live Truck & OTP Tracking, and Khata Statement view.
2. Build **Connected B2B Tenant Network (`FR-SAAS-06`)**:
   * Partner Invite Code linking `Principal Company <-> Distributor <-> Retailer POS`.
   * Auto-syncs Retailer Purchase Orders into Distributor Sales Orders (`PO <-> SO`) and Distributor Invoices into 1-Click Pre-Filled GRNs (`Invoice <-> GRN`).

---

### STEP 10 (Phase 7): Bidirectional Stock Claims, Company Depot Portal (`Screen W-03`) & Executive BI (`Screen W-04`)
1. Build **Downstream Customer Claims Engine**:
   * **Mode 1 (Instant Spot Settlement):** Up to threshold (`Rs. 2,000`) at POS Counter & Van Sales with barcode scan + photo.
   * **Mode 2 (Warehouse Quarantine Inspection):** RMA Driver Pickup $\rightarrow$ Quarantine Gate-In $\rightarrow$ Anti-Fraud Batch Purchase Check (`EC-09`) + Pro-Rata Scheme Clawback (`EC-01`) $\rightarrow$ Inspector grades items (`Good Restock` vs. `Damaged/Expired Supplier Claimable` vs. `Rejected`) $\rightarrow$ Issues Customer Credit Note or Free Replacement Order.
2. Build **Upstream Supplier Claim Dossier (`Layout P-03`)**:
   * Pools Market Return Damages/Expiries + Inbound GRN Shortages + Secondary Sales Free Scheme Goods + Price Drop Protection into a 1-Click PDF/Excel/Photo Dossier & Debit Note, and handles partial supplier disallowances (`EC-10`).
3. Build **Screen `W-03` (Principal Company Depot & Collaboration Portal)**:
   * Live view of `COMPANY_DEPOT_CONSIGNMENT` stock inside the Distributor's warehouse, **Mode A (Issue 3PL C&F Dispatch Instruction with auto-accrued storage/handling/delivery commission)**, **Mode B (Consignment-to-Purchase conversion tracking)**, and online Supplier Claim approval.
4. Build **Screen `W-04` (Executive BI Command Center)**:
   * Order-to-Delivery Fill Rate, Near-Expiry Financial Exposure (180/90/60/30 days), Fast/Slow/Dead Stock, Route Profitability, Dormant Customer Churn Alerts, and Salesman Target vs. Commission Tracker.

---

### STEP 11: Public App Download Center (`/download` Page + GitHub Releases + Play Store)
1. **Build `apps/web/src/app/(public)/download/page.tsx`:**
   * Displays your branded **App Download Hub** with 3 clear cards and scannable QR codes:
     1. **Desktop Counter POS (`Windows .EXE` / `macOS .DMG`):** Direct 1-click download button linked to your latest **GitHub Release** (`~8 MB` installer).
     2. **Mobile Super-App (`Android .APK` + `Google Play Store`):** Direct `.apk` download button (hosted free on GitHub Releases) + official **"Get it on Google Play"** badge.
     3. **Web / iOS Instant App (`PWA`):** 1-tap "Add to Home Screen" install for iPhones, iPads, and browsers.
2. **Automated GitHub Action Build Pipeline (`.github/workflows/release.yml`):**
   * Whenever you push a release tag (e.g., `v1.0.0`), GitHub Actions automatically builds the `Tauri v2` Windows `.exe` and `Expo` Android `.apk` and publishes them to **GitHub Releases** for `$0`.

---

### STEP 12: Day-1 `$0.00` Free Launch Checklist (No Credit Card, No Paid Domain)
1. **Create Free Database (2 mins):**
   * Sign up on **Neon.tech** or **Supabase** (Free Tier, no card required) $\rightarrow$ copy `DATABASE_URL` $\rightarrow$ run `npx drizzle-kit push` to create all tables and RLS policies.
2. **Create Free File Storage (2 mins):**
   * Enable **Supabase Storage (1 GB Free)** or **UploadThing (2 GB Free)** for tenant logos and claim photos.
3. **Deploy Web + Backend API on Vercel Free (3 mins):**
   * Connect your GitHub repo to **Vercel (Free Hobby)** $\rightarrow$ paste your `.env` variables $\rightarrow$ deploy to `https://your-dms.vercel.app`.
4. **Create Free Permanent Gateway URL on Cloudflare Workers (3 mins):**
   * Deploy `cloudflare-gateway/worker.ts` to `https://dms-gateway.yourname.workers.dev` (Free `100,000 requests/day`, no card needed).
   * Configure your Desktop `.exe` and Mobile `.apk` to use `https://dms-gateway.yourname.workers.dev` so your installed apps are **100% immune to future server changes**.

---

### STEP 13: 15-Minute Migration to Paid Hosting (After You Have Paying Customers)
When you have 10+ paying distributors and want dedicated high performance:
1. Rent a **`$15–$22/month` VPS** (Hetzner / DigitalOcean, 4 vCPU / 8GB RAM) and run the 1-line install for **Coolify** (free open-source self-hosted cloud platform).
2. Connect your GitHub repo in Coolify and spin up a 1-click PostgreSQL database on the VPS.
3. Migrate live data in 2 commands:
   ```bash
   pg_dump "$FREE_NEON_DATABASE_URL" > backup.sql
   psql "$NEW_VPS_DATABASE_URL" < backup.sql
   ```
4. Update the target URL inside your **Cloudflare Worker (`dms-gateway.yourname.workers.dev`)** (or point your new custom domain) to your new VPS IP.
5. **Done!** Zero code changes, zero downtime, and no customer ever has to reinstall their Desktop POS or Mobile App.
