# 14 — Visual Working Flow & System Architecture Diagrams

> **Document Status:** Master Visual Architecture & End-to-End Operational Flow Guide  
> **Diagram Assets Folder:** `./diagrams/`  
> **Scope:** Visualizes how the entire **Enterprise Distribution & Hybrid POS (B2B + B2C) SaaS** operates from Upstream Suppliers & Company Depot Storage to Multi-Warehouse FEFO Inventory, Omnichannel Selling (POS, Order Taker, Van Sales, Self-Service App), Bidirectional Stock Claims, Roznamcha/Khata Finance, and the Unified TypeScript Offline-First Tech Stack.

---

## 1. Visual Diagram Image Gallery (`docs/diagrams/`)

| # | Diagram File | Format | Purpose |
| :--- | :--- | :--- | :--- |
| **1A** | **[01-end-to-end-business-working-flow.jpg](./diagrams/01-end-to-end-business-working-flow.jpg)** | High-Res Infographic (`.jpg`) | Executive 5-Stage Business Working Flow Overview |
| **1B** | **[01-end-to-end-business-working-flow.svg](./diagrams/01-end-to-end-business-working-flow.svg)** | Deep-Dive Vector Blueprint (`.svg`) | Zoomable End-to-End Operational Flow + Connected B2B Tenant Network |
| **2A** | **[02-unified-technical-system-architecture.jpg](./diagrams/02-unified-technical-system-architecture.jpg)** | High-Res Infographic (`.jpg`) | 4-Tier Cross-Platform Technical & Offline Sync Architecture |
| **2B** | **[02-unified-technical-system-architecture.svg](./diagrams/02-unified-technical-system-architecture.svg)** | Deep-Dive Vector Blueprint (`.svg`) | Zoomable Monorepo, Desktop/Mobile/Web, Sync & Hosting Blueprint |

---

## 2. Diagram 1: End-to-End Business Working Flow (How It Works)

### 2.1 High-Resolution Executive Working Flow Image
![End-to-End Business Working Flow Infographic](./diagrams/01-end-to-end-business-working-flow.jpg)

### 2.2 Detailed Vector Blueprint (All 5 Stages + Connected B2B Tenant Network)
![Detailed End-to-End Business Working Flow Vector Blueprint](./diagrams/01-end-to-end-business-working-flow.svg)

---

## 3. Master End-to-End Operational Flowchart (Interactive Mermaid)

```mermaid
flowchart TB
    subgraph Stage1["STAGE 1: UPSTREAM SUPPLIERS & COMPANY DEPOT HUB"]
        SUP["Supplier / Brand Principal"]
        PO["Smart Reorder & Purchase Order (PO)\n(Connected Network: Auto-Syncs as Sales Order)"]
        GRN["Blind Receiving (Mobile Barcode GRN)\n+ Batch/Expiry + Landed Cost (+Freight/Labor)"]
        DEPOT["Company Depot Hub ('Store for Company')\n- Mode A: 3PL / C&F Regional Dispatch (+Commission)\n- Mode B: Instant Conversion to Distributor Own Stock"]
        SUP --> PO --> GRN
        SUP --> DEPOT
    end

    subgraph Stage2["STAGE 2: MULTI-WAREHOUSE WMS, FEFO & SMART SOFT-LOCK"]
        UOM["Compound Multi-UOM Engine\n(Pallet -> Carton -> Inner Box -> Piece + Auto Carton Break)"]
        BUCKETS["Segregated Logical Stock Buckets:\n1. Saleable Own Stock  2. Company Depot Stock\n3. Soft-Locked Reserved  4. Van Stock\n5. Quarantine Inspection  6. Supplier Claim Pool"]
        FEFO["Strict FEFO Batch Allocation\n+ Proactive Expiry Radar (180/90/60/30 Days)"]
        SOFTLOCK["Smart Soft-Lock Reservation (Auto-Expiry Timer)\n+ Walk-In Cash POS Priority Override"]
        GRN --> UOM --> BUCKETS
        DEPOT --> BUCKETS
        BUCKETS --> FEFO & SOFTLOCK
    end

    subgraph Stage3["STAGE 3: OMNICHANNEL SELLING, MULTI-TIER PRICING & CREDIT GATE"]
        CH1["Channel 1: Physical Walk-In Counter POS\n(Desktop/Web F1-F10 Keyboard + Offline SQLite)"]
        CH2["Channel 2: Field Order Taker App\n(Offline Beat Plan, GPS Geofence Check-In)"]
        CH3["Channel 3: Van Sales Mobile App\n(Ex-Stock Spot Billing + Bluetooth Thermal Print)"]
        CH4["Channel 4: B2B Retailer & B2C End-User App\n(Branded QR Multi-Store Switcher + 1-Tap Reorder)"]
        PRICING["Multi-Tier Pricing + Floor Guard + Schemes:\n- End User (B2C MRP): Rs. 100 | VIP: Rs. 95\n- Business Retailer: Rs. 85 | Wholesaler: Rs. 78\n- Floor Price Guard (MSP) + Manager PIN\n- Auto Trade Schemes (12+1 Free, Slabs)"]
        CREDIT["4-Factor Credit Control Gate:\n1. Credit Limit  2. Max Aging Days\n3. Max Open Bills  4. Bounced Cheque Lock\n(Hold Queue -> 1-Tap Manager Override)"]
        FEFO & SOFTLOCK --> CH1 & CH2 & CH3 & CH4
        CH1 & CH2 & CH3 & CH4 --> PRICING --> CREDIT
    end

    subgraph Stage4["STAGE 4: DISPATCH, e-POD DELIVERY & BIDIRECTIONAL STOCK CLAIMS"]
        DISPATCH["Consolidated Route Load Sheet\n& Master Bin/FEFO Pick List"]
        EPOD["Driver Delivery App (e-POD):\nCustomer OTP / Signature + Empty Crates Return"]
        DOWN_CLM["Downstream Customer Claims (Dual-Mode):\n- Mode 1: Instant Spot Exchange/Deduct (POS & Van <= Limit)\n- Mode 2: RMA Pickup -> Warehouse Quarantine Inspection\n(Anti-Fraud Batch Check + Pro-Rata Scheme Clawback)"]
        UP_CLM["Upstream Supplier Claim Recovery:\nPools Market Returns + GRN Shortages + Free Schemes\n-> 1-Click Supplier Claim Dossier & Debit Note"]
        CREDIT --> DISPATCH --> EPOD
        EPOD --> DOWN_CLM
        CH1 & CH3 --> DOWN_CLM
        DOWN_CLM -->|"Good Stock Restocked"| BUCKETS
        DOWN_CLM -->|"Damaged / Expired / Scheme Pool"| UP_CLM
        UP_CLM -->|"Debit Note & Destruction Cert"| SUP
    end

    subgraph Stage5["STAGE 5: SIMPLE ROZNAMCHA / KHATA & AUTOMATED DOUBLE-ENTRY GL"]
        EOD["Field Collections (Instant WhatsApp Receipt)\n+ Cashier EOD Denomination Count + PDC Cheque Vault"]
        ROZNAMCHA["Simple Operational Screens (Zero Jargon):\n- Daily Roznamcha (Cash-In / Cash-Out Daybook)\n- Customer AR Khata & Supplier AP Khata"]
        GL["Automated Double-Entry Accounting Engine:\nAuto-Posts Balanced Debit/Credit Journals ->\nLive Trial Balance, P&L, Balance Sheet & BI"]
        CH1 & EPOD & DOWN_CLM & UP_CLM --> EOD --> ROZNAMCHA --> GL
    end
```

---

## 4. Diagram 2: Unified Cross-Platform Technical & Offline-First Architecture

### 4.1 High-Resolution Technical Architecture Image
![Unified Cross-Platform Technical Architecture Infographic](./diagrams/02-unified-technical-system-architecture.jpg)

### 4.2 Detailed Technical & Hosting Vector Blueprint
![Detailed Unified Technical Architecture Vector Blueprint](./diagrams/02-unified-technical-system-architecture.svg)

---

## 5. Step-by-Step Sequence Flow: How a Transaction Works End-to-End

```mermaid
sequenceDiagram
    autonumber
    actor Sup as Supplier / Principal
    participant WMS as Warehouse & GRN (Mobile/Desktop)
    participant Core as Shared Core Engine (@dms/core-engine)
    actor Buyer as Buyer (POS / Order Taker / B2B App)
    participant Driver as Driver e-POD & Claims
    participant Fin as Roznamcha, Khata & Auto GL

    Sup->>WMS: Ships Goods (or Company Depot Consignment Stock)
    WMS->>Core: Blind Barcode GRN + Batch/Expiry + Landed Cost
    Core-->>WMS: Updates SALEABLE or COMPANY_DEPOT Bucket (Strict FEFO)

    Buyer->>Core: Places Order (Walk-In POS, Offline Order Taker Beat, or QR App)
    Core->>Core: Resolves Tier Price (Rs. 100 / 85 / 78), Floor Guard & 12+1 Scheme
    Core->>Core: Places Smart Soft-Lock on FEFO Batch & Runs 4-Factor Credit Gate
    alt Walk-In POS Counter Sale
        Core-->>Buyer: Prints 80mm Thermal Receipt Instantly (Works Offline via SQLite)
    else Route Delivery Order (Order Taker / B2B App)
        Core-->>WMS: Generates Consolidated Route Load Sheet & Master Pick List
        WMS->>Driver: Dispatches Truck with Invoices & Returnable Crates
        Driver->>Buyer: Delivers Goods + Captures Customer OTP / Signature e-POD
    end

    opt Stock Return or Damaged/Expired Claim
        Buyer->>Driver: Initiates Return (Scan Batch Barcode + Live Watermarked Photo)
        Driver->>Core: Validates Batch Ownership & Pro-Rata Scheme Clawback
        Core-->>Buyer: Instant Spot Settlement (<= Limit) OR Quarantine Inspection CN
        Core-->>Sup: Compiles Upstream Supplier Claim Dossier & Debit Note
    end

    Driver->>Fin: EOD Cashier Denomination Handover & PDC Cheque Deposit
    Fin->>Core: Updates Daily Roznamcha & Customer/Supplier Khata
    Core-->>Fin: Auto-Posts Balanced Double-Entry GL (Trial Balance, P&L, Balance Sheet)
```
