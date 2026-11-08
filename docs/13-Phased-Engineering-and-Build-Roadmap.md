# 13 — Phased Engineering & Product Build Roadmap

> **Document Status:** Master Execution & Engineering Roadmap  
> **Tech Stack Locked:** Unified TypeScript Monorepo (`Turborepo`) — **Next.js (Web)** + **Tauri v2 (Desktop POS)** + **React Native Expo (Mobile)** + **PostgreSQL / Supabase (Cloud DB & RLS)** + **Local SQLite (Offline Sync)** + **Cloudflare R2 (Media Storage)**  
> **Location:** `C:\Users\moizs\OneDrive\Pictures\Projects\Distribution\New One\docs\13-Phased-Engineering-and-Build-Roadmap.md`

---

## 1. Strategic Build Philosophy: Ship in Usable Vertical Slices

An enterprise system of this scale should **never** be built by writing 100% of the backend for 6 months without any usable screen. Instead, we follow a **7-Phase Milestone Roadmap** where:
* **By the end of Phase 3**, you already have a working, sellable **Multi-Tier Hybrid POS + Inventory + Supplier GRN** system on Web and Desktop!
* **By the end of Phase 4**, you have complete **Roznamcha, Customer/Supplier Khata, Credit Control, and Double-Entry Accounting**.
* **By Phases 5, 6, and 7**, you layer on the **Field Order Taker Mobile App, Van Sales, Driver e-POD, B2B/B2C Self-Service Ordering App, Connected Tenant Network, Company Depot Portal, and Bidirectional Stock Claims**.

```mermaid
flowchart LR
    P1["Phase 1\nMonorepo, Auth &\nWhite-Label Core"] --> P2["Phase 2\nCatalog, Multi-UOM,\nFEFO WMS & GRN"]
    P2 --> P3["Phase 3 (MVP #1)\nHybrid POS (D-01),\nTier Pricing & Schemes"]
    P3 --> P4["Phase 4\nRoznamcha, Khata,\nCredit Gate & GL"]
    P4 --> P5["Phase 5 (MVP #2)\nOrder Taker, Van Sales\n& Driver e-POD App"]
    P5 --> P6["Phase 6\nB2B/B2C Storefront,\nQR Switcher & Network"]
    P6 --> P7["Phase 7 (Full Suite)\nBidirectional Claims,\nCompany Depot & BI"]
```

---

## 2. Target Monorepo Directory Structure (`Turborepo` — "Brain vs. Body" Clean Separation)

To prevent Web, Desktop, and Android code from ever getting mixed up:
* **`packages/` (Zone 1 — The Shared Brain):** Pure TypeScript business math (`@dms/core-engine`) and database schemas (`@dms/database`). Written **once** and imported in 1 line by Web, Desktop, and Android.
* **`apps/web` (Web + Desktop POS Screens):** Contains all Web and Desktop POS UI (`D-01` to `D-04`, `W-01` to `W-04`), `/download` Hub, and `/api/*` backend routes.
* **`apps/desktop` (`Tauri v2`):** Wraps `apps/web` into an `~8 MB` Windows `.exe` (`~40 MB RAM`) with **zero duplicate UI screens**.
* **`apps/mobile` (`React Native Expo`):** Isolated folder for Android/iOS screens (`M-01` to `M-03`), tested via **Expo Go** QR code (**zero Android Studio needed on PC**) and compiled to `.apk` in the cloud.

```text
distribution-pos-saas/
├── apps/
│   ├── web/                        # Next.js Full-Stack App (ERP Admin, Web POS, B2B/B2C Store, Depot Portal, /download Hub & /api/* Sync Backend)
│   ├── desktop/                    # Tauri v2 App (Windows/Mac Offline-First POS & Silent Thermal/A4 Printing; distributed via Web/GitHub Releases)
│   └── mobile/                     # React Native (Expo) App (Order Taker, Van Sales, Driver e-POD, Customer App; distributed via Web/GitHub/Play Store)
├── packages/
│   ├── core-engine/                # Pure TypeScript Business Logic (Used by Web, Desktop, Mobile & API!)
│   │   ├── src/pricing/            # Tier pricing (Rs.100/85/78), Quantity slabs & Floor Price bargaining guard
│   │   ├── src/schemes/            # Trade scheme engine (12+1 Free, Mix & Match, Pro-rata claim clawback)
│   │   ├── src/uom/                # Compound UOM math (Pallet <-> Carton <-> Box <-> Piece & auto carton-break)
│   │   ├── src/inventory/          # Strict FEFO batch selector, SQL Soft-lock timer & Company Depot bucket rules
│   │   └── src/accounting/         # Roznamcha-to-Double-Entry GL Journal generator & 4-Factor Credit Gate
│   ├── database/                   # PostgreSQL Schema (Drizzle ORM), RLS Policies & SQLite Offline Schema
│   ├── ui/                         # Shared UI Design System, POS Grid, Thermal/A4 Print Templates (P-01 to P-03)
│   └── config/                     # Shared TypeScript, ESLint & Tailwind configurations
├── docs/                           # Complete Requirement & Architecture Specifications (Documents 00 to 14)
├── package.json
└── turbo.json
```

---

## 3. Detailed Phase-by-Phase Execution Plan

---

### Phase 1: Foundation, Monorepo Scaffolding & White-Label Multi-Tenancy
**Goal:** Set up the project workspace, database foundation, tenant isolation, and custom branding engine.

#### Deliverables:
1. **Monorepo & Tooling Setup:**
   * Initialize `Turborepo` with `packages/core-engine`, `packages/database`, `packages/ui`, and `apps/web`.
2. **Database & Row-Level Security (RLS) Core (Domain 1):**
   * Implement tables: `tenant`, `tenant_brand_config`, `tenant_branch`, `brand_division`, `global_user_identity`, and `tenant_user_membership`.
   * Enforce PostgreSQL RLS policies by `tenant_id`.
3. **White-Label Onboarding & Rule Studio (`Screen W-01`):**
   * Tenant registration flow with **Company Name, Logo upload (Cloudflare R2), Brand Color theme, Custom Invoice Header/Footer, Industry Preset selector (`FMCG/Pharma`, `Electronics/IMEI`, `Apparel/Matrix`, `General Wholesale`)**, and workflow rule toggles.
4. **Role-Based Access Control (RBAC):**
   * Permission guards for all 13 personas (Owner, Admin, POS Cashier, Order Taker, Van Salesman, Driver, Warehouse Manager, Claims Officer, Retailer Buyer, End-User Buyer, Supplier Rep).

* **Phase 1 Verification Milestone:** A new distributor or store can sign up, upload their logo, choose their industry preset, create branches/staff logins, and see the entire dashboard branded in their company identity.

---

### Phase 2: Product Catalog, Multi-UOM, Multi-Tier Pricing, Supplier GRN & WMS
**Goal:** Build the core product, pricing, procurement, and warehouse inventory engine (Domains 2, 3, and 4).

#### Deliverables:
1. **Shared UOM & Multi-Tier Pricing Engine (`@dms/core-engine`):**
   * Compound unit converter (`Pallet -> Carton -> Inner Box -> Piece`) with automatic carton-breaking logic (`EC-06`).
   * Multi-Tier Pricing resolver (`Wholesaler Rs. 78`, `Business Retailer Rs. 85`, `VIP Member Rs. 95`, `End User MRP Rs. 100`) + Quantity Slab auto-pricing (`EC-03`) + **Floor-Protected Bargaining validator (`FR-PRC-03`)**.
2. **Product & Supplier Master UI:**
   * Create/Import products with multiple UOM barcodes, batch/expiry flags, IMEI/serial flags, and linked returnable empty containers (crates/bottles).
3. **Procurement & Blind GRN Console (`Screen D-03`):**
   * Purchase Order (PO) creation and approval.
   * **Blind Receiving & GRN:** Enter/scan physical good qty, shortage qty, and transit-damaged qty with photo upload and **Landed Cost allocation** (freight + labor).
4. **Multi-Warehouse Inventory & Dual-Ownership Buckets ("Store for Company"):**
   * Batch & Expiry ledger with strict **FEFO** sorting.
   * Segregated stock buckets: `SALEABLE`, `SOFT_LOCKED_RESERVED`, `QUARANTINE_INSPECTION`, `DAMAGED_SUPPLIER_CLAIM`, and **` ownership_type` (`DISTRIBUTOR_OWN` vs. `COMPANY_DEPOT_CONSIGNMENT`)**.

* **Phase 2 Verification Milestone:** Warehouse can receive a 100-carton supplier shipment (or a Company Depot consignment shipment), allocate freight to landed cost, break cartons into pieces automatically, and view live batch/expiry stock across bins.

---

### Phase 3: Hybrid Counter POS (Desktop + Web), Trade Schemes & Offline Printing *(First Commercial MVP!)*
**Goal:** Deliver the high-speed Counter POS & Wholesale Billing Terminal (`Screen D-01`) working both on Web and as an offline-capable Windows/Mac Desktop App (`Tauri v2`).

#### Deliverables:
1. **Trade Schemes Engine (`@dms/core-engine`):**
   * Automated calculation of `Buy X Get Y Free (12+1)`, Percentage/Value Slabs, Mix & Match bundles, and Supplier-Funded vs. Distributor-Funded scheme tagging (`FR-SCH-01` to `FR-SCH-04`).
2. **Hybrid Counter POS Terminal (`Screen D-01`):**
   * 100% keyboard-driven billing (`F1` New Bill, `F2` Customer Select, `F3` Hold/Park Bill, `F4` Spot Return/Exchange, `F8` Split Tender, `F9/F10` Instant Print).
   * Instant **Buyer Tier Switcher** (`End User Rs. 100` $\leftrightarrow$ `Retailer Rs. 85` $\leftrightarrow$ `Wholesaler Rs. 78`).
   * **Floor-Protected Bargaining** input with Manager Override PIN modal.
   * **Multi-Batch / Multi-MRP Auto-Split (`EC-02`)** when an order spans two batches with different rates.
3. **Desktop App (`apps/desktop` via Tauri v2 + Local SQLite) & Public App Download Hub (`/download`):**
   * Local SQLite caching of catalog, batches, schemes, and customers for 0ms offline counter billing.
   * Direct silent printing for **80mm/58mm Thermal Receipts (`Layout P-01`)** and **A4/Half-Page Wholesale Tax Invoices**.
   * **Public Download Hub (`/download` on Web + GitHub Releases + Play Store links):** Anyone can download the Desktop `.exe` installer or Mobile `.apk` directly from the website, GitHub Releases, or Google Play Store, with built-in auto-update checks.
4. **POS Cashier Shift Management:**
   * Shift Opening Float, Blind Cash Count at Shift Close, and X-Report / Z-Report generation.

* **Phase 3 Verification Milestone (Shippable Product #1):** A Wholesale-cum-Retail Mart or Distributor Counter can install the Desktop/Web POS, scan barcodes, bill walk-in End Users at Rs. 100 and Retailers at Rs. 85, apply `12+1` free schemes automatically, print thermal receipts silently, and work even when internet is disconnected!

---

### Phase 4: Customer 360, Simple Roznamcha/Khata, Credit Control & Double-Entry Accounting
**Goal:** Complete the financial backbone (`Screen D-04`) so businesses can manage Udhaar/Credit, Salesman Cash Handovers, Post-Dated Cheques, and automated accounting (Domain 7).

#### Deliverables:
1. **Customer 360 & 4-Factor Credit Control Gate (`FR-FIN-01`):**
   * Enforce Credit Limit, Max Aging Days, Max Open Unpaid Bills, and Cheque Bounce Lock—with 1-Tap Manager Override workflow (`FR-FIN-02`).
2. **Daily Roznamcha (Daybook) & Customer/Supplier Khata (`Screen D-04`):**
   * Zero-jargon Cash-In / Cash-Out Roznamcha screen.
   * Bill-by-bill FIFO receipt allocation, Customer Khata statements (with 1-click WhatsApp PDF share), and Supplier AP Khata.
3. **Cashier EOD Salesman/Driver Handover & PDC Cheque Vault:**
   * Currency denomination counter, automatic posting of cash shortages to Staff Ledger, and **Post-Dated Cheque (PDC) Vault** with automated **Cheque Bounce Reversal & Dispatch Freeze (`EC-11`)**.
4. **Automated Double-Entry GL Engine (`@dms/core-engine`):**
   * Background posting of every POS bill, GRN, collection, expense voucher, and credit note into `chart_of_account`, `journal_entry`, and `journal_line`—generating live **Trial Balance, Profit & Loss, and Balance Sheet**.
5. **Returnable Packaging & Empties Ledger (`FR-AST-01`):**
   * Track Plastic Crates, Glass Bottles, and Cylinders issued vs. returned per customer.

* **Phase 4 Verification Milestone:** Every sale, collection, cheque bounce, and expense updates the simple Roznamcha and Party Khata immediately while producing a 100% balanced Trial Balance and Profit & Loss report automatically.

---

### Phase 5: Mobile Super-App Part 1 — Field Order Taker (SFA), Van Sales & Delivery Driver (e-POD)
**Goal:** Launch the offline-first Mobile App (`apps/mobile`) for field sales reps, van salesmen, and delivery drivers, connected to the Warehouse Dispatch Desk (`Screen D-02`).

#### Deliverables:
1. **Order Taker Field App (`Screen M-01` — Offline-First):**
   * Daily Beat/Route schedule (`PJP`), GPS Check-In & Geofence validation, Mandatory Non-Productive Call reason logging.
   * **Single-Screen Rapid Order Grid** with live scheme upsell prompts (*"Add 2 packs to get 1 Free!"*), Floor-Protected Bargaining, and On-Spot Collection logging (sending instant WhatsApp/SMS Provisional Receipt).
2. **Omnichannel Order Desk, Soft-Lock Reservation & POS Priority Override (`Screen D-02`):**
   * Soft-lock stock upon field order creation + Manager Priority Override modal when walk-in POS counter needs soft-locked stock (`EC-05`).
   * **Consolidated Route Load Sheet & Warehouse Pick List (`Layout P-02`)**.
3. **Van Sales Mode (`FR-VAN-01` to `FR-VAN-03`):**
   * Morning Van Load issue, spot mobile invoicing from Van Virtual Warehouse, **Bluetooth 80mm/58mm Thermal Printing**, and EOD Van Stock + Cash reconciliation.
4. **Delivery Driver e-POD App (`Screen M-03`):**
   * Route delivery sequence, **Customer OTP / Digital Signature e-POD**, Spot Partial Delivery / Rejection handling, and Empty Crates collection prompt.

* **Phase 5 Verification Milestone (Shippable Product #2):** Order Takers can go into the market offline, book 40 shop orders on their beat, sync to the warehouse; the warehouse prints one Consolidated Load Sheet for the truck; and the Driver delivers with OTP verification and reconciles cash with the Cashier at EOD.

---

### Phase 6: Customer & Retailer Self-Service Storefront (B2B + B2C), Multi-Store QR Switcher & Connected Network
**Goal:** Empower Retailers, Wholesalers, and End Users to order directly from Mobile and Web, and enable B2B Tenant-to-Tenant auto-sync.

#### Deliverables:
1. **Customer & Retailer Mobile/Web Storefront (`Screen M-02` & `Screen W-02`):**
   * **Multi-Store QR Switcher (`FR-SAAS-07`):** Scan a Distributor/Store's QR code to load their branded store; Retailers buying from multiple Distributors can switch between all of them in 1 tap.
   * **Dynamic Persona Catalog:** Shows **Rs. 85 + Carton Rates + Trade Schemes** to logged-in Business Retailers, **Rs. 78 + Spreadsheet Matrix Pad** to Wholesalers, and **Rs. 100 MRP + Loyalty Points** to End Users.
   * **1-Tap Repeat Order**, Barcode Scan-to-Cart, Live Delivery Driver & OTP Tracking, and Digital Khata Statement & Online Payment upload.
2. **Connected B2B Tenant Network (`FR-SAAS-06`):**
   * Partner Connection Invite system linking `Company Tenant <-> Distributor Tenant <-> Retailer POS Tenant`.
   * Automatic `Purchase Order -> Sales Order` and `Sales Invoice -> Pre-Filled 1-Click GRN` synchronization across linked tenants.

* **Phase 6 Verification Milestone:** A Retailer can scan a Distributor's QR code, see their exact Rs. 85 trade prices and schemes, place an order at 11:00 PM, and track the delivery truck the next morning—or send a PO directly from their own POS account into the Distributor's Order Desk.

---

### Phase 7: Bidirectional Stock Claims, Principal Company Depot Portal & Executive BI
**Goal:** Complete the enterprise suite with automated Downstream & Upstream Stock Claims (Domain 6), the Principal Company Collaboration Portal (`Screen W-03`), and Executive BI Analytics (`Screen W-04`).

#### Deliverables:
1. **Downstream Customer Claims & Returns (`Screen M-02B`, `M-01`, `D-01`):**
   * **Dual-Mode Settlement (`FR-CLM-CUS-09`):** Instant on-the-spot exchange/bill deduction at POS Counter & Van Sales (within threshold + mandatory photo) vs. **RMA Driver Pickup + Warehouse Quarantine Inspection** for Order Taker & high-value claims.
   * **Anti-Fraud Batch Ownership Validator (`EC-09`)** (blocking claims for batches never bought from this distributor) and **Pro-Rata Scheme Clawback Calculator (`EC-01`)**.
   * Automated Customer Credit Note (CN) or Free Replacement Order generation.
2. **Upstream Supplier Claim Recovery Engine (`Layout P-03`):**
   * Automatically pools **Market Return Damages/Expiries**, **Inbound GRN Shortages**, **Secondary Sales Free Scheme Goods**, and **Price Drop Protection** into a 1-Click **Supplier Claim Dossier** (PDF + Excel + Evidence Photos + On-Site Destruction Certificate) and reconciles Supplier approvals/disallowances (`EC-10`) in the AP Khata.
3. **Principal Company Collaboration & Depot Portal (`Screen W-03`):**
   * Dedicated login for partnering Manufacturers/Companies to view live **`COMPANY_DEPOT_CONSIGNMENT`** stock inside the Distributor's warehouse, issue **Mode A C&F Dispatch Instructions** (auto-calculating storage, handling, and delivery commission for the Distributor), track **Mode B Consignment-to-Purchase Conversions**, and approve Supplier Claim Dossiers online.
4. **Sales Targets, Commissions & Executive BI Command Center (`Screen W-04`):**
   * Order Taker Target vs. Achievement tracker & automated commission ledger.
   * Executive dashboards: Order-to-Delivery Fill Rate, Near-Expiry Financial Exposure, Fast/Slow/Dead Stock, Route Profitability, Dormant Customer Churn Alerts, and Claim Recovery Aging.

---

## 4. Summary Checklist: Ready to Start Phase 1?

With Documents `00` through `13` complete in `docs/`, your project now has:
* [x] Complete Business & Functional Requirements (`01`–`06`)
* [x] Master Logical Data Model & ERDs (`07`)
* [x] Screen-by-Screen Wireframes for Desktop, Mobile & Web (`08`)
* [x] User Stories & Acceptance Criteria (`09`)
* [x] 50+ Real-World Edge-Case Rules (`10`)
* [x] Daily SOP Playbooks, Print Layouts & Notification Templates (`11`)
* [x] Unified TypeScript Tech Stack & $0-to-Enterprise Hosting Plan (`12`)
* [x] 7-Phase Engineering & Product Build Roadmap (`13`)
