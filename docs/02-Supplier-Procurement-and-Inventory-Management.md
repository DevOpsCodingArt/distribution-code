# 02 — Supplier Procurement & Enterprise Inventory Management (WMS)

> **Document Status:** Initial Research & Requirements Specification  
> **Module Scope:** Upstream Supplier Management, Stocks Coming from Suppliers (Procurement & Inbound), and Multi-Warehouse Inventory Management

---

## 1. Module Overview

In a distribution business, profitability starts with **buying right** and **protecting inventory integrity**. This module governs how stock enters the ecosystem from **Suppliers (Manufacturers, Brand Principals, Importers, or Primary Vendors)**, how costs and supplier schemes are accounted for, and how stock is stored, tracked, converted across units, and audited across warehouses and delivery vans.

---

## 2. Supplier Management & Procurement Lifecycle (Stocks Coming from Suppliers)

### 2.1 End-to-End Inbound Stock Workflow

```mermaid
flowchart TD
    A["Reorder Trigger\n(Min-Max Alert / Demand Forecast / Manual)"] --> B["Create Purchase Requisition / Purchase Order (PO)"]
    B --> C["PO Approval Workflow & Dispatch to Supplier"]
    C --> D["Supplier Ships Goods + Advance Shipping Notice (ASN / In-Transit)"]
    D --> E["Vehicle Gate Entry & Physical Unloading at Warehouse"]
    E --> F["Blind Receiving & Barcode/Batch Scanning (Mobile/Desktop)"]
    F --> G{"Quality & Quantity\nVerification"}
    G -->|"Matched & Good"| H["Generate Goods Receipt Note (GRN)\n-> Saleable Inventory"]
    G -->|"Damaged / Expired / Short / Excess"| I["Quarantine Bin + Auto-Flag\nSupplier Inbound Claim / Discrepancy"]
    H --> J["Landed Cost Allocation\n(Freight, Duty, Handling, Free Stock)"]
    J --> K["Supplier Invoice Matching (3-Way Match)\n& Accounts Payable (AP) Ledger Update"]
```

### 2.2 Supplier Master & Commercial Terms
* **`FR-SUP-01` Comprehensive Supplier Profile:** Store company details, tax/registration IDs, multiple depot/dispatch addresses, contact persons, bank details, and assigned Brand Divisions.
* **`FR-SUP-02` Supplier Price Lists & Margin Structures:** Support supplier-specific purchase price lists, distributor margin percentages, volume rebates, and validity dates.
* **`FR-SUP-03` Lead Time & MOQ Rules:** Record standard delivery lead times (in days), Minimum Order Quantities (MOQ) per SKU, and Minimum Order Value (MOV) per Purchase Order.
* **`FR-SUP-04` Credit Terms with Suppliers:** Track credit period (e.g., Net 15, Net 30, Advance Payment), credit limits granted by the supplier, and early-payment cash discount terms (e.g., *2% discount if paid within 7 days*).

### 2.3 Smart Replenishment & Purchase Orders (PO)
* **`FR-SUP-05` Automated Reorder Calculation:** Suggest Purchase Orders automatically based on:
  * **Formula:** `Suggested Order Qty = (Average Daily Sales × (Supplier Lead Time + Safety Stock Days)) - (Current Available Stock + Stock In-Transit - Committed Customer Orders)`
* **`FR-SUP-06` Multi-Rate & Free-Goods on PO:** When suppliers offer promotional purchase schemes (e.g., *Buy 100 Master Cartons, get 5 Cartons free* or *3% off-invoice trade discount*), the PO must capture both billed quantity and free quantity accurately.
* **`FR-SUP-07` PO Status Tracking:** Track lifecycle states: `Draft` -> `Pending Approval` -> `Approved / Sent to Supplier` -> `Partially Received` -> `Fully Received` -> `Closed / Cancelled`.

### 2.4 Inbound Logistics: ASN, Gate Entry & Goods Receipt Note (GRN)
* **`FR-SUP-08` In-Transit Stock (ASN / Dispatch Advice):** Before physical arrival, record the supplier's dispatch invoice/ASN so management and sales teams know what stock is "In-Transit" and its Expected Time of Arrival (ETA).
* **`FR-SUP-09` Blind Receiving Option (Warehouse Mobile App):** To prevent warehouse staff from lazily ticking off the supplier invoice without counting, support a "Blind Count" mode where the storekeeper must scan/enter actual physical quantities, batches, and expiry dates before the system compares them against the PO/Supplier Invoice.
* **`FR-SUP-10` Batch, Lot, MRP & Expiry Capture at GRN:** Mandatory capture of:
  * Batch / Lot Number
  * Manufacturing Date & Expiry Date
  * **Minimum Remaining Shelf Life Rule:** Automatically warn or block receiving if incoming stock has less than $X\%$ or $Y$ days of remaining shelf life (e.g., supplier trying to dump near-expiry stock on the distributor).
  * Maximum Retail Price (MRP) / Printed Price per batch (in markets where retail price changes across batches).
* **`FR-SUP-11` Inbound Discrepancy & Instant Claim Trigger:** During GRN, clearly split received quantities into:
  * **Good / Saleable Qty** (Moves to main warehouse stock)
  * **Shortage Qty** (Billed by supplier on invoice, but physically missing in the truck)
  * **Transit Damaged / Leaking Qty** (Physically received damaged; moves to *Supplier Quarantine Bin*)
  * **Excess / Unordered Qty** (Either accepted via supplemental PO or held for return)
  * *Integration:* Any Shortage or Transit Damage recorded at GRN automatically creates a **Draft Supplier Claim** (detailed in Document 04) with photos attached by the warehouse receiver.
* **`FR-SUP-12` Landed Cost Calculation:** Ability to allocate additional inbound expenses (Freight/Transport, Loading/Unloading labor, Insurance, Customs/Taxes) across the received items by **Value, Weight, Volume, or Quantity** to calculate the true **Landed Cost per SKU/Batch** for accurate profit margin reporting.
* **`FR-SUP-13` 3-Way Matching (PO vs. GRN vs. Supplier Invoice):** Automatically flag price variances, tax discrepancies, or quantity mismatches between what was ordered (PO), what arrived (GRN), and what the supplier billed (Purchase Invoice).

---

## 3. Enterprise Inventory & Warehouse Management (WMS)

### 3.1 Multi-Tier Unit of Measure (UOM) Architecture
Distribution requires buying in bulk, storing in cartons, and selling in mixed units (Cartons, Inner Boxes, Dozens, or Single Pieces).
* **`FR-INV-01` Dynamic UOM Conversion Hierarchy:** Each product can have multiple packaging levels with fixed conversion ratios, for example:
  * `1 Pallet` = `40 Master Cartons`
  * `1 Master Carton (Case)` = `12 Inner Boxes`
  * `1 Inner Box (Pack)` = `24 Pieces (Base Unit)`
* **`FR-INV-02` Dual/Split UOM Display & Entry:** Everywhere in the system (Desktop, Web, Mobile), users must be able to view and enter quantities in compound format (e.g., `5 Cartons + 8 Pieces`) while the core ledger tracks the atomic base unit seamlessly.
* **`FR-INV-03` Automatic Carton Breaking / Repacking:** When an order requires 5 Pieces and only full Master Cartons are in stock, the system automatically breaks 1 Master Carton into its base units without manual adjustment vouchers.
* **`FR-INV-04` Barcode Mapping per UOM:** Separate EAN/UPC barcodes for Single Piece, Inner Pack, and Master Carton so scanning a Master Carton barcode automatically adds `1 Carton` (e.g., 288 pieces).

### 3.2 Multi-Warehouse, Bin Locations & Stock Buckets
* **`FR-INV-05` Multi-Warehouse / Multi-Godown Hierarchy:** Support multiple physical warehouses, cold-storage rooms, retail showrooms, and **Mobile Warehouses (Van Sales Vehicles)**.
* **`FR-INV-06` Zone / Rack / Bin Location Mapping:** Within each warehouse, organize locations by `Zone -> Aisle -> Rack -> Shelf -> Bin` (e.g., `Z1-A02-R04-B01`) to guide warehouse pickers along the fastest walking path.
* **`FR-INV-07` Segregated Logical Stock States (Buckets):** At any moment, total inventory of a SKU is strictly partitioned into distinct states so non-saleable stock is never accidentally promised to customers:

```mermaid
flowchart LR
    TOTAL["Total Physical Inventory in Warehouse"]
    TOTAL --> SALE["1. Saleable / Available Stock\n(Ready for Order Allocation)"]
    TOTAL --> RES["2. Reserved / Allocated Stock\n(Locked by Confirmed Orders)"]
    TOTAL --> HOLD["3. Promo / Quota Hold Stock\n(Reserved for Specific Channels/Key Accounts)"]
    TOTAL --> QUAR["4. Quarantine / Pending Inspection\n(Customer Returns or GRN Disputes)"]
    TOTAL --> DMG["5. Damaged / Expired Stock\n(Awaiting Supplier Claim or Destruction)"]
    TOTAL --> FREE["6. Sample / Free Promotional Stock\n(Tracked Separately if Required)"]
```

### 3.3 Batch, Lot, Serial & Expiry Management (FEFO / FIFO)
* **`FR-INV-08` Strict FEFO (First-Expired, First-Out) Allocation:** By default, when an order is booked or invoiced, the system automatically allocates stock from the batch with the **earliest expiry date** (that still meets the customer's minimum acceptable shelf-life rule).
* **`FR-INV-09` FIFO (First-In, First-Out) for Non-Perishables:** For items without expiry dates, automatically allocate from the oldest received batch to prevent aging packaging.
* **`FR-INV-10` Batch-Specific Pricing & Margin Protection:** If Batch A was bought at $10 (MRP $15) and Batch B was bought after a price hike at $12 (MRP $18), the system tracks cost and selling price per batch so margins are never distorted.
* **`FR-INV-11` Proactive Expiry Radar & Liquidation Alerts:** Automated alerts at configurable thresholds (e.g., **180 days, 90 days, 60 days, 30 days before expiry**):
  * At 90 days: Alert management to launch a clearance Trade Scheme or push priority to Order Takers.
  * At 30 days (or custom threshold): Automatically move or flag batch for **Supplier Expiry Claim / Return** and block normal billing if expired.
* **`FR-INV-12` Optional Serial / IMEI Tracking:** For electronics, appliances, or batteries, track unique serial numbers from Supplier GRN -> Customer Invoice -> Warranty Claim.

### 3.4 Internal Stock Movements, Audits & Controls
* **`FR-INV-13` Inter-Warehouse Stock Transfer (GIT):** Two-step transfer with **Goods-In-Transit (GIT)** tracking:
  1. *Source Warehouse* issues Stock Transfer Out (stock moves to `In-Transit` bucket).
  2. *Destination Warehouse* verifies and posts Stock Transfer In (any transit shortage/damage is logged immediately).
* **`FR-INV-14` Cycle Counting & Physical Stock Audit (Mobile App):**
  * Support ABC classification (Count high-value/fast-moving 'A' items weekly, 'B' monthly, 'C' quarterly) without freezing the entire warehouse.
  * Warehouse staff scan bins and enter counts on the Mobile App; the system generates a **Stock Variance Report** (System Qty vs. Physical Qty) for manager approval before posting Stock Adjustment Entries.
* **`FR-INV-15` Bundle / Kit Assembly (BOM Lite):** Allow creating promotional festival packs or combo kits by combining multiple individual SKUs into a new composite SKU (and vice versa: disassembling unsold combo packs back into individual SKUs).

---

## 4. Platform-Specific Usage for Supplier & Inventory Module

| Feature Area | Desktop App | Web App | Mobile App |
| :--- | :--- | :--- | :--- |
| **Purchase Orders & Replenishment** | High-speed bulk PO creation, supplier ledger review | Automated reorder dashboard, remote PO approval | Instant push notification for urgent PO approval |
| **Goods Receipt (GRN)** | Full invoice data entry, landed cost allocation, barcode label printing | ASN review, discrepancy approval | **Primary floor tool:** Camera/Laser barcode scan, batch/expiry entry, damage photo capture |
| **Stock Transfers & Van Loading** | Print transfer challans & gate passes | Monitor inter-branch stock in transit | Scan items loaded into delivery vans; driver digital sign-off |
| **Stock Audit & Expiry Check** | Variance reconciliation & financial posting | Multi-warehouse stock health & near-expiry heatmaps | Walk-the-rack blind cycle counting & bin lookup |
