# 05 — Financials, Collections, BI Analytics & Additional Researched Enterprise Modules

> **Document Status:** Initial Research & Requirements Specification  
> **Module Scope:** Additional Critical Modules Discovered Through Industry Research to Make the Enterprise Distribution SaaS Complete

---

## 1. Why These Additional Modules Are Essential

While **Supplier Stock, Inventory, Order Takers, Customer Self-Ordering, and Stock Claims** form the operational core, real-world distribution businesses fail or succeed based on **Cash Flow Control, Field Discipline, Returnable Asset Tracking, and Actionable Intelligence**.

Based on deep industry research across FMCG, pharmaceutical, food & beverage, and wholesale distribution, the following modules are mandatory to make this a complete **Tier-1 Enterprise Distribution SaaS**.

---

## 2. Billing, Credit Control, Collections & Cashier Reconciliation

```mermaid
flowchart LR
    subgraph OrderApproval["1. Credit Control Gate"]
        ORD["Incoming Order\n(Order Taker or B2B Customer)"] --> CHK{"Check:\n1. Credit Limit\n2. Overdue Days\n3. Bounced Cheques"}
        CHK -->|"Pass"| INV["Generate Tax Invoice"]
        CHK -->|"Fail"| OVR["Hold Queue -> Manager 1-Tap Override\n(With Temporary Limit / Promise Date)"]
        OVR --> INV
    end

    subgraph FieldCollection["2. Multi-Mode Collection"]
        INV --> COL["Payment Collected by:\n- Delivery Driver (COD)\n- Order Taker (Beat Collection)\n- B2B Customer Portal (Online)\n- Direct Bank Transfer"]
    end

    subgraph CashierDesk["3. EOD Cashier Verification"]
        COL --> EOD["Salesman / Driver EOD Settlement Sheet\n(Denomination Count + Cheque Deposit)"]
        EOD --> LED["Customer AR Ledger Updated\n& Credit Limit Freed Instantly"]
    end
```

### 2.1 Intelligent Credit Control & Risk Engine
* **`FR-FIN-01` 4-Factor Credit Gate:** Before an order is converted into a final invoice/dispatch, the system evaluates four independent rules:
  1. **Total Credit Limit:** Does `Current Outstanding + New Order Value` exceed the customer's approved limit?
  2. **Invoice Aging Limit:** Does the customer have any unpaid invoice older than $X$ days (e.g., > 21 days)?
  3. **Maximum Open Bills:** Does the customer already have $N$ unpaid bills?
  4. **Cheque Bounce Blacklist:** Has the customer had a bounced cheque in the last $Y$ days?
* **`FR-FIN-02` One-Tap Supervisor Override with Audit Trail:** When an order is held by the Credit Gate, the Sales Manager or Owner receives a Mobile/Web notification showing the customer's payment history and can grant a **One-Time Override** (requiring a mandatory reason and a "Promise-to-Pay Date").

### 2.2 Field Collections & EOD Cashier Reconciliation
In distribution, field staff (Order Takers, Van Salesmen, and Delivery Drivers) collect large amounts of physical cash and cheques daily.
* **`FR-FIN-03` Bill-by-Bill Collection Allocation:** Field staff or customers can allocate a payment against specific invoices (full or partial payment) or auto-settle the oldest unpaid invoices first (**FIFO Receipt Allocation**).
* **`FR-FIN-04` Digital Provisional Receipt (Mobile & WhatsApp/SMS):** The moment an Order Taker or Driver logs a cash/cheque collection on their Mobile App, the customer automatically receives an official SMS/WhatsApp/App **Provisional Payment Receipt** with the exact amount—preventing field staff from pocketing cash or delaying reporting.
* **`FR-FIN-05` End-of-Day (EOD) Cashier Handover & Denomination Count:**
  * At the end of the route, the Cashier opens the **Daily Collection Settlement Screen (Desktop/Web)** for each Driver/Salesman.
  * The Cashier counts physical currency notes by denomination (e.g., $100 × 15, $50 × 8), verifies physical cheques, and signs off.
  * Any cash shortage is immediately posted to the **Employee Advance / Shortage Account** until cleared.
* **`FR-FIN-06` Post-Dated Cheque (PDC) Vault & Bounce Workflow:**
  * Track every cheque through its lifecycle: `Collected in Field` -> `In Cashier Safe` -> `Due for Deposit Alert (on Cheque Date)` -> `Deposited in Bank` -> `Cleared` OR `Bounced / Dishonored`.
  * **Automated Cheque Bounce Reversal:** If a cheque bounces, one click reverses the customer payment, re-opens the original invoice aging, applies a configurable **Cheque Bounce Penalty Fee**, locks the customer's credit profile, and alerts the assigned Order Taker and Customer.

### 2.3 Distribution Accounting & Tax Compliance (Simple UI + Automated Double-Entry Core)
* **`FR-FIN-07` Simple Operational Screens (Roznamcha & Khata) Backed by Full Automated Double-Entry Accounting (Locked Decision #6):**
  * **Front-End Simplicity for Business Owners & Cashiers:** Daily users interact with intuitive, zero-jargon screens:
    * **Daily Roznamcha (Cash & Bank Daybook):** Simple Cash-In / Cash-Out view showing opening balance, today's POS/Route collections, supplier payments, petty expenses, and closing balance.
    * **Customer & Supplier Khata (AR/AP Sub-Ledgers):** Real-time running balance statements, aging buckets (`0–15`, `16–30`, `31–60`, `61–90`, `90+ days`), automated Credit Notes, and Debit Notes.
  * **Automated Double-Entry Engine Underneath:** Behind every POS sale, GRN purchase, stock claim, van settlement, or expense entry, the system automatically posts balanced **Debit/Credit Journal Entries** to a full **Chart of Accounts (COA)**—generating real-time **Trial Balance, Profit & Loss (Income Statement), Balance Sheet, Inventory Valuation, and Staff Commission Ledgers** without requiring manual journal entries.
* **`FR-FIN-08` Route & Expense Vouchers:** Track daily vehicle fuel expenses, toll charges, loading/unloading labor (Hamali), and warehouse petty cash to compute true net route profitability.
* **`FR-FIN-09` Multi-Tax & E-Invoicing Readiness:** Support HSN/SAC/Tax codes, multi-tier tax (VAT / GST / Sales Tax / Withholding Tax / Advance Tax for Filer vs. Non-Filer customers), and government digital e-invoicing QR generation.

---

## 3. Returnable Packaging & Empty Asset Management (Crates, Bottles, Cylinders, Pallets)

> **Research Insight:** If a tenant distributes beverages, dairy, bakery, water cans, LPG/industrial gases, or uses plastic delivery crates, tracking **Returnable Empties** is just as important as tracking the product itself.

* **`FR-AST-01` Linked Returnable Container SKU:** Link products to a returnable asset (e.g., *Ordering 1 Crate of 24 Glass Bottles automatically adds 1 Plastic Crate + 24 Empty Glass Bottles to the customer's **Empties Ledger***).
* **`FR-AST-02` Empties Issued vs. Returned at Delivery:** When the Driver delivers 10 full crates, the Mobile App prompts: *"How many empty crates did the customer return today?"* (e.g., 8 returned -> Customer Empties Balance increases by +2 crates).
* **`FR-AST-03` Security Deposit & Unreturned Empties Billing:** Option to hold a refundable container deposit or convert unreturned empties older than $X$ days into a chargeable invoice.

---

## 4. Sales Targets, KPIs & Commission Engine

To drive high performance across Order Takers, Van Salesmen, and Supervisors:
* **`FR-TGT-01` Multi-Dimensional Target Setting:** Set monthly/weekly targets per Salesman/Route across multiple KPIs:
  * **Total Sales Value / Revenue Target**
  * **Volume Target** (in Cartons/Cases or Tonnage)
  * **Brand / Focus SKU Target** (Must-Sell items or new product launches)
  * **Distribution Coverage & Productivity KPIs:**
    * *Call Compliance:* Visited at least 90% of scheduled shops on the beat.
    * *Productive Call % (Strike Rate):* Percentage of visited shops that placed an order.
    * *Lines Per Call (LPC) / Basket Size:* Average number of distinct SKUs sold per order.
    * *Collection Efficiency:* Percentage of due credit collected on time.
* **`FR-TGT-02` Live Target Tracker on Order Taker Mobile App:** Order Takers see a live progress ring on their home screen showing their current achievement %, how much more they need to sell today to hit their slab, and their **Estimated Earned Commission**.

---

## 5. Field Merchandising, Cooler/Asset Tracking & Competitor Intelligence

* **`FR-MER-01` Store Merchandising & Planogram Audit:** Order Takers can capture quick in-store photos of brand shelves, promotional banners, or displays during beat visits for supervisor review.
* **`FR-MER-02` Company Asset Tracking at Retail Shops (Visi-Coolers / Freezers / Racks):** Many distributors place branded refrigerators, freezers, or display racks inside retail shops. Track asset serial numbers, scan the QR code on the cooler during beat visits to verify it is still in the shop, and log maintenance requests.
* **`FR-MER-03` Competitor Trade Intelligence:** Simple 30-second form for Order Takers to report when a competitor launches a new scheme, drops prices, or runs out of stock in the territory.

---

## 6. Executive Business Intelligence (BI), Analytics & Early Warning Alerts

### 6.1 Key Distribution KPIs & Dashboards (Web, Desktop & Mobile)
* **`FR-BI-01` Order-to-Delivery Fill Rate Analysis:**
  * Track **Order Fill Rate** (`Invoiced Qty ÷ Ordered Qty`) and **Delivery Fill Rate** (`Delivered Qty ÷ Invoiced Qty`), breaking down lost sales by reason (*Stockout, Credit Block, Price Rejection, Delivery Delay*).
* **`FR-BI-02` Inventory Health & Working Capital Matrix:**
  * **Fast-Moving, Slow-Moving & Non-Moving (FSN / Dead Stock)** classification.
  * **Stock Cover Days** per brand/SKU (e.g., *Brand A has only 3 days of stock left; Brand B is overstocked at 75 days*).
  * **Near-Expiry Financial Exposure** (Total value of stock expiring within 30/60/90 days).
* **`FR-BI-03` Route, Vehicle & Customer Profitability:**
  * Net margin per Route/Beat after deducting scheme discounts, delivery fuel/driver cost, and sales returns/damage claims.
* **`FR-BI-04` Customer Buying Pattern & Churn Prediction:**
  * **Dormant / Dropping Customer Alert:** Automatically flag any active customer whose ordering frequency drops (e.g., *"Shop ABC usually orders every 4 days, but has not ordered via Order Taker or B2B App in 10 days"*).
* **`FR-BI-05` Claim Recovery Scorecard:**
  * Total value of Customer Claims settled vs. Supplier Claims recovered, highlighting any "unclaimed or disallowed leakage."

---

## 7. Enterprise Governance, Security & Auditability

* **`FR-GOV-01` Granular Role-Based Access Control (RBAC):** Control permissions at the module, screen, action (`Create`, `View`, `Edit`, `Approve`, `Delete`, `Export`, `View Cost/Margin`), and Branch/Division level.
* **`FR-GOV-02` Maker-Checker Approval Workflows:** Configurable multi-level approvals for sensitive operations:
  * Manual Stock Adjustments / Write-offs
  * Price List or Trade Scheme modifications
  * Credit Limit increases or Credit Hold overrides
  * Customer Credit Notes & Supplier Claim write-offs above a threshold amount
* **`FR-GOV-03` Immutable Audit Trail:** Log every critical change (Who changed it, When, Device/IP, Old Value, New Value, and Reason) across invoices, stock batches, credit limits, and claims.
* **`FR-GOV-04` External Integration Readiness:** Standardized import/export capabilities (Excel/CSV templates and webhook/API hooks) to sync with external accounting software, manufacturer DMS portals, WhatsApp Business notifications, and payment gateways.
