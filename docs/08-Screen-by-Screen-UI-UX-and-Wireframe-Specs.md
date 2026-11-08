# 08 — Screen-by-Screen UI/UX & Wireframe Specifications (Desktop, Mobile, Web)

> **Document Status:** Initial Research & Functional UI/UX Specification  
> **Scope:** Complete Screen Inventory, ASCII Wireframes, Keyboard Shortcuts, Field Rules, and Role Visibility across **Desktop**, **Mobile**, and **Web**

---

## 1. Cross-Platform Screen Inventory Overview

| Screen ID | Screen Name | Primary Platform | Primary User Roles |
| :--- | :--- | :--- | :--- |
| **D-01** | Hybrid Counter POS & Rapid Wholesale Billing Terminal | Desktop (Primary), Web | POS Cashier, Counter Billing Operator |
| **D-02** | Omnichannel Order Desk & Soft-Lock Priority Override Console | Desktop, Web | Operations Manager, Warehouse Dispatcher |
| **D-03** | Blind GRN, Landed Cost & Company Depot ("Store for Company") Console | Desktop, Web, Mobile | Warehouse Manager, Procurement Officer |
| **D-04** | Daily Roznamcha (Daybook), Party Khata & EOD Cashier Handover | Desktop, Web | Cashier, Finance Officer, Business Owner |
| **M-01** | Field Order Taker (SFA) & Van Sales Super-App | Mobile (Offline-First) | Order Taker, Van Salesman |
| **M-02** | Customer & Retailer Self-Service App (with Multi-Store Switcher) | Mobile, Web | Business Retailer (B2B), End User (B2C), Wholesaler |
| **M-03** | Delivery Driver (e-POD) & Warehouse Quarantine Inspector App | Mobile | Delivery Driver, Warehouse Picker, Claims Inspector |
| **W-01** | White-Label Branding & Tenant Business Rule Studio | Web | Tenant Owner / Admin |
| **W-02** | B2B Bulk Spreadsheet / Matrix Order Pad | Web, Desktop | Wholesale Buyer, Institutional Buyer, Super-Stockist |
| **W-03** | Principal Company Depot & Claim Collaboration Portal | Web | Supplier / Brand Principal Representative |
| **W-04** | Executive BI Command Center & Live Field Tracking Map | Web, Mobile | Distributor Owner / CEO, Sales Manager |

---

## 2. Desktop Platform Screens (High-Speed Keyboard & Counter Operations)

### 2.1 Screen `D-01`: Hybrid Counter POS & Rapid Wholesale Billing Terminal

Designed for zero-mouse, high-speed counter billing where both **Walk-In End Users (buying at Rs. 100)** and **Registered Business Retailers/Wholesalers (buying at Rs. 85 / Rs. 78)** are served from the same terminal.

#### Wireframe Layout (`D-01`)
```text
+----------------------------------------------------------------------------------------------------------+
| [LOGO: ABC DISTRIBUTION & MART]   Branch: Main Store | Shift: #104 (Cashier: Ali) | [ONLINE - SYNCED]    |
+----------------------------------------------------------------------------------------------------------+
| [F1: New Bill] [F2: Select Customer] [F3: Hold Bills (2)] [F4: Instant Return] [F6: Price Check]         |
+----------------------------------------------------------------------------------------------------------+
| CUSTOMER BAR: [Phone/Code: 0300-1234567 ] -> "Al-Madina General Store"                                   |
| BUYER TIER:   ( ) End-User [MRP]   (*) Business Retailer [Tier 2]   ( ) Wholesaler [Tier 1]              |
| CREDIT STATUS: Limit: Rs. 50,000 | Used: Rs. 18,000 | Available: Rs. 32,000 | Overdue Bills: 0 (GREEN)   |
+----------------------------------------------------------------------------------------------------------+
| SCAN BARCODE / SEARCH SKU: [ 8961000123456                  ]  UOM: [Carton/Pack/Pc]  QTY: [ 2 Ctns + 4 ]|
+----------------------------------------------------------------------------------------------------------+
| # | Item Name & Batch (FEFO)     | UOM        | Qty    | Tier Rate | Bargain/Net | Free/Schm | Line Total|
|---|------------------------------|------------|--------|-----------|-------------|-----------|-----------|
| 1 | Cooking Oil 1L (B#09 Exp:12/27)| Ctn (12Pc) | 2 Ctn  | Rs. 85/Pc | Rs. 85.00   | +2 Pc Free| Rs. 2,040 |
| 2 | Tea Pack 450g (B#14 Exp:09/27) | Piece      | 10 Pc  | Rs. 450   | Rs. 440.00* | -         | Rs. 4,400 |
|   |   └─ *Bargain Guard: Floor Price is Rs. 435.00 (Approved within Cashier Limit)                       |
| 3 | Dishwash Bar (B#02 Exp:06/27)  | Dozen (12) | 1 Doz  | Rs. 30/Pc | Rs. 30.00   | 5% Slab   | Rs.   342 |
+----------------------------------------------------------------------------------------------------------+
| APPLIED SCHEMES: [v] Cooking Oil: Buy 12 Pc Get 1 Pc Free (2 Free Pieces Auto-Added from Supplier Pool)  |
| RETURNABLE EMPTIES: [ ] Plastic Crates Issued: 0   |   Empty Crates Returned Today: 0                    |
+----------------------------------------------------------------------------------------------------------+
| GROSS TOTAL:       Rs. 6,960.00  |  PAYMENT MODE (F8 - Split Tender Allowed):                            |
| SCHEME SAVINGS:  - Rs.   178.00  |  [ Cash Paid:       Rs. 4,000 ]  [ Bank QR / Card: Rs. 1,000 ]        |
| SPOT CLAIM DED.: - Rs.   200.00  |  [ Post to Credit:  Rs. 1,850 ]  [ Change Back:    Rs.     0 ]        |
| TAX (GST/VAT):   + Rs.   268.00  |-----------------------------------------------------------------------|
| NET PAYABLE:       Rs. 6,850.00  |  [F9: Save & A4 Print]   [F10: Save & Thermal Print]   [ESC: Clear]   |
+----------------------------------------------------------------------------------------------------------+
```

#### Functional & UX Rules for `D-01`
1. **Instant Buyer-Tier Repricing:**
   * For an anonymous walk-in customer, `BUYER TIER` defaults to **`End-User [MRP]`** (e.g., Cooking Oil shows `Rs. 100/Pc`).
   * The moment the cashier enters/scans a registered Retailer ("Al-Madina General Store"), every line item automatically reprices to **`Business Retailer [Tier 2]`** (`Rs. 85/Pc`) and evaluates B2B Trade Schemes (`12+1 Free`).
2. **Floor-Protected Bargaining (`FR-PRC-03`):**
   * On Line 2, the cashier adjusted the rate from `Rs. 450` to `Rs. 440`. Because `Rs. 440 >= Floor Price (Rs. 435)`, it is accepted immediately.
   * If the cashier types `Rs. 430` (below floor), a red modal pops up: `"Price Rs. 430 is below Minimum Floor (Rs. 435). Enter Manager Override PIN or Send 1-Tap Push Request to Manager."`
3. **Customer-Facing Pole / Secondary Screen Privacy:**
   * When `End-User [MRP]` is active, the customer screen never displays wholesale/retailer rates, landed costs, or floor prices.
4. **Spot Claim / Return Deduction (`F4`):**
   * Pressing `F4` lets the cashier scan a damaged/expired item or old POS receipt and deduct up to the configured spot threshold (e.g., `Rs. 200.00`) right on the current bill while placing the returned item into the `POS Quarantine Bucket`.

---

### 2.2 Screen `D-02`: Omnichannel Order Desk & Soft-Lock Priority Override Console

Consolidates orders arriving from **Field Order Takers**, **B2B Retailer Portal**, **B2C End-User App**, and **Connected Network Tenant POs**, and manages stock allocation conflicts.

#### Wireframe Layout (`D-02`)
```text
+----------------------------------------------------------------------------------------------------------+
| OMNICHANNEL ORDER DESK & DISPATCH CONSOLIDATION                  Filter: [Today] [Route: All] [Ch: All]  |
+----------------------------------------------------------------------------------------------------------+
| Order # | Channel         | Customer / Tier        | Beat / Route | Value     | Stock Lock | Credit Gate |
|---------|-----------------|------------------------|--------------|-----------|------------|-------------|
| SO-9041 | Order Taker App | Bismillah Store (Ret.) | Beat-04 East | Rs.14,200 | SOFT-LOCKED| PASSED      |
| SO-9042 | B2B Mobile App  | City Mart (Wholesaler) | Beat-01 Main | Rs.88,500 | SOFT-LOCKED| HOLD (Limit)|
| SO-9043 | Network PO Sync | Star POS Shop (Linked) | Beat-04 East | Rs.21,000 | SOFT-LOCKED| PASSED      |
| SO-9044 | B2C Consumer Web| Sara Khan (End User)   | Home Deliv.  | Rs. 2,450 | SOFT-LOCKED| PRE-PAID    |
+----------------------------------------------------------------------------------------------------------+
| [Action: Convert Selected to Batch Invoices & Generate Route Load Sheet]   [Action: Override Soft-Lock]  |
+----------------------------------------------------------------------------------------------------------+
| >>> SOFT-LOCK PRIORITY OVERRIDE MODAL (Triggered when Counter POS needs soft-locked stock) <<<           |
| SKU: Premium Cooking Oil 1L | Physical Saleable: 10 Ctns | Soft-Locked by Field Orders: 8 Ctns           |
| Urgent Counter POS Request: 5 Ctns (Needs 3 Ctns from Soft-Locked Pool)                                  |
| Select Field Order to Reallocate From:                                                                   |
| [x] SO-9041 (Bismillah Store - Booked 11:00 AM, Unbilled) -> Reduce from 8 Ctns to 5 Ctns (3 Backordered)|
| [Confirm Priority Override & Release 3 Ctns to POS Counter]                                              |
+----------------------------------------------------------------------------------------------------------+
```

---

### 2.3 Screen `D-03`: Blind GRN, Landed Cost & Company Depot ("Store for Company") Console

Handles incoming stock from suppliers, separating **Direct Distributor Purchases** from **Company-Owned Depot / Consignment Storage**.

#### Wireframe Layout (`D-03`)
```text
+----------------------------------------------------------------------------------------------------------+
| INBOUND GOODS RECEIPT (GRN) & COMPANY DEPOT CONSOLE                                                      |
+----------------------------------------------------------------------------------------------------------+
| Supplier / Principal: [ Unilever / National Foods ]   Linked Network ASN: [ ASN-7782 (Auto-Pre-Filled) ] |
| RECEIPT OWNERSHIP MODE:                                                                                  |
|   (*) Mode 1: Distributor's Own Purchase (Posts to Distributor Stock & Supplier AP Payable)              |
|   ( ) Mode 2: Company Depot / Consignment Storage ("Store for Company" -> Posts to Company-Owned Bucket) |
+----------------------------------------------------------------------------------------------------------+
| SKU Name       | Batch & Expiry | Supplier Billed | Warehouse Blind Count | Shortage | Damaged | Bucket  |
|----------------|----------------|-----------------|-----------------------|----------|---------|---------|
| Oil 1L Carton  | B#21 (11/2027) | 100 Ctns        | 97 Ctns Good          | 1 Ctn    | 2 Ctns  | Saleable|
+----------------------------------------------------------------------------------------------------------+
| AUTO-GENERATED UPSTREAM SUPPLIER CLAIM ALERT:                                                            |
| -> 1 Ctn Shortage + 2 Ctns Transit Damage (Rs. 2,592) auto-added to Draft Supplier Claim #CLM-SUP-049    |
| -> Mandatory Warehouse Evidence Photos Attached: [photo_truck_seal.jpg] [photo_crushed_ctn.jpg]          |
+----------------------------------------------------------------------------------------------------------+
| LANDED COST ALLOCATION: Freight: [Rs. 3,000] + Unloading Labor: [Rs. 1,000] = +Rs. 41.23 per Good Carton |
| [Approve GRN & Print Batch Barcode Labels]                                                               |
+----------------------------------------------------------------------------------------------------------+
```

---

### 2.4 Screen `D-04`: Simple Daily Roznamcha (Daybook), Party Khata & EOD Cashier Handover

Implements **Locked Decision #6**: A crystal-clear Cash-In / Cash-Out Roznamcha and Salesman Handover screen for daily operators that automatically posts Double-Entry Journal Entries under the hood.

#### Wireframe Layout (`D-04`)
```text
+----------------------------------------------------------------------------------------------------------+
| DAILY ROZNAMCHA (CASH & BANK DAYBOOK) & EOD SALESMAN HANDOVER                   Date: [05-Nov-2026]      |
+----------------------------------------------------------------------------------------------------------+
| OPENING CASH IN SAFE: Rs. 50,000  | TOTAL CASH IN: +Rs. 245,000 | CASH OUT: -Rs. 80,000 | CLOSING: 215,000|
+----------------------------------------------------------------------------------------------------------+
| LEFT PANE: CASH IN (RECEIPTS & COLLECTIONS)        | RIGHT PANE: CASH OUT (PAYMENTS & EXPENSES)          |
|----------------------------------------------------|-----------------------------------------------------|
| + Rs. 92,000 | POS Counter Shift #104 Cash Sales   | - Rs. 70,000 | Paid Supplier: National Foods (Bank) |
| + Rs. 88,000 | Beat-04 Driver EOD Handover (Cash)  | - Rs.  4,500 | Delivery Van #2 Diesel (Expense)     |
| + Rs. 65,000 | Van Salesman #1 EOD Settlement      | - Rs.  5,500 | Warehouse Unloading Labor (Petty)    |
+----------------------------------------------------+-----------------------------------------------------+
| >>> SALESMAN / DRIVER EOD CASH HANDOVER VERIFICATION (Driver: Kamran - Beat-04) <<<                      |
| Expected Cash from Delivered Bills: Rs. 88,500  |  Cheques Collected: 2 PDCs (Rs. 45,000 -> To PDC Vault)|
| Physical Currency Count: [5000 x 15 = 75,000] + [1000 x 13 = 13,000] = Rs. 88,000                        |
| Cash Variance: -Rs. 500 SHORT -> [x] Auto-Debit Rs. 500 to Kamran's Staff Advance/Shortage Ledger        |
| (Note: Double-Entry GL Journals for AR, AP, Cash, Bank & Expense Posted Automatically in Background)     |
+----------------------------------------------------------------------------------------------------------+
```

---

## 3. Mobile Application Screens (Field Force, Customers & Warehouse)

### 3.1 Screen `M-01`: Order Taker (SFA) & Van Sales Super-App

```text
+---------------------------------------------+    +---------------------------------------------+
| [M-01A] TODAY'S BEAT: BEAT-04 (EAST MARKET) |    | [M-01B] RAPID ORDER GRID: BISMILLAH STORE   |
| Offline Sync: READY (100% Catalog Cached)   |    | Tier: Business Retailer | Avail Cr: Rs.32k  |
+---------------------------------------------+    +---------------------------------------------+
| Target: Rs.150k | Achieved: Rs.92k (61%)    |    | [Filter: Regular] [Promo Schemes] [Focus]   |
| Earned Commission Today: Rs. 1,380          |    |---------------------------------------------|
|---------------------------------------------|    | 1. Cooking Oil 1L (Stock: 420 Ctn)          |
| 1. [DONE] Madina Mart  (Order: Rs. 18,400)  |    |    Rate: Rs. 85/Pc (Floor: Rs. 82)          |
| 2. [NEXT] Bismillah Store (12m away - GPS OK)|   |    Qty: [ 0 ] Ctn  [ 10 ] Pc                |
|    Due Balance: Rs. 12,000 (1 Bill - 8 Days)|    |    *UPSELL NUDGE: Add +2 Pc to get 1 Pc FREE|
|    [Check-In via GPS]  [Collect]  [Book Ord]|    |---------------------------------------------|
| 3. [PEND] Star Grocery (350m away)          |    | 2. Tea Pack 450g (Stock: 85 Ctn)            |
|---------------------------------------------|    |    Rate: [Rs. 440] (Bargained from Rs. 450) |
| If No Order at Shop, Mandatory Reason:      |    |    Qty: [ 1 ] Ctn  [ 0 ] Pc                 |
| ( ) Shop Closed  ( ) Overstocked ( ) Credit |    |---------------------------------------------|
|---------------------------------------------|    | [Log Damage/Expiry Claim] [Collect Payment] |
| [Van Sales Mode: Issue Spot Thermal Invoice]|    | NET: Rs. 6,130 | [Confirm Order (Soft-Lock)]|
+---------------------------------------------+    +---------------------------------------------+
```

---

### 3.2 Screen `M-02`: Customer & Retailer Self-Service App (with Multi-Store Switcher)

Implements **Locked Decision #7**: One app where a Retailer or End User can scan a QR code to connect to a Distributor/Store, switch between multiple Distributors, and see strictly their own tier prices (`Rs. 85` for Retailer vs. `Rs. 100` for End User).

```text
+---------------------------------------------+    +---------------------------------------------+
| [M-02A] MULTI-STORE SWITCHER & CATALOG      |    | [M-02B] SELF-SERVICE CLAIM & KHATA HUB      |
| Current Store: [ABC Distribution v] [+QR]   |    | Store: ABC Distribution (Verified Retailer) |
| Switch: [ABC Dist.] [Metro Beverages] [XYZ] |    +---------------------------------------------+
+---------------------------------------------+    | MY KHATA (CREDIT LEDGER):                   |
| Welcome, Al-Madina Store (Retailer Tier)    |    | Total Limit: Rs. 50,000 | Due: Rs. 18,000   |
| Next Route Delivery: Tomorrow 10:00 AM      |    | [Download PDF Statement] [Pay Online / QR]  |
|---------------------------------------------|    |---------------------------------------------|
| [1-Tap Repeat Last Order]  [Scan Barcode]   |    | LIVE ORDER TRACKING (#SO-9041):             |
|---------------------------------------------|    | (x) Placed -> (x) Packed -> (*) Out on Van  |
| TODAY'S RETAILER SCHEMES:                   |    | Driver: Kamran (0300-9998877) | OTP: 4829   |
| * Cooking Oil 1L                            |    |---------------------------------------------|
|   Your Retailer Price: Rs. 85/Pc (MRP: 100) |    | RAISE A STOCK CLAIM / RETURN:               |
|   Scheme: Buy 1 Carton (12 Pc), Get 1 FREE! |    | Select Invoice: [INV-8821 v]                |
|   [ - ]  2 Cartons  [ + ]  (+2 Free Added!) |    | Reason: [Expired / Transit Damage v]        |
|---------------------------------------------|    | [Scan Batch Barcode] [Take Live Camera Pic] |
| Cart: 14 Items | Saved: Rs. 640             |    | Settlement: (*) Adjust in Next Bill         |
| [Place Order (Rs. 14,200 on Credit Khata)]  |    | [Submit Claim to ABC Distribution]          |
+---------------------------------------------+    +---------------------------------------------+
```

---

## 4. Web Portal Screens (Management, Wholesalers & Principal Companies)

### 4.1 Screen `W-03`: Principal Company Collaboration & Depot Portal ("Store for Company")

Implements **Locked Decision #2**: Dedicated portal for a partnering Company (Manufacturer/Brand) that stores its stock inside the Distributor's warehouse.

```text
+----------------------------------------------------------------------------------------------------------+
| PRINCIPAL COMPANY PORTAL — HOSTED AT: ABC DISTRIBUTION WAREHOUSE (REGIONAL DEPOT)                        |
+----------------------------------------------------------------------------------------------------------+
| COMPANY-OWNED DEPOT STOCK VALUE: Rs. 4,850,000  |  ACTIVE MODE: Hybrid (Mode A: 3PL C&F + Mode B: Draw)  |
+----------------------------------------------------------------------------------------------------------+
| TAB 1: LIVE COMPANY DEPOT INVENTORY (Inside Distributor's Warehouse)                                     |
| SKU               | Batch & Expiry | Company Depot Balance | Distributor Own Balance | Near-Expiry Alert |
|-------------------|----------------|-----------------------|-------------------------|-------------------|
| Cooking Oil 1L    | B#20 (08/2027) | 450 Cartons           | 120 Cartons             | Healthy           |
| Mango Juice 250ml | B#04 (12/2026) |  80 Cartons           |  15 Cartons             | 40 Days Left!     |
+----------------------------------------------------------------------------------------------------------+
| TAB 2: ISSUE C&F DISPATCH INSTRUCTION (Mode A — Ship Company Stock to Nearby Buyer/Distributor)          |
| Ship From: [ABC Distribution Depot Bucket] -> Ship To: [Northern Sub-Distributor (35km away)]            |
| Items: [100 Cartons Cooking Oil 1L]  |  Auto-Accrued Distributor Handling & C&F Fee: Rs. 4,500           |
| [Send Dispatch Instruction to ABC Distribution Warehouse]                                                |
+----------------------------------------------------------------------------------------------------------+
| TAB 3: PENDING SUPPLIER CLAIMS FROM ABC DISTRIBUTION (For Approval & Credit Note Settlement)             |
| Claim #CLM-SUP-048: Oct Scheme Free Goods Reimbursement (412 Free Packs Issued) -> Rs. 35,020 [Approve]  |
| Claim #CLM-SUP-049: Market Return Expired/Damaged Stock (With Photos & Cert.)   -> Rs. 12,400 [Approve]  |
+----------------------------------------------------------------------------------------------------------+
```
