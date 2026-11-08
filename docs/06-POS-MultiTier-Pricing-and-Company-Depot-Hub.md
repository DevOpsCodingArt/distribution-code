# 06 — Hybrid POS (B2B + B2C), Multi-Tier Pricing & Company Depot / Consignment Hub

> **Document Status:** Initial Research & Requirements Specification  
> **Module Scope:** White-Label SaaS Branding, Multi-Tier Buyer Pricing (Wholesaler / Retailer / End-User), Physical & Online POS Engine, and Company-Owned Depot / Consignment Warehouse Operations

---

## 1. Module Overview

Because this platform is a **universal, configurable Enterprise Distribution & POS SaaS**, any subscribing business (a Manufacturing Company, National/Regional Distributor, Super-Wholesaler, Cash-and-Carry Mart, or Retail Chain) can configure the system to operate across **all selling methods and supply relationships**:

1. **White-Label Tenant Configuration:** Every subscribing business runs the platform under its own **Company Name, Logo, Branding, Invoices, and Workflow Rules**.
2. **Multi-Buyer Selling (Wholesalers + Retailers + End Users):** A single business can sell the exact same product at different price tiers—for example, **Rs. 100 to an End User (B2C)**, **Rs. 85 to a Business Retailer (B2B)**, and **Rs. 78 to a Bulk Wholesaler**—whether they buy **physically at the POS Counter**, **online via Mobile/Web Account**, or **through a Field Order Taker / Salesman**.
3. **Company Depot / Consignment Storage Hub ("Store for Company"):** When a Principal Company (Manufacturer/Supplier) has a strong relationship with a Distributor whose warehouse is closer to nearby markets, the Company can **store its own stock inside the Distributor's warehouse** and dispatch it to nearby distributors, wholesalers, or customers directly from that location.

---

## 2. White-Label SaaS & Multi-Industry Tenant Configuration

### 2.1 White-Label Company Branding (`FR-WL`)
* **`FR-WL-01` Custom Brand Identity per Tenant:** Each subscribing company/distributor can configure:
  * Company Name, Trade Name, Legal Registration / Tax Numbers (NTN, GST, VAT, STN)
  * Primary & Secondary Logos (displayed on Desktop App, Web Portal, Mobile Customer App, and Printed Bills)
  * Brand Color Theme & Custom Subdomain/Domain (e.g., `orders.abc-distribution.com`)
* **`FR-WL-02` Customizable Invoice & Receipt Templates:**
  * Drag-and-drop or toggleable print layouts for **Thermal POS Receipts (58mm / 80mm)**, **A4 / A5 Tax Invoices**, **Half-Page Wholesale Challans**, and **Dot-Matrix Multi-Ply Bills** featuring the tenant's logo, terms, QR code, and footer message.
* **`FR-WL-03` Channel & Module Toggles:** A tenant can enable or disable any combination of:
  * `[x]` Physical Walk-In POS Counter
  * `[x]` Field Order Taker (Salesman Beat App) & Van Sales
  * `[x]` Online Self-Service Portal/App for Business Retailers & Wholesalers (B2B)
  * `[x]` Online Self-Service Storefront/App for End Users (B2C)
  * `[x]` Company Depot / Consignment Stock Hosting

### 2.2 Multi-Industry Product Attribute Presets (`FR-IND`)
Since any type of company or distributor can use the SaaS, product behavior adapts to the tenant's industry:
* **`FR-IND-01` FMCG, Grocery, Food & Pharma Mode:** Enables Batch/Lot No., Manufacturing & Expiry Dates, strict FEFO, Carton-to-Piece UOM conversions, and Free-Issue Trade Schemes.
* **`FR-IND-02` Electronics, Mobile & Appliances Mode:** Enables unique **IMEI / Serial Number scanning** at Purchase, POS/Invoice, and Warranty Claim tracking.
* **`FR-IND-03` Apparel, Footwear & Lifestyle Mode:** Enables **Size × Color × Style Matrix Variants** and barcode tag printing.
* **`FR-IND-04` Hardware, Building Materials & General Wholesale Mode:** Enables fractional/decimal quantities (kg, meters, liters, sq. ft.), custom quotations, and contractor commission tracking.

---

## 3. Multi-Tier Pricing Engine (End User vs. Retailer vs. Wholesaler)

A core requirement is handling automatic **price differentiation** based on who is buying and how they are buying.

### 3.1 How Price Tiers Work on a Single SKU

```mermaid
flowchart TD
    SKU["Product: Premium Cooking Oil (1 Liter)\nPurchase Cost: Rs. 72"]
    
    SKU --> T1["Tier 1: Sub-Distributor / Super-Wholesaler\nBase Price: Rs. 78 | Min Qty: 10 Cartons"]
    SKU --> T2["Tier 2: Business Retailer (Shopkeeper)\nBase Price: Rs. 85 | Eligible for Trade Schemes (e.g. 12+1 Free)"]
    SKU --> T3["Tier 3: Registered VIP / Member End User\nBase Price: Rs. 95 | Eligible for Loyalty Points"]
    SKU --> T4["Tier 4: Standard Walk-In / Online End User (MRP)\nBase Price: Rs. 100 | Standard Retail Price"]
```

### 3.2 Dynamic Price Resolution Rules (`FR-PRC`)
* **`FR-PRC-01` Automatic Buyer-Type Price Selection:**
  * **Walk-In POS Counter:** Defaults to **End-User Price (e.g., Rs. 100)**. The moment the cashier selects or scans a registered **Retailer** or **Wholesaler** account (or toggles the buyer type with a single shortcut key), all items in the bill automatically re-price to the **Retailer Price (e.g., Rs. 85)** or **Wholesaler Price (e.g., Rs. 78)**.
  * **Mobile / Web Login:**
    * When an **End User** logs in (or browses as a guest), they only see the **Rs. 100 End-User Price** (and any B2C consumer discounts).
    * When a verified **Business Retailer** logs into the same app/website, they automatically see the **Rs. 85 Retailer Trade Price**, carton rates, and B2B trade schemes!
  * **Order Taker / Salesman App:** Automatically pulls the price list assigned to the customer shop being visited on the beat.
* **`FR-PRC-02` Packaging / Quantity Slab Auto-Pricing (Hybrid Cash-and-Carry Rule):**
  * Option to auto-drop the price even for a walk-in buyer if they buy in bulk packaging:
    * Buy `1 to 5 Pieces` $\rightarrow$ Charged at **End-User Price (Rs. 100/pc)**
    * Buy `6 to 11 Pieces (Half Dozen)` $\rightarrow$ Charged at **Semi-Wholesale Price (Rs. 92/pc)**
    * Buy `1 Full Master Carton (12 Pieces)` $\rightarrow$ Charged at **Wholesale/Retailer Price (Rs. 85/pc)**
* **`FR-PRC-03` Floor-Protected Bargaining & Minimum Selling Price (MSP) Guard (Locked Decision #3):**
  * Alongside automatic Tier Pricing (`End User Rs. 100`, `Retailer Rs. 85`, `Wholesaler Rs. 78`), authorized POS Cashiers and Field Order Takers can negotiate/bargain on the spot and apply a manual price adjustment or spot discount **down to a configured `Minimum Selling Price (MSP / Floor Price)`** (e.g., Floor = Rs. 82 when Landed Cost = Rs. 72).
  * Any attempt to sell below the `Minimum Selling Price (Floor)` is blocked unless a **Manager Override PIN / Remote Approval** is granted.
  * **Strict Price Privacy:** End Users (whether on Mobile/Web or viewing the customer-facing POS pole display) never see Retailer or Wholesaler tier rates.
* **`FR-PRC-04` Credit vs. Cash Price Differentiation:**
  * Option to configure a slightly lower rate (or automatic 1%–2% Cash Discount) for **Spot Cash / Instant Digital Payment** vs. **Credit Ledger Billing**.

---

## 4. Omnichannel Selling: Physical POS + Mobile/Web Account + Order Taker

Every buyer segment (Wholesaler, Retailer, or End User) can purchase through any channel enabled by the tenant:

| Buyer Segment | Channel A: Physical Store / POS Counter | Channel B: Mobile App & Web Account | Channel C: Field Order Taker / Van Sales |
| :--- | :--- | :--- | :--- |
| **1. End User (B2C Consumer)** | Walks into store, picks items, billed at **End-User Price (Rs. 100)** via fast barcode POS; pays Cash/Card/QR. | Orders from home on App/Web at **Rs. 100**; chooses **Home Delivery** or **Store Pickup (Click & Collect)**. | Buys from mobile Van Sales truck in residential/market areas at **Rs. 100**. |
| **2. Business Retailer (Shopkeeper)** | Visits distributor's Cash & Carry counter, shows Retailer ID/Phone, billed at **Retailer Price (Rs. 85)** on Cash or Credit. | Logs into B2B Account on App/Web 24/7, sees **Rs. 85** + Trade Schemes, places replenishment order for route delivery. | Visited by **Order Taker** on scheduled weekly beat; order booked at **Rs. 85** with credit & scheme validation. |
| **3. Wholesaler / Sub-Distributor** | Buys bulk truck/carton loads at the counter desk at **Wholesaler Price (Rs. 78)** with gate pass & load sheet. | Uses Web Matrix Order Pad or Mobile App to place bulk orders at **Rs. 78** and tracks ledger/dispatch. | Visited by Key Account / Wholesale Sales Officer for high-volume contract booking. |

### 4.1 Physical Point of Sale (POS) Terminal Requirements (`FR-POS`)
* **`FR-POS-01` Ultra-Fast Dual-Mode POS Screen (Touch + Keyboard):**
  * Designed for both touchscreen terminals and rapid keyboard-only operators (`Barcode Scan -> Quantity -> Instant Print`).
  * Supports **Dual Display / Customer-Facing Pole Display** (showing scanned items, price, savings, and dynamic payment QR code to the buyer).
* **`FR-POS-02` Instant Customer Lookup & Tier Switching:**
  * Search customer by Phone Number, Shop Name, Loyalty/Trade Card Barcode, or Customer Code in `< 1 second`.
  * Show customer's live **Credit Available**, **Pending Dues**, **Loyalty Points**, and **Last Bought Price** for any item right on the POS screen.
* **`FR-POS-03` Hold / Park Bills & Quote-to-Invoice:**
  * Put 1 or more bills on **Hold (Park Bill)** while a customer goes to grab another item or verifies stock in the godown, and continue billing the next customer in line.
  * Generate a **Price Quotation / Estimate Slip** that converts into a POS Invoice with one click.
* **`FR-POS-04` Split & Multi-Tender Payments:**
  * Accept split payments on a single bill: e.g., Total Bill Rs. 5,000 paid as `Rs. 2,000 Cash + Rs. 1,500 Card/Bank QR + Rs. 500 Return Credit Note + Rs. 1,000 Posted to Customer Credit Ledger`.
* **`FR-POS-05` Cashier Shift & Cash Drawer Management:**
  * Mandatory **Shift Open (Opening Float Cash)** and **Shift Close (Blind Cash Count & X-Report / Z-Report)** per POS counter to track exact cash, card, QR, and credit sales per cashier shift.
* **`FR-POS-06` Instant Counter Return & Exchange:**
  * Scan the barcode on an old POS receipt $\rightarrow$ pull up the original transaction $\rightarrow$ verify the exact price/tier paid (`Rs. 100` vs. `Rs. 85`) $\rightarrow$ process an instant **Item Exchange**, **Cash Refund**, or **Store Credit Voucher / Ledger Credit Note**.

---

## 5. Company-Owned Stock / Regional Depot & Consignment Hub ("Store for Company")

> **Business Scenario:** Sometimes a **Company (Manufacturer / Brand Principal)** has a high-trust strategic partnership with a **Distributor**. Because the Distributor's warehouse is geographically much closer to surrounding markets or other buyers than the Company's main factory/headquarters, the **Company sends its stock to be stored inside the Distributor's warehouse**.

### 5.1 End-to-End Company Depot / Consignment Workflow

```mermaid
flowchart TD
    COMP["Principal Company / Manufacturer"]
    
    subgraph DistWarehouse["Distributor's Warehouse (Physical Facility)"]
        direction LR
        B_COMP["Bucket A: Company-Owned / Depot Stock\n(Owned by Company, Stored by Distributor)"]
        B_OWN["Bucket B: Distributor's Own Stock\n(Purchased & Owned by Distributor)"]
    end

    COMP -->|"1a. Sends Stock for Storage\n(Stock Transfer / Consignment Inward)"| B_COMP
    COMP -->|"1b. Direct Sale to Distributor\n(Normal Purchase GRN)"| B_OWN

    B_COMP -->|"2a. Self-Consumption Conversion:\nDistributor converts Company Stock\nto Own Stock when needed"| B_OWN
    
    COMP -.->|"2b. Company Dispatch Instruction\n(Order from Nearby Buyer / Other Distributor)"| B_COMP
    B_COMP -->|"3a. C&F Dispatch on Company's Behalf\n(To Nearby Distributors / Wholesalers / Key Accounts)"| NEARBY["Nearby Distributors / Regional Buyers\n(Closer to Distributor than Company HQ)"]
    
    B_OWN -->|"3b. Distributor's Normal Sales\n(POS / Order Taker / B2B & B2C App)"| CUST["Distributor's Own Customers\n(Wholesalers, Retailers, End Users)"]

    B_COMP -->|"4. Auto-Calculate Storage Rent,\nHandling & Dispatch Commission"| COMM["Distributor Service Claim /\nCommission Ledger with Company"]
```

### 5.2 Functional Requirements for Company-Stored Stock (`FR-DEPOT`)

* **`FR-DEPOT-01` Strict Logical Separation of Ownership Within One Warehouse:**
  * Even if stock sits under the same roof in the Distributor's warehouse, the system maintains separate ownership ledgers:
    1. **`Distributor Own Stock`:** Asset on the Distributor's balance sheet; available for the Distributor's regular POS, Order Taker, and B2B/B2C sales.
    2. **`Company Depot / Consignment Stock (Principal-Owned)`:** Held in trust for the Principal Company; tracked by Batch, Expiry, and Bin location, but **not mixed** into the Distributor's balance sheet valuation until converted.
* **`FR-DEPOT-02` Company Consignment Inward (Depot GRN):**
  * Receive incoming stock from the Company under a **"Company Depot / Consignment Receipt Note"** (which increases physical stock in the `Company-Owned Bucket` without creating an immediate Accounts Payable purchase debt for the Distributor).
* **`FR-DEPOT-03` Mode A — Dispatch on Behalf of Company (C&F / Regional Fulfillment Hub):**
  * When the Company wants to supply a nearby distributor, institutional buyer, or regional store from the stock stored at this Distributor's warehouse:
    * The Company raises a **Depot Dispatch Advice / Release Order** (via the Company Collaboration Portal or sent to the Distributor).
    * The Distributor's warehouse picks, packs, and dispatches the goods from the `Company-Owned Stock Bucket`, generating a **Company Depot Delivery Challan / Gate Pass** and capturing **e-POD** upon delivery.
* **`FR-DEPOT-04` Mode B — Instant Stock Conversion (Company Stock $\rightarrow$ Distributor Own Stock):**
  * When the Distributor needs stock for its own customers, instead of waiting days for a truck from the Company's distant factory, the Distributor can execute an **Internal Stock Ownership Transfer** (`Company Depot Bucket` $\rightarrow$ `Distributor Own Bucket`).
  * This instantly makes the stock available for the Distributor's sales and automatically generates the corresponding **Supplier Purchase Invoice / Payable** to the Company!
* **`FR-DEPOT-05` Mode C — Auto-Drawdown on Sale (Pure Consignment Selling):**
  * Configurable option where the Distributor is allowed to sell directly from the `Company Consignment Bucket` at POS/Order Booking, and at the end of the day/week, the system calculates total consignment units sold and generates a single consolidated **Consignment Settlement Purchase Bill** for the Company.
* **`FR-DEPOT-06` Live Company Visibility Portal:**
  * The Principal Company gets a dedicated login to view **real-time stock levels, batch expiry aging, inward receipts, and outward dispatches** exclusively for their stock stored inside the Distributor's warehouse.
* **`FR-DEPOT-07` Automated Storage, Handling & C&F Logistics Billing:**
  * Since the Distributor is providing warehouse space, labor, and local transport for the Company's stock, the system automatically calculates and bills the Company for:
    * **Warehouse Storage Fee** (Fixed monthly rent OR per-pallet / per-carton-day storage rate)
    * **Inward/Outward Handling Fee** (Per carton loaded/unloaded)
    * **C&F Dispatch / Delivery Commission** (Percentage of stock value dispatched on the Company's behalf, or per-km freight reimbursement)
* **`FR-DEPOT-08` Claims on Company-Stored Stock:**
  * Any transit breakage upon arrival at the Depot, or any batch that expires while sitting in the `Company-Owned Stock Bucket` awaiting Company instructions, is **100% charged back to the Company** without impacting the Distributor's profit & loss!
