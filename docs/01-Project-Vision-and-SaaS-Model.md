# 01 — Project Vision, SaaS Model & Cross-Platform Architecture (Desktop, Mobile, Web)

> **Document Status:** Initial Research & Requirements Specification (Phase 1 — Business & Functional Requirements)  
> **Scope:** Enterprise Multi-Tenant Distribution Management System (DMS) SaaS  
> **Focus:** Pure business, operational, and functional requirements (Tech-stack agnostic)

---

## 1. Executive Summary & Industry Research

Modern wholesale and enterprise distribution businesses operate in a high-volume, thin-margin, and logistically complex environment. Whether distributing Fast-Moving Consumer Goods (FMCG), pharmaceuticals, electronics, building materials, food & beverage, or industrial supplies, distributors sit at the critical junction between **Upstream Suppliers (Manufacturers / Brand Principals / Importers)** and **Downstream Customers (Retailers, Wholesalers, Sub-Distributors, Institutional Buyers, and Modern Trade)**.

### 1.1 Core Industry Pain Points Identified in Research
1. **Fragmented Ordering Channels:** Field order takers book orders on paper or disconnected apps, while customers call/message on WhatsApp to place or modify orders, leading to duplicate entries, missed items, and stock allocation conflicts.
2. **Inventory Blind Spots & Expiry Leakage:** Lack of real-time batch/lot tracking and strict **FEFO (First-Expired, First-Out)** enforcement causes near-expiry stock to sit in the back of the warehouse while newer stock is sold—resulting in massive write-offs.
3. **Claims Revenue Leakage (The "Silent Profit Killer"):** Distributors lose 2%–6% of net margins because customer returns (damaged/expired stock) and promotional free goods given to customers are not systematically tracked back to upstream suppliers for reimbursement.
4. **Uncontrolled Credit Exposure:** Order takers continue booking orders for overdue customers without real-time visibility into bounced cheques, aging invoices, or credit limits.
5. **Dispatch & Cash Reconciliation Delays:** Manual load sheets, untracked partial deliveries, and delayed end-of-day (EOD) cash/stock reconciliation by drivers and van salesmen lead to pilferage and accounting discrepancies.

### 1.2 The Vision
Build a **Unified, White-Label Multi-Tenant Enterprise Distribution & Hybrid POS SaaS Platform** that any Company, Distributor, Super-Wholesaler, or Retail Mart can brand with their own **Company Name, Logo, and Configuration**. It seamlessly connects:
* **Upstream Suppliers & Principal Companies** (including **Company Depot / Consignment Storage**, where a Company stores its own stock inside a trusted Distributor's warehouse for faster regional dispatch),
* **Multi-Tier Buyers** (**Wholesalers, Business Retailers, and End Users/Consumers**) with automatic **Tiered Pricing** (e.g., End User = Rs. 100, Business Retailer = Rs. 85, Wholesaler = Rs. 78),
* **Omnichannel Selling & Ordering** (**Physical Walk-In Counter POS**, **Mobile/Web Self-Service Accounts for both Retailers and End Users**, **Field Order Takers / Salesmen**, and **Van Sales**), and
* **Bidirectional Stock Claims & Returns** across **Desktop, Web, and Mobile**.

---

## 2. End-to-End Ecosystem Ecosystem Flow

```mermaid
flowchart LR
    subgraph Upstream["Upstream (Suppliers / Principals)"]
        SUP["Suppliers / Manufacturers"]
    end

    subgraph CoreSaaS["Enterprise Distribution SaaS (Tenant Organization)"]
        PROC["Procurement & GRN"]
        WMS["Multi-Warehouse Inventory\n(Batch, Expiry, Multi-UOM)"]
        SCH["Pricing, Trade Schemes\n& Credit Control Engine"]
        DSP["Load Planning, Dispatch\n& Delivery (e-POD)"]
        CLM["Bidirectional Stock Claims\n(Customer RMA & Supplier Debit)"]
        FIN["Invoicing, Collections\n& AR/AP Ledgers"]
    end

    subgraph OrderChannels["Omnichannel Order Capture"]
        OT["Order Taker App\n(Field Beat / Van Sales)"]
        B2B["Customer Self-Service\n(B2B Mobile & Web Portal)"]
        DESK["Back-Office Billing Desk\n(Desktop / Tele-Sales)"]
    end

    subgraph Downstream["Downstream (Customers)"]
        CUST["Retailers / Wholesalers /\nKey Accounts"]
    end

    SUP -->|"1. Supply Stock / ASN / Invoices"| PROC
    PROC -->|"2. Putaway & Batch Entry"| WMS
    WMS -->|"3. Live Stock Availability"| SCH
    OT -->|"4a. Field Orders"| SCH
    B2B -->|"4b. Self-Service Orders"| SCH
    DESK -->|"4c. Counter/Phone Orders"| SCH
    SCH -->|"5. Approved & Allocated Orders"| DSP
    DSP -->|"6. Physical Delivery + e-POD"| CUST
    CUST -->|"7. Payments & Stock Claims/Returns"| CLM
    CLM -->|"8a. Customer Credit Note / Replacement"| FIN
    CLM -->|"8b. Supplier Claim & Debit Note"| SUP
    CUST -->|"9. Direct Orders & Ledger View"| B2B
    OT <-->|"Beat Visits & Collections"| CUST
```

---

## 3. SaaS Multi-Tenancy & Organizational Hierarchy Requirements

Because the software will operate as a **B2B SaaS Product**, it must support businesses ranging from a single-warehouse local distributor to a nationwide enterprise distributor managing multiple brands and branches.

### 3.1 Multi-Tenant Hierarchy
* **`FR-SAAS-01` Tenant Isolation:** Each subscribing distribution company operates in a completely isolated tenant workspace with its own master data (products, suppliers, customers, warehouses, staff, financials, and configurations).
* **`FR-SAAS-02` Multi-Company / Multi-Branch Support:** A single Enterprise Tenant can configure multiple legal entities (companies), regional branches, and multiple warehouses/godowns under one umbrella account, with consolidated or branch-level reporting.
* **`FR-SAAS-03` Multi-Division / Principal Segregation:** Distributors often handle multiple suppliers/brands (e.g., Division A: Beverages, Division B: Personal Care). The system must allow assigning specific Order Takers, Warehouses, Price Lists, and Credit Limits to specific Divisions or across all Divisions.
* **`FR-SAAS-04` Subscription Tiers & Modular Feature Gating:** The SaaS platform Owner (Super Admin) can package modules into plans (e.g., *Starter, Professional, Enterprise*) and meter usage by:
  * Number of active Warehouses / Branches
  * Number of Field Users (Order Takers / Van Sales / Drivers)
  * B2B Customer Portal activation
  * Advanced Claims & Scheme Engine activation
* **`FR-SAAS-05` Configurable Business Rules per Tenant:** Every distributor works slightly differently. Tenants must be able to toggle workflow rules without code changes:
  * Allow/Block negative inventory billing
  * Strict FEFO vs. Manual batch selection at billing
  * Auto-approve vs. Supervisor-approve B2B Customer orders
  * Credit limit hard-block vs. soft-warning with override
  * Tax regime configuration (GST / VAT / Sales Tax / Withholding Tax)
* **`FR-SAAS-06` Connected B2B Tenant Network + Standalone Mode (Locked Decision #1):**
  * Any subscribing business (Company/Manufacturer, Distributor, Wholesaler, or Retail Shop) can operate 100% **Standalone**, OR link their tenant account with their upstream Suppliers and downstream Distributors/Retailers who also use the SaaS via a **Partner Connection Code / Invite**.
  * When two tenants are linked:
    * A **Purchase Order (PO)** created by a Retailer or Distributor automatically lands as an incoming **Sales Order** in their Supplier/Distributor's workspace.
    * A **Dispatch / Invoice** sent by the upstream tenant automatically generates a **Pre-Filled 1-Click GRN** (with exact batch numbers, expiry dates, and prices) in the receiving tenant's warehouse queue.
    * **Company Depot Stock** stored at a linked Distributor's warehouse is visible in real time to both the Principal Company and the Distributor.
* **`FR-SAAS-07` Multi-Store Switcher, Branded QR Deep-Links & Dedicated White-Label Apps (Locked Decision #7):**
  * End Users and Business Retailers can scan a Store/Distributor's **QR Code** or click a branded link to immediately load that business's logo, theme, catalog, and tier prices.
  * If a Business Retailer purchases from multiple Distributors running on the SaaS, the Retailer can **switch between all their connected Distributors inside a single app** (or place orders to each seamlessly), while Enterprise tenants also have the option to publish a dedicated standalone White-Label App on Google Play / Apple App Store.

---

## 4. User Personas & Role Matrix

| Role / Persona | Primary Responsibility | Primary Platforms |
| :--- | :--- | :--- |
| **1. SaaS Super Admin** | Manages tenant subscriptions, billing, feature flags, system health, and onboarding. | Web |
| **2. Distributor Owner / CEO** | Monitors profitability, cash flow, sales velocity, stock valuation, and high-level approvals. | Web, Mobile |
| **3. Operations / Back-Office Manager** | Manages master data, trade schemes, pricing, route plans, order approvals, and dispatch planning. | Desktop, Web |
| **4. High-Speed Billing Operator** | Generates bulk invoices, counter sales, load sheets, and gate passes rapidly using keyboard shortcuts. | Desktop (Primary), Web |
| **5. Procurement / Purchase Officer** | Manages suppliers, raises Purchase Orders (POs), tracks incoming shipments, and verifies supplier bills. | Desktop, Web |
| **6. Warehouse / Inventory Manager (Storekeeper)** | Handles GRN receiving, barcode/batch scanning, putaway, picking, cycle counts, and quarantine stock. | Mobile (Handheld/Phone), Desktop/Web |
| **7. Order Taker (Sales Booker)** | Visits assigned retail outlets on a daily beat (route), checks shop stock, books orders, logs collections/claims. | Mobile (Offline-First) |
| **8. Van Salesman (Ex-Stock Seller)** | Carries stock in a vehicle, sells on the spot, prints thermal invoices, collects cash, reconciles EOD. | Mobile + Bluetooth Printer |
| **9. Delivery Driver / Dispatch Staff** | Delivers pre-booked orders along a route, captures e-POD (OTP/Signature/Photo), handles spot returns & cash. | Mobile |
| **10. Claims & Returns Officer** | Inspects returned/damaged goods, approves customer credit notes, compiles & submits upstream supplier claims. | Desktop, Web, Mobile (for inspection photos) |
| **11. Finance / Cashier / Accountant** | Verifies daily salesman cash handovers, manages cheques/PDCs, reconciles customer/supplier ledgers. | Desktop, Web |
| **12. B2B Customer (Retailer / Wholesaler)** | Browses catalog, checks live schemes, places self-service orders, tracks delivery, views ledger, raises claims. | Mobile App, Web Portal |
| **13. Supplier / Principal Portal User (Optional)** | Views secondary sales reports (if permitted by distributor), reviews & settles distributor stock claims/POs. | Web Portal |

---

## 5. Cross-Platform Strategy: Desktop, Mobile, and Web Requirements

A core requirement of this project is that the platform works seamlessly across **Desktop, Mobile, and Web**, tailored to the physical environment of each user.

```mermaid
flowchart TD
    subgraph Desktop["Desktop Application (Windows / macOS)"]
        D1["High-Speed Keyboard-Driven Billing & Counter POS"]
        D2["Offline-Resilient Local Caching for Uninterrupted Invoicing"]
        D3["Direct Hardware Integration (Thermal/Dot-Matrix/Laser Printers, Barcode Scanners)"]
        D4["Bulk Data Operations, Multi-Tab Ledger & ERP Administration"]
    end

    subgraph Web["Web Application (Browser — Responsive)"]
        W1["Zero-Install Access for Owners, Managers, Finance & Multi-Branch Admins"]
        W2["B2B Customer Self-Service Web Storefront & Bulk Cart Ordering"]
        W3["Supplier / Principal Collaboration & Claim Settlement Portal"]
        W4["Executive Analytics, BI Dashboards & SaaS Tenant Administration"]
    end

    subgraph Mobile["Mobile Application (Android / iOS)"]
        M1["Order Taker App (Offline-First Beat Plan, GPS Check-In, Quick Order Grid)"]
        M2["B2B Customer App (One-Tap Reorder, Push Notifications, Claim Photo Upload, Ledger)"]
        M3["Delivery & Van Sales App (Route Navigation, e-POD, Spot Billing, Bluetooth Printing)"]
        M4["Warehouse Companion App (Camera/Laser Barcode Scan for GRN, Picking & Stock Audit)"]
    end

    Desktop <-->|"Real-Time & Offline-Sync Cloud Core"| Cloud(("Unified Enterprise\nDistribution SaaS Core"))
    Web <-->|"Real-Time Cloud Access"| Cloud
    Mobile <-->|"Offline-First Sync & Push Alerts"| Cloud
```

### 5.1 Desktop Platform Requirements (Power-User & Warehouse Desk)
In distribution houses, billing operators and accountants process hundreds or thousands of multi-line invoices daily. A standard mouse-heavy interface is too slow for them.
* **`FR-PLT-DESK-01` Keyboard-First Navigation:** Complete invoice creation, PO entry, receipt voucher entry, and ledger lookup must be operable 100% via keyboard (Tab, Enter, Function keys `F1`–`F12`, quick SKU search popups) without touching the mouse.
* **`FR-PLT-DESK-02` Local Offline Resilience:** If the warehouse internet drops during peak morning dispatch hours, the Desktop app must continue allowing billing, load-sheet generation, and printing from cached stock/customer data, syncing automatically once connectivity returns.
* **`FR-PLT-DESK-03` Direct Printing & Peripheral Support:** Instant silent printing (without browser print dialog delays) to Dot-Matrix (for multi-ply carbon invoices), Thermal Receipt printers, A4/A5 Laser printers, and USB/Wireless Barcode Scanners.
* **`FR-PLT-DESK-04` Multi-Window / Multi-Tab Workspace:** Ability to keep Customer Ledger open in one tab, Live Inventory in another, and Order Processing in a third simultaneously.

### 5.2 Mobile Platform Requirements (Field Force, Warehouse Floor & B2B Customers)
Mobile is the lifeline for field staff and retail shopkeepers.
* **`FR-PLT-MOB-01` True Offline-First Architecture for Field Staff:** Order Takers and Van Salesmen frequently enter basements, rural markets, or dense wholesale markets with zero cellular signal. The mobile app must pre-sync the day's Beat Plan, Product Catalog, Live Stock snapshot, Active Schemes, and Customer Credit/Ledger balances so orders can be booked offline and queued for automatic background sync.
* **`FR-PLT-MOB-02` GPS, Geofencing & Timestamp Verification:** Capture GPS coordinates during Order Taker shop visits (identifying "At-Shop" vs. "Off-Site/Fake" check-ins) and Delivery Driver e-POD drop-offs.
* **`FR-PLT-MOB-03` Camera, Barcode & Media Capture:**
  * Scan product barcodes/QR codes during GRN, stock audits, order taking, or customer reordering.
  * Capture time-stamped, geo-tagged photos/videos of damaged or expired stock when raising a **Stock Claim** (preventing fraudulent gallery uploads if restricted by policy).
* **`FR-PLT-MOB-04` Portable Bluetooth Thermal Printing:** Van Salesmen and Collection Agents must be able to print 2-inch/3-inch invoices, payment receipts, and return acknowledgments on the spot.
* **`FR-PLT-MOB-05` Lightweight B2B Customer Experience:** For retailers/customers, the mobile app must feel as simple as modern e-commerce (visual product cards, voice/barcode search, "Repeat Last Order" button, WhatsApp/Push notifications for order dispatch and scheme alerts).

### 5.3 Web Platform Requirements (Anywhere Management & B2B Portal)
* **`FR-PLT-WEB-01` Full Administrative Parity:** Everything available on Desktop (except local hardware-specific offline caching) must be accessible via any modern browser on Laptop, Tablet, or PC for managers working remotely or traveling.
* **`FR-PLT-WEB-02` B2B Customer Web Portal:** Larger wholesalers, supermarkets, institutional buyers, and pharmacies often order from a PC at their counter. The Web B2B portal must support both visual catalog browsing and a **"Quick Matrix / Spreadsheet Order Pad"** (where buyers can rapidly type quantities or upload a CSV/Excel order list).
* **`FR-PLT-WEB-03` Real-Time Executive Command Center:** Live map tracking of field order takers and delivery vehicles, real-time sales ticker, pending approvals queue, and financial health metrics.

---

## 6. Module Map of the Documentation Suite

To keep requirements organized and actionable, the complete research and specification is divided into twelve core documents inside `docs/`:

0. **[00-Master-Implementation-and-Documentation-Plan.md](./00-Master-Implementation-and-Documentation-Plan.md)** — Master Documentation Index, Locked-In Architectural Decisions, and Roadmap.
1. **[01-Project-Vision-and-SaaS-Model.md](./01-Project-Vision-and-SaaS-Model.md)** *(This Document)* — Vision, White-Label SaaS Multi-Tenancy, Connected B2B Network, Personas, and Desktop/Mobile/Web Architecture.
2. **[02-Supplier-Procurement-and-Inventory-Management.md](./02-Supplier-Procurement-and-Inventory-Management.md)** — Stocks coming from Suppliers, Procurement, GRN, Multi-Warehouse Inventory, Batch/Expiry (FEFO), and Multi-UOM.
3. **[03-Customer-OrderTaker-and-B2B-Ordering.md](./03-Customer-OrderTaker-and-B2B-Ordering.md)** — Customer Management, Order Taker (SFA), Customer Self-Service Ordering (Mobile/Web), Smart Soft-Lock Reservation, Van Sales, Trade Schemes, and Dispatch/Delivery.
4. **[04-Stock-Claims-and-Returns-Management.md](./04-Stock-Claims-and-Returns-Management.md)** — Comprehensive Downstream (Dual-Mode Instant POS/Van vs. Warehouse Inspection) & Upstream (Distributor-to-Supplier) Claims, Returns (RMA), Inspections, and Settlements.
5. **[05-Finance-Analytics-and-Additional-Modules.md](./05-Finance-Analytics-and-Additional-Modules.md)** — Simple Roznamcha/Khata UI + Automated Double-Entry Accounting Engine, Credit Control, Collections, Cashier Reconciliation, Returnable Assets (Crates/Bottles), Targets/Commissions, and BI Analytics.
6. **[06-POS-MultiTier-Pricing-and-Company-Depot-Hub.md](./06-POS-MultiTier-Pricing-and-Company-Depot-Hub.md)** — White-Label Company Branding, Hybrid Physical & Online POS, Multi-Tier Buyer Pricing + Floor Bargaining, and Company-Owned Depot / Consignment Storage Hub.
7. **[07-Master-Data-Model-and-ERD-Blueprint.md](./07-Master-Data-Model-and-ERD-Blueprint.md)** — Complete Logical Data Model & Entity-Relationship Diagrams (ERD) across all 7 Enterprise Domains.
8. **[08-Screen-by-Screen-UI-UX-and-Wireframe-Specs.md](./08-Screen-by-Screen-UI-UX-and-Wireframe-Specs.md)** — Screen-by-Screen Wireframes, Keyboard Shortcuts & Functional Specs across Desktop, Mobile, and Web.
9. **[09-End-to-End-User-Stories-and-Acceptance-Criteria.md](./09-End-to-End-User-Stories-and-Acceptance-Criteria.md)** — Role-by-Role User Stories (`As a... I want...`) and `Given / When / Then` Acceptance Criteria.
10. **[10-Edge-Case-Matrix-and-Business-Rule-Scenarios.md](./10-Edge-Case-Matrix-and-Business-Rule-Scenarios.md)** — 50+ Real-World Distribution & POS Edge Cases with Worked Financial & Inventory Examples (in Rs.).
11. **[11-Operational-Playbooks-Print-Templates-and-Notifications.md](./11-Operational-Playbooks-Print-Templates-and-Notifications.md)** — Daily SOP Playbooks, Thermal/A4 Print Layouts, Load Sheets, Claim Dossiers & WhatsApp/SMS Notification Templates.
12. **[12-Technical-Architecture-Tech-Stack-and-Hosting-Guide.md](./12-Technical-Architecture-Tech-Stack-and-Hosting-Guide.md)** — Unified TypeScript Tech Stack (Desktop, Mobile, Web), Offline-First Sync Engine & $0-to-Enterprise Hosting Guide.
13. **[13-Phased-Engineering-and-Build-Roadmap.md](./13-Phased-Engineering-and-Build-Roadmap.md)** — 7-Phase Engineering & Product Build Roadmap, Monorepo Structure & Shippable Milestones.
