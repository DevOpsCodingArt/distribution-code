# 09 — End-to-End User Stories & Acceptance Criteria

> **Document Status:** Initial Research & Functional Specification  
> **Scope:** Role-by-Role User Stories (`As a... I want to... So that...`) and Verifiable Acceptance Criteria (`Given / When / Then`) across all Epics

---

## Epic 1: White-Label SaaS, Connected B2B Network & Multi-Store Customer Switcher

### `US-101` — White-Label Tenant Branding & Industry Setup
* **Story:** *As a* **Subscribing Business Owner (Company, Distributor, or Retail Mart)**, *I want to* configure my own Company Name, Logo, Brand Colors, Custom Domain, Invoice Layouts, and Industry Preset (`FMCG/Pharma`, `Electronics/IMEI`, `Apparel/Matrix`, or `General Wholesale`), *so that* my staff, retailers, and end users experience the platform as my own company's software.
* **Acceptance Criteria:**
  * **Given** a new tenant completes onboarding and uploads their logo and selects the `FMCG/Pharma` preset,
  * **When** any user logs in on Desktop, Mobile, or Web, or prints a Thermal POS receipt or A4 Tax Invoice,
  * **Then** the tenant's logo, company name, and tax registration appear on all screens and printouts, and Batch/Expiry/FEFO fields are automatically activated across inventory and billing.

### `US-102` — Connected B2B Tenant Network (`PO <-> SO` and `Invoice <-> GRN` Auto-Sync)
* **Story:** *As a* **Retailer or Distributor using the SaaS**, *I want to* link my account with my upstream Supplier/Distributor who also uses the SaaS via a Partner Connection Code, *so that* my Purchase Orders automatically become Sales Orders in their system and their dispatches pre-fill my Goods Receipt Note (GRN).
* **Acceptance Criteria:**
  * **Given** Retailer Tenant `B` is linked to Distributor Tenant `A` via an active `TenantNetworkLink`,
  * **When** Retailer `B` approves Purchase Order `#PO-105` for 10 Cartons of Cooking Oil,
  * **Then** Distributor `A` immediately sees incoming Sales Order `#SO-9043` in their Order Desk (`Screen D-02`) without manual re-entry,
  * **And when** Distributor `A` dispatches and invoices `#SO-9043` with Batch `#B21 (Exp: 11/2027)`, Retailer `B` receives a 1-Click Pre-Filled GRN containing the exact batch, expiry, and item prices.

### `US-103` — Multi-Store Switcher for Retailers & End Users
* **Story:** *As a* **Business Retailer who buys from 3 different Distributors**, *I want to* scan each Distributor's QR code once and switch between all 3 Distributors inside a single Mobile/Web app, *so that* I can order stock, view my Khata ledger, and raise claims with each Distributor without installing separate apps.
* **Acceptance Criteria:**
  * **Given** a Retailer is connected to `ABC Distribution` and `Metro Beverages`,
  * **When** the Retailer taps the Store Switcher dropdown (`Screen M-02A`) and selects `Metro Beverages`,
  * **Then** the app header, product catalog, active trade schemes, and Khata credit balance immediately switch to the Retailer's account with `Metro Beverages`.

---

## Epic 2: Supplier Procurement, Blind GRN & Company Depot ("Store for Company")

### `US-201` — Blind Receiving & Auto-Triggered Upstream Supplier Claim at GRN
* **Story:** *As a* **Warehouse Manager**, *I want* my receiving staff to count incoming supplier shipments blindly on the Mobile App and log any missing or crushed cartons with photos, *so that* only good stock enters saleable inventory and a Supplier Claim is created automatically.
* **Acceptance Criteria:**
  * **Given** a Supplier bills 100 Cartons on Invoice `#INV-550`,
  * **When** the warehouse receiver scans and counts 97 Good Cartons, 1 Missing Carton (Shortage), and 2 Crushed Cartons (Transit Damage) with mandatory photos,
  * **Then** `97 Cartons` move to the `SALEABLE` bucket, `2 Cartons` move to the `DAMAGED_SUPPLIER_CLAIM` bucket, and a Draft Upstream Supplier Claim for `3 Cartons` is auto-created.

### `US-202` — Dual-Mode Company Depot / Consignment Hub ("Store for Company")
* **Story:** *As a* **Distributor hosting stock for a Principal Company**, *I want to* store the Company's stock in a segregated `Company-Owned Depot Bucket` inside my warehouse and either dispatch it to nearby buyers on the Company's instructions (**Mode A**) or convert portions of it into my own purchased stock (**Mode B**), *so that* the Company can serve nearby markets faster while I earn storage/handling commissions or instant replenishment.
* **Acceptance Criteria:**
  * **Given** 500 Cartons are received under `Mode 2: Company Depot Storage`,
  * **When** the Principal Company issues a C&F Dispatch Instruction (`Mode A`) for 100 Cartons to a nearby buyer,
  * **Then** 100 Cartons are deducted from the `COMPANY_DEPOT_CONSIGNMENT` bucket (leaving Distributor Own Stock untouched) and the agreed handling/dispatch commission is accrued to the Distributor's service ledger.
  * **And when** the Distributor executes an internal conversion (`Mode B`) of 50 Cartons for its own sales,
  * **Then** 50 Cartons move from `COMPANY_DEPOT_CONSIGNMENT` to `DISTRIBUTOR_OWN` saleable stock, and an automatic Purchase Invoice payable to the Company is generated.

---

## Epic 3: Multi-Tier Pricing (`Rs. 100 / Rs. 85 / Rs. 78`), Floor Bargaining & POS

### `US-301` — Automatic Buyer-Tier Pricing Across Counter POS, App & Order Taker
* **Story:** *As a* **Hybrid Wholesale + Retail Business**, *I want* the system to automatically charge `Rs. 100` to End Users, `Rs. 85` to Business Retailers, and `Rs. 78` to Wholesalers for the same product across Counter POS, Mobile/Web, and Order Takers, *so that* every buyer segment gets their right price without manual calculation errors.
* **Acceptance Criteria:**
  * **Given** SKU `Cooking Oil 1L` has configured rates: `End-User = Rs. 100`, `Retailer = Rs. 85`, `Wholesaler = Rs. 78`,
  * **When** an End User browses the app or walks up to the POS counter anonymously, the price is `Rs. 100` (and Retailer/Wholesaler prices are completely hidden),
  * **And when** a verified Retailer logs into the app or is selected at the POS counter, the price automatically updates to `Rs. 85` and unlocks B2B Trade Schemes.

### `US-302` — Floor-Protected Bargaining at POS & Field Order Taker
* **Story:** *As a* **POS Cashier or Field Order Taker**, *I want to* give a small spot discount during customer negotiation down to the product's configured `Minimum Selling Price (Floor)`, *so that* I can close deals quickly without ever selling at a loss.
* **Acceptance Criteria:**
  * **Given** a product's Retailer Price is `Rs. 450` and its `Minimum Selling Floor Price` is `Rs. 435`,
  * **When** the Cashier or Order Taker changes the price to `Rs. 440`, the system accepts the change and records a `Rs. 10` bargained discount,
  * **But when** they attempt to enter `Rs. 430` (below `Rs. 435`), the system blocks the line item until a Manager enters their Override PIN or approves via push notification.

---

## Epic 4: Smart Soft-Lock Stock Reservation & POS Priority Override

### `US-401` — Resolving Stock Contention Between Field Orders & Walk-In POS Counter
* **Story:** *As an* **Operations / POS Manager**, *I want* field and online orders to immediately soft-lock stock so we don't oversell, while retaining the ability to override an unbilled soft-lock if an urgent walk-in cash customer at the POS counter buys the last units, *so that* we never lose guaranteed counter cash sales.
* **Acceptance Criteria:**
  * **Given** 10 Cartons are in stock and an Order Taker books 8 Cartons (`Soft-Locked`), leaving 2 Cartons free,
  * **When** a walk-in POS customer wants 5 Cartons right now,
  * **Then** the POS shows `2 Available + 8 Soft-Locked by Unbilled Orders` and allows the Manager to invoke `Priority Override` for 3 Cartons, fulfilling all 5 Cartons at the POS counter and automatically updating the field order to `5 Cartons Ready + 3 Backordered`.

---

## Epic 5: Bidirectional Stock Claims (Instant Spot vs. Warehouse Inspection)

### `US-501` — Dual-Mode Downstream Customer Claim Settlement
* **Story:** *As a* **Distributor / Store Owner**, *I want* small counter or van-sales returns (up to Rs. 2,000) to be settled on the spot with a barcode scan and photo, while larger or Order-Taker beat claims require Warehouse Quarantine Inspection before issuing a Credit Note, *so that* small returns are fast for customers while large claims are protected against fraud.
* **Acceptance Criteria:**
  * **Given** the tenant's Instant Spot Claim threshold is `Rs. 2,000`,
  * **When** a customer returns 2 damaged packs worth `Rs. 200` at the POS counter or to a Van Salesman with a batch scan and photo, it is deducted immediately from their current bill and moved to `Quarantine`,
  * **When** an Order Taker logs a `Rs. 6,500` expired stock claim on a beat visit, the system creates an `RMA Pickup Task` for the delivery driver, routes the picked-up stock to `Warehouse Quarantine Inspection`, verifies original batch purchase history, and issues a **Credit Note** only after the Claims Inspector approves it.

---

## Epic 6: Simple Roznamcha/Khata UI + Automated Double-Entry Accounting

### `US-601` — Zero-Jargon Roznamcha & EOD Handover with Automatic GL Posting
* **Story:** *As a* **Business Owner or Cashier without formal accounting training**, *I want to* record daily cash handovers, expenses, and customer collections in a simple Roznamcha (Daybook) and Khata view, while the system automatically maintains Double-Entry Journal Entries, Profit & Loss, and Balance Sheet in the background.
* **Acceptance Criteria:**
  * **Given** Driver Kamran hands over `Rs. 88,000` cash against `Rs. 88,500` expected collections (`Rs. 500` short),
  * **When** the Cashier verifies the currency denominations and clicks `Approve Handover` on `Screen D-04`,
  * **Then** the Roznamcha updates Closing Cash by `+Rs. 88,000`, Customer Khata balances decrease by `Rs. 88,500`, Kamran's Staff Shortage Ledger increases by `Rs. 500`, and a balanced Double-Entry Journal (`Dr Cash 88,000, Dr Staff Receivable 500 -> Cr Accounts Receivable 88,500`) is posted automatically.
