# 04 — End-to-End Stock Claims & Returns Management (Downstream & Upstream)

> **Document Status:** Initial Research & Requirements Specification  
> **Module Scope:** Bidirectional Stock Claims — Downstream Claims (Customer-to-Distributor Returns & Disputes) and Upstream Claims (Distributor-to-Supplier / Brand Principal Reimbursements)

---

## 1. Module Overview: Why Bidirectional Claims Management is Critical

In enterprise distribution, **"Claims of Stock"** operate in two interconnected directions:
1. **Downstream Claims (Customer $\rightarrow$ Distributor):** Retailers and wholesalers raise claims for damaged goods, short deliveries, near-expiry/expired stock, manufacturing defects, or missing scheme discounts.
2. **Upstream Claims (Distributor $\rightarrow$ Supplier / Brand Principal):** The distributor must recover costs from the manufacturer/supplier for:
   * Damaged or expired goods returned by the market (or damaged during inbound transit).
   * Free goods and promotional discounts passed on to customers under supplier-approved schemes.
   * Price drops (stock price protection), special institutional rate differences, and target rebates.

Without a tight digital link between Downstream and Upstream claims, distributors absorb the loss from their own pocket. This module automates the entire lifecycle from **evidence capture and physical inspection to credit/debit note settlement**.

---

## 2. Complete Bidirectional Stock Claims Architecture

```mermaid
flowchart TD
    subgraph Downstream["PART A: Downstream Claims (Customer -> Distributor)"]
        C_INIT["Claim Raised by:\n1. Customer (B2B App/Web)\n2. Order Taker (Beat Visit)\n3. Driver (At Delivery e-POD)"]
        C_EVID["Evidence & Validation:\nInvoice/Batch Lookup + Mandatory Photos + Policy Check"]
        C_RMA["Return Authorization (RMA)\n& Driver/Salesman Pickup"]
        C_INSP["Warehouse Physical Inspection\n(Verify Qty, Batch & Condition)"]
        C_RES["Customer Settlement:\nAuto Credit Note OR Free Replacement Stock"]
    end

    subgraph Quarantine["Warehouse Claim Stock Buckets"]
        Q_RESALE["Good Stock Bucket\n(Restocked to Saleable Inventory)"]
        Q_SUP["Supplier Claimable Bucket\n(Damaged / Defective / Expired)"]
        Q_SCRAP["Non-Claimable Write-Off\n(Distributor Expense)"]
    end

    subgraph Upstream["PART B: Upstream Claims (Distributor -> Supplier)"]
        S_POOL["Automated Supplier Claim Pool:\n1. Market Return Damages/Expiries\n2. Inbound GRN Shortages/Damages\n3. Secondary Sales Scheme / Free Goods\n4. Price Protection & Rebates"]
        S_PACK["Compile Supplier Claim Dossier\n(Invoices, Batch Logs, Photos, Destruction Proof)"]
        S_SUB["Submit to Supplier + Raise Debit Note"]
        S_SET["Supplier Audit & Settlement:\nSupplier Credit Note / Replacement / AP Adjustment"]
    end

    C_INIT --> C_EVID --> C_RMA --> C_INSP
    C_INSP --> C_RES
    C_INSP -->|"Undamaged / Wrong Order"| Q_RESALE
    C_INSP -->|"Defective / Expired / Transit Damage"| Q_SUP
    C_INSP -->|"Policy Expired / Customer Fault"| Q_SCRAP
    Q_SUP --> S_POOL
    S_POOL --> S_PACK --> S_SUB --> S_SET
```

---

## 3. Part A: Downstream Claims (Customer-to-Distributor)

### 3.1 Supported Customer Claim Categories
* **`FR-CLM-CUS-01` Delivery Discrepancy Claims (At or Within 24–48h of Delivery):**
  * **Short Delivery:** Invoice billed 10 packs, but only 9 packs were inside the sealed carton or delivered.
  * **Transit Breakage / Leakage:** Items arrived crushed, broken, or leaking upon delivery.
  * **Wrong SKU / Batch Delivered:** Billed SKU A, received SKU B.
* **`FR-CLM-CUS-02` Post-Delivery Market Return Claims:**
  * **Expired / Near-Expiry Stock Return:** Unsold stock on the retailer's shelf reaching expiry (governed by tenant return policy).
  * **Manufacturing / Quality Defect:** Swollen cans, seal failure, or defective electronics discovered after opening.
  * **Product Recall:** Batch-wide recall initiated by the manufacturer/distributor.
* **`FR-CLM-CUS-03` Commercial / Billing Claims (No Physical Stock Movement):**
  * **Price / Rate Difference:** Customer was billed at standard rate instead of agreed special rate.
  * **Missed Scheme / Free Goods Claim:** Customer qualified for a promotional scheme that was omitted on the invoice.

### 3.2 Multi-Channel Claim Initiation & Fraud Prevention
* **`FR-CLM-CUS-04` Three Initiation Channels:**
  1. **Customer Self-Service (B2B Mobile App & Web Portal):** Customer opens *"My Orders / Raise a Claim"*, selects the invoice or scans the item barcode, chooses the claim reason, enters quantity, and takes live photos/video.
  2. **Order Taker App (During Beat Visit):** While visiting the shop, the Order Taker inspects the damaged/expired items, scans the batch barcode, takes photos, and logs a **Sales Return Request (SRR)**.
  3. **Delivery Driver App (At Doorstep e-POD):** Immediate spot-claim logging during delivery handoff.
* **`FR-CLM-CUS-05` Automated Anti-Fraud & Policy Validation Engine:**
  When a claim is entered, the system automatically checks:
  * **Batch Ownership Verification:** *Did this specific customer actually buy this SKU and Batch Number from us?* (Prevents a retailer from buying cheap/expired stock from another distributor and claiming full credit from you!).
  * **Return Window Check:** Is the claim within the allowed return window (e.g., *Transit damage must be claimed within 24 hours of delivery; Expiry returns only accepted within 15 days of expiry*)?
  * **Return Cap Check:** Does this claim exceed the customer's maximum allowed damage/expiry return percentage (e.g., max 1.5% of total annual purchases)?
  * **Original Invoice Price & Scheme Reversal:** If the customer originally bought the item with a 10% scheme discount or received 1 free piece per 10 pieces, the claim refund value automatically deducts the proportional discount/freebie so the customer cannot profit from returning discounted stock at full price.

### 3.3 Reverse Logistics (Pickup), Warehouse Inspection & Settlement
* **`FR-CLM-CUS-06` Return Pickup Assignment (RMA):** Approved return requests appear on the **Delivery Driver's** or **Van Salesman's** route app as a scheduled **Return Pickup Task** during their next delivery to that shop.
* **`FR-CLM-CUS-07` Digital Return Acknowledgment:** When the driver picks up the physical stock from the customer, both customer and driver sign/confirm the picked-up quantity on the mobile app; the customer receives an instant digital **Goods Return Receipt**.
* **`FR-CLM-CUS-08` Warehouse Gate-In & Quarantine Inspection:**
  * Returned stock enters the warehouse into the **`Quarantine / Pending Inspection`** bucket (never directly into saleable stock).
  * The **Claims / Quality Officer** inspects each item on Desktop or Mobile and classifies it into one of three dispositions:
    1. **Good / Resellable Condition:** Moves back to `Saleable Inventory` (with its original batch/expiry).
    2. **Damaged / Expired (Supplier Claimable):** Moves to `Damaged / Expired — Supplier Claim Bucket` (automatically linked to the upstream supplier).
    3. **Rejected / Non-Claimable:** Either returned back to the customer with rejection photos/reason or written off to distributor loss.
* **`FR-CLM-CUS-09` Dual-Mode Settlement Speed by Threshold & Role (Locked Decision #5):**
  * **Mode 1 — Instant Spot Settlement (POS Counter & Van Sales within Threshold):**
    * At the Physical POS Counter (for walk-in End Users/Retailers with receipt) and during Van Sales routes, authorized staff can process an **instant on-the-spot exchange or bill deduction** up to a tenant-configured value threshold (e.g., up to Rs. 2,000) with mandatory barcode scan and photo proof. The returned item is immediately placed into the Van/Counter `Quarantine Bucket` for end-of-day warehouse verification.
  * **Mode 2 — Warehouse Inspection First (High-Value & Order Taker Claims):**
    * Claims exceeding the spot threshold, or claims logged by field Order Takers during beat visits, generate a **Return Pickup Request (RMA)** first. Once the physical stock reaches the warehouse and passes **Quarantine Inspection & Manager Approval**, the system settles the claim via:
      * **Automated Credit Note (CN):** Credits the customer's ledger immediately and can be auto-adjusted against the original unpaid invoice or the customer's next order.
      * **Piece-for-Piece Free Replacement:** Generates a $0-value **Replacement Delivery Order** to ship fresh stock of the same SKU on the next beat delivery.
      * **Direct Refund:** For closed accounts or cash-only customers.

---

## 4. Part B: Upstream Claims (Distributor-to-Supplier / Brand Principal)

This is where the distributor recovers money from manufacturers and suppliers.

### 4.1 Five Pillars of Upstream Supplier Claims
* **`FR-CLM-SUP-01` Type 1 — Inbound GRN Shortage & Transit Damage Claims:**
  * Automatically generated from discrepancies logged during Goods Receipt (Document 02) when a supplier's truck arrives with missing cartons or transit-crushed stock.
* **`FR-CLM-SUP-02` Type 2 — Market Return (Damaged, Defective & Expired Stock) Claims:**
  * Aggregates all damaged, defective, and expired stock accumulated in the warehouse's `Supplier Claim Bucket` from customer returns and warehouse expiries.
  * Supports two supplier settlement models:
    * **Physical Return to Supplier Depot:** Generates a *Purchase Return / Supplier Gate Pass* to ship the bad stock back to the manufacturer.
    * **On-Site Certified Destruction:** Many FMCG/Food principals do not transport expired goods back; instead, a supplier representative visits (or reviews video/photo proof), signs a digital **Destruction Certificate**, and approves the claim while the stock is destroyed locally.
* **`FR-CLM-SUP-03` Type 3 — Trade Scheme & Free Goods Reimbursement Claims:**
  * Automatically compiles every secondary sales invoice where a **Supplier-Funded Scheme** was applied (e.g., *500 free items given to retailers + $3,200 in promotional slab discounts during the month*).
  * Produces the exact invoice-by-invoice, outlet-by-outlet audit sheet required by brand principals to reimburse the distributor.
* **`FR-CLM-SUP-04` Type 4 — Price Protection / Rate Drop Claims:**
  * If a supplier lowers the market price of a SKU while the distributor holds 1,000 cartons in the warehouse bought at the old higher price, the system calculates the **Closing Stock Price Difference Claim** across all warehouse batches instantly.
* **`FR-CLM-SUP-05` Type 5 — Target Rebates, Logistics & Handling Claims:**
  * Tracks monthly/quarterly purchase or secondary sales target achievement (e.g., *2% quarterly turnover rebate*) and operational subsidies (e.g., *van salesman salary subsidy or rural freight claim*).

### 4.2 Upstream Claim Lifecycle, Aging & Financial Reconciliation
* **`FR-CLM-SUP-06` One-Click Claim Dossier Export & Portal Submission:**
  * Package the claim into a standardized **Claim Dossier** (PDF summary + Excel/CSV line-item audit + ZIP of timestamped evidence photos + original GRN/Invoice references).
  * Allow the Supplier Representative to log into the **Supplier Collaboration Web Portal** to review, comment on, and approve claims directly.
* **`FR-CLM-SUP-07` Claim Lifecycle & Partial Approval Handling:**
  * Track states: `Draft / Accumulating` -> `Submitted to Supplier` -> `Query Raised by Supplier` -> `Approved (Full or Partial)` -> `Settled (Credit Note Received)` / `Disallowed (Written Off)`.
  * If a supplier approves $950 out of a $1,000 claim and rejects $50, the system cleanly accounts for the $950 settlement against Supplier Accounts Payable (AP) and posts the $50 variance to a dedicated *Claim Disallowance Expense Account* with mandatory reason tracking.
* **`FR-CLM-SUP-08` Claim Aging & Recovery Dashboard:**
  * Track how much money is currently locked up in pending supplier claims (30 / 60 / 90+ days aging) so management can follow up before paying the supplier's next purchase bill.

---

## 5. Platform Matrix for Stock Claims Module

| Workflow Step | Desktop App | Web App | Mobile App |
| :--- | :--- | :--- | :--- |
| **Customer Claim Initiation** | Back-office logs telephonic/counter return | Customer raises claim on B2B Web Portal | **Primary:** Customer (B2B App), Order Taker (Beat App), or Driver (Delivery App) scans batch & snaps live photos |
| **Return Pickup & Gate-In** | Print RMA slip & quarantine barcode tags | Track pending pickups on route map | Driver confirms physical pickup; Warehouse scans return into Quarantine |
| **Inspection & Customer CN** | Bulk credit note posting & ledger adjustment | Manager approves high-value claims remotely | Inspector photographs open cartons & grades items (`Resellable` vs `Damaged`) |
| **Upstream Supplier Claim** | Deep audit, Debit Note creation, AP bill adjustment | Supplier Portal review & Executive Claim Aging Dashboard | Digital sign-off for on-site stock destruction with photo/video proof |
