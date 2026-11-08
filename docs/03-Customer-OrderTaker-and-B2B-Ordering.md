# 03 — Customer Management, Order Taker (SFA) & Customer Self-Service (B2B) Ordering

> **Document Status:** Initial Research & Requirements Specification  
> **Module Scope:** Customer 360 Management, Orders from Order Takers (Field SFA & Van Sales), Orders Directly from Customers (B2B App/Web Portal), Trade Schemes Engine, and Dispatch/Delivery (e-POD)

---

## 1. Module Overview

A modern enterprise distributor cannot rely on a single ordering channel. To maximize market coverage and sales velocity, the platform provides a **Unified Omnichannel Order Engine** where orders flow seamlessly from:
1. **Field Order Takers (Sales Bookers)** visiting retail shops on scheduled beats.
2. **Customers Directly (B2B Self-Service Mobile App & Web Portal)** placing 24/7 replenishment orders on their own.
3. **Van Salesmen** selling ready stock directly from delivery vehicles.
4. **Back-Office Tele-Sales / Counter Billing Desk** handling walk-in wholesalers and phone orders.

All channels share the **exact same real-time inventory pool, pricing tiers, trade schemes, and customer credit rules**, preventing double-allocation or credit violations.

---

## 2. Customer 360 Management

### 2.1 Customer Onboarding & Classification
* **`FR-CUS-01` Field & Self-Service Customer Onboarding:**
  * Order Takers can onboard a new shop directly from the Mobile App (capturing shop photo, GPS pin, owner name, phone, tax/license number).
  * Customers can also self-register on the B2B Mobile/Web portal, entering a **"Pending Verification & Credit Setup"** queue for back-office approval.
* **`FR-CUS-02` Multi-Dimensional Customer Classification:** Group customers by:
  * **Channel / Type:** General Trade (Kirana / Mom-and-Pop), Wholesale / Sub-Distributor, Modern Trade (Supermarkets / Chains), Pharmacy, HoReCa (Hotels/Restaurants/Cafes), Institutional.
  * **Class / Value Tier:** Platinum (A+), Gold (A), Silver (B), Bronze (C) based on monthly purchase volume.
  * **Geographic & Route Hierarchy:** `Region -> City/Zone -> Territory -> Beat / Route -> Visit Sequence #`.
* **`FR-CUS-03` Multi-Outlet / Chain Parent-Child Accounts:** Support retail chains where orders and deliveries happen at individual branch stores (Child accounts), while invoicing, credit limits, and payments are consolidated at the Head Office (Parent account).

### 2.2 Customer-Specific Commercial & Credit Rules
* **`FR-CUS-04` Dynamic Price List & Special Rate Mapping:** Assign a default Channel Price List to each customer, plus optional **Customer-Specific Contract Rates** or fixed trade discount percentages for negotiated key accounts.
* **`FR-CUS-05` Multi-Rule Credit Control Profile:** Each customer profile defines:
  * **Payment Mode Allowed:** Cash Only (COD), Credit Allowed, Cheque Allowed.
  * **Credit Limit (Amount):** Maximum total outstanding balance permitted (e.g., $5,000).
  * **Credit Days (Aging Limit):** Maximum days an invoice can remain unpaid (e.g., 15 days).
  * **Max Open Bills:** Maximum number of unpaid invoices allowed at one time (e.g., max 3 unpaid bills).
  * *Division-Wise Credit:* Option to set separate credit limits per Brand Division or a single global limit.

---

## 3. Unified Omnichannel Order Lifecycle

```mermaid
flowchart TD
    subgraph Channels["4 Unified Order Capture Channels"]
        C1["Channel 1: Order Taker App\n(Scheduled Beat Visit / Offline-Capable)"]
        C2["Channel 2: Customer Self-Service\n(B2B Mobile App & Web Portal — 24/7)"]
        C3["Channel 3: Van Sales App\n(Spot Sale from Vehicle Stock)"]
        C4["Channel 4: Back-Office Desk\n(Desktop Keyboard Entry / Tele-Sales)"]
    end

    C1 --> VAL["Unified Validation Engine\n(Stock Allocation + Trade Schemes + Credit Check)"]
    C2 --> VAL
    C4 --> VAL
    C3 --> VAN_INV["Instant Spot Invoice + Thermal Print\n(Deducts Directly from Van Warehouse)"]

    VAL --> CREDIT{"Credit & Policy\nCheck Passed?"}
    CREDIT -->|"Yes"| ALLOC["Order Confirmed & Stock Reserved (FEFO)"]
    CREDIT -->|"Credit Exceeded / Overdue"| HOLD["Credit Hold Queue\n(Push Alert to Manager & Customer)"]
    HOLD -->|"Manager Overrides OR\nCustomer Pays Online/Cash"| ALLOC

    ALLOC --> LOAD["Consolidated Route Load Sheet\n& Warehouse Picking/Packing"]
    LOAD --> INV["Batch Invoice Generation\n(Desktop / Web)"]
    INV --> DEL["Driver Delivery App\n(Route Navigation & e-POD)"]
    DEL -->|"Delivered (OTP/Sign)"| DONE["Ledger Updated + Real-Time Status\non Customer & Order Taker Apps"]
    DEL -->|"Partial / Rejected"| RET["Auto-Create Spot Return / Stock Adjustment"]
```

---

## 4. Channel 1: Orders from Order Taker (Field Sales Force Automation — SFA)

The Order Taker is the distributor's frontline foot soldier. The Mobile App for Order Takers must maximize speed, coverage, and basket size.

### 4.1 Permanent Journey Plan (PJP / Beat Management)
* **`FR-OT-01` Daily Beat Schedule:** When the Order Taker logs in each morning, the app displays today's assigned **Beat (Route)** with the exact list of customers to visit in sequence, showing each shop's outstanding balance, last order date, and target for the day.
* **`FR-OT-02` GPS Check-In & Geofence Validation:**
  * Starting a shop call records the GPS timestamp and distance from the shop's registered coordinates.
  * Configurable tenant rule: Allow **"Off-Route / Telephonic Order"** (marked clearly with a badge) vs. Strict **"Must Be Within 100m Geofence"** to book an order.
* **`FR-OT-03` Mandatory Non-Productive Call Logging:** If an Order Taker visits a shop on the beat and **does not** get an order, they cannot simply skip it; they must log a structured reason (e.g., *Shop Closed, Owner Busy, Sufficient Stock Available, Price Issue, Credit Blocked*) with optional photo proof.

### 4.2 Smart Order Booking Experience
* **`FR-OT-04` Opening Stock / Shelf Check (Optional Step):** Before taking the order, the Order Taker can quickly enter or scan the customer's remaining shelf stock for key SKUs; the app automatically suggests the replenishment quantity.
* **`FR-OT-05` High-Speed Order Grid & Smart Filters:**
  * Filter products by: **Recommended / Usually Bought by this Shop**, **Active Promo/Scheme Items**, **New Launches**, **Must-Sell Focus SKUs**, or **Brand/Category**.
  * Enter quantities in Cartons, Packs, or Pieces on a single screen without opening separate pages per item.
* **`FR-OT-06` Live Scheme & Upsell Nudges:** As the Order Taker types quantities, an inline banner prompts upsells in real time:
  * *Example:* `"Shop has ordered 10 Packs of Brand X. Add 2 more Packs to unlock 1 Free Pack + extra 2% Slab Discount!"`
* **`FR-OT-07` Real-Time Stock Visibility & Substitute Suggestions:** Show live available warehouse stock (or color-coded indicators: *In Stock / Low Stock / Out of Stock*). If an item is out of stock, immediately suggest an alternative pack size or substitute brand.
* **`FR-OT-08` Offline-First Order Queue:** If internet connectivity is lost mid-market, orders are saved locally with full scheme and tax calculation, and automatically pushed to the server the moment signal returns.
* **`FR-OT-09` On-Spot Collection & Claim Initiation:** During the same shop visit, the Order Taker can:
  * Log payment collections (Cash, Cheque with photo, Bank Transfer reference) against unpaid invoices.
  * Log a **Customer Stock Claim / Return Request** for damaged or expired goods sitting at the shop (see Document 04).

---

## 5. Channel 2: Orders Directly from Customers (B2B Self-Service App & Web Portal)

Empowering retailers, wholesalers, and institutional customers to place orders directly reduces dependency on sales reps, captures after-hours demand, and increases order frequency.

### 5.1 Customer Storefront & Ordering Experience (Mobile & Web)
* **`FR-B2B-01` Personalized Catalog & Net Pricing:** When a customer logs in (via Mobile OTP / WhatsApp login or Password), they see **only the products, price lists, and schemes applicable to their specific channel/tier and territory**.
* **`FR-B2B-02` Transparent Scheme & Savings Calculator:**
  * Dedicated **"Today's Offers & Schemes"** section highlighting volume deals, combo packs, and clearance discounts.
  * Cart summary clearly breaks down: `Gross Amount`, `Scheme Discounts Saved`, `Free Items Added`, `Estimated Tax`, and `Net Payable`.
* **`FR-B2B-03` Ultra-Fast Reordering Tools:**
  * **"Repeat Previous Order" (1-Tap Reorder):** Clones a past order into the cart with current stock/scheme validation.
  * **"My Frequent Items" List:** Auto-curated list of the customer's top 30 purchased SKUs for rapid quantity entry.
  * **Barcode Scanner (Mobile) & Excel/Matrix Pad (Web):** Retailers can scan an empty box on their shelf using their phone camera to add it to the cart, while large wholesalers on Web can type into a spreadsheet-style grid.
* **`FR-B2B-04` Stock Reservation, Soft-Lock & Priority Override (Locked Decision #4):**
  * Display the next scheduled delivery slot for the customer's route (e.g., *"Order within 2 hrs 15 mins for Tomorrow Morning Delivery"*).
  * **Smart Soft-Lock Allocation:** When an Order Taker in the field or a Customer on the Mobile/Web App places an order, the system immediately places a **Soft-Lock (`Reserved / Allocated`)** on the required stock with a configurable **Auto-Expiry Timer** if left unbilled/unapproved beyond the cutoff window.
  * **POS / Manager Priority Override:** If stock is limited (e.g., 10 cartons left, 8 soft-locked by unbilled field orders) and a walk-in cash customer at the physical POS counter demands 5 cartons immediately, an authorized Warehouse Manager or POS Operator can override the soft-lock to fulfill the counter sale, automatically marking the affected field order for partial fulfillment or backorder replenishment.

### 5.2 Coordination Between Customer Self-Ordering & Order Taker
* **`FR-B2B-05` Shared Visibility & Commission Attribution:**
  * When a customer places a direct B2B order, the assigned **Order Taker for that beat receives an instant notification** and can see the order in their app so they don't duplicate it during their visit.
  * Configurable tenant policy for Sales Targets: Count Customer Self-Service orders toward the assigned Order Taker's territory target (so Order Takers actively encourage shopkeepers to use the B2B app rather than viewing it as a threat).

### 5.3 Customer Self-Service Account Hub
* **`FR-B2B-06` Live Order & Delivery Tracking:** Status timeline from `Order Placed` -> `Approved & Packed` -> `Dispatched (with Driver Name & Phone)` -> `Delivered (with e-POD & Final Invoice PDF)`.
* **`FR-B2B-07` Digital Ledger, Invoices & Online Payments:**
  * View and download PDF Tax Invoices, Credit Notes, and Date-Range Account Statements.
  * View exact Credit Limit utilization and upcoming due bills.
  * Pay outstanding invoices directly via integrated Payment Gateways / Bank Transfer / QR or upload payment proof.
* **`FR-B2B-08` Self-Service Stock Claim & Return Portal:** Customers can select a past invoice/item, upload photos of damaged/expired/short goods, and track their claim approval and Credit Note status directly (detailed in Document 04).

---

## 6. Channel 3: Van Sales (Ex-Stock / Spot Billing on Mobile)

For routes where goods are sold directly off a truck or van without prior booking:
* **`FR-VAN-01` Morning Van Load Request & Issue:** Van Salesman requests or receives a stock load from the main warehouse; stock moves into the **Van Virtual Warehouse**.
* **`FR-VAN-02` Spot Invoicing & Bluetooth Thermal Print:** At the customer shop, the Van Salesman selects items, the app auto-applies schemes and FEFO batches from the van's stock, generates a final Tax Invoice immediately, and prints it via Bluetooth thermal printer.
* **`FR-VAN-03` End-of-Day (EOD) Van Settlement:** Upon returning to the warehouse, the system reconciles:
  * `Opening Van Stock - Total Sold Qty + Customer Returns Collected = Expected Closing Van Stock` (either unloaded back to main warehouse or rolled over to tomorrow's van stock).
  * `Total Cash/Cheque/Digital Sales + Past Dues Collected = Cashier Handover Amount`.

---

## 7. Trade Schemes, Promotions & Dynamic Pricing Engine

A core requirement researched for enterprise distribution is an automated **Scheme Engine** so neither Order Takers nor Customers have to manually calculate freebies or discounts.

### 7.1 Supported Scheme Types
* **`FR-SCH-01` Quantity Slab / Free Issue (BOGOF / Cross-SKU):**
  * *Same-SKU Free:* Buy 12 Pieces of SKU A, Get 1 Piece of SKU A Free.
  * *Cross-SKU Free:* Buy 1 Master Carton of Cooking Oil, Get 2 Packs of Seasoning Free.
  * *Pro-rata vs. Step Slab:* Configurable whether buying 24 Pieces automatically gives 2 Free, or if higher slabs offer better ratios (e.g., Buy 10 get 1; Buy 50 get 7).
* **`FR-SCH-02` Value-Based & Percentage Discounts:**
  * Invoice value or brand-basket value slabs (e.g., *Order $500+ of Brand X across any SKUs and get 4% flat trade discount*).
* **`FR-SCH-03` Mix & Match / Assortment Bundles:**
  * *Must-Buy Combo:* Buy at least 3 different flavours from the Beverage Range totaling 5 Cartons to unlock a 5% scheme discount.
* **`FR-SCH-04` Scheme Eligibility & Budget Controls:**
  * Restrict schemes by: **Date/Time Range**, **Customer Channel** (e.g., Retailers only, exclude Wholesalers), **Geographic Region**, or **Order Channel** (e.g., extra 1% digital adoption discount for orders placed on the B2B Customer App).
  * **Scheme Quota / Budget Cap:** Automatically stop applying a scheme once the supplier-funded budget (e.g., 1,000 Free Cartons or $10,000 discount pool) is exhausted.
  * **Supplier-Funded vs. Distributor-Funded Tagging:** Every scheme discount or free item issued is tagged with its funding split (e.g., *100% Principal Funded* or *70% Principal / 30% Distributor*) so upstream Supplier Claims are generated automatically.

---

## 8. Dispatch, Load Planning & Delivery Management (e-POD)

Once orders arrive from Order Takers and B2B Customers, the warehouse must consolidate and deliver them efficiently.
* **`FR-DSP-01` Order Consolidation & Vehicle Load Planning:** Group approved orders by **Beat / Route / Delivery Zone**, check total weight and volume (CBM) against available delivery vehicles, and assign orders to a Vehicle + Driver.
* **`FR-DSP-02` Consolidated Pick List & Load Sheet:** Generate a warehouse **Master Pick List** (sorted by Warehouse Rack/Bin and Batch/FEFO) to load the truck in bulk, alongside individual customer invoices.
* **`FR-DSP-03` Driver Delivery Mobile App & e-POD:**
  * Driver sees optimized delivery sequence on Mobile with turn-by-turn navigation.
  * At delivery, Driver records **Electronic Proof of Delivery (e-POD)** via Customer OTP (sent to customer's phone/app), Digital Signature on screen, or Photo of stamped bill.
* **`FR-DSP-04` Spot Delivery Exceptions (Partial Delivery / Rejection):**
  * If a customer refuses 2 items at the doorstep (or accepts partial delivery due to cash shortage or transit damage), the Driver logs the exception on the Mobile App -> generates an instant **Delivery Return / Credit Adjustment** -> updates the collectable invoice amount on the spot.
