# 11 — Daily Operational Playbooks, Print Layouts & Notification Specifications

> **Document Status:** Initial Research & Operational Specification  
> **Scope:** Standard Operating Procedures (SOPs) for a Day in the Life of a Distributor/Store, Exact Print Layouts (Thermal POS, Wholesale A4 Invoice, Load Sheet, Claim Dossier), and WhatsApp/SMS/Push Notification Templates

---

## 1. Daily Operational Playbook ("Day in the Life" SOP)

```mermaid
flowchart LR
    MORN["1. Morning (8:00 AM)\n- POS Shift Open\n- Order Taker Offline Sync\n- Van Sales Loading\n- Route Truck Dispatch"]
    MID["2. Mid-Day (10:00 AM - 5:00 PM)\n- Counter POS (B2C + B2B)\n- Beat Order Booking\n- Self-Service App Orders\n- Supplier Blind GRN & Depot"]
    EVE["3. Evening (5:30 PM - 8:00 PM)\n- Driver & Van Return\n- Quarantine Return Check\n- Cashier EOD Handover\n- Roznamcha & Z-Report Close"]

    MORN --> MID --> EVE
```

### 1.1 Morning Routine (8:00 AM – 10:00 AM)
1. **Counter POS Shift Opening (`Screen D-01`):**
   * Cashier logs in, counts Opening Float Cash in drawer (e.g., `Rs. 10,000`), and opens `POS Shift #104`.
2. **Route Dispatch of Yesterday's Pre-Booked Orders (`Screen D-02`):**
   * Warehouse Manager generates **Consolidated Route Load Sheets** for today's delivery trucks.
   * Pickers pull stock by **Rack/Bin & FEFO Batch**, load the truck, and the Delivery Driver signs off digitally on `Screen M-03`.
3. **Van Sales Loading & Order Taker Sync (`Screen M-01`):**
   * Van Salesmen receive their morning vehicle stock transfer (`Main Warehouse -> Van Virtual Warehouse`).
   * Field Order Takers open their Mobile App, which automatically caches today's Beat Plan, live stock snapshot, active schemes, and customer Khata balances for **100% Offline Readiness**.

### 1.2 Mid-Day Operations (10:00 AM – 5:30 PM)
1. **Physical Counter POS Sales:**
   * Walk-in End Users buy at **Rs. 100 (MRP)**; walk-in Retailers/Wholesalers show their phone/code and buy at **Rs. 85 / Rs. 78** with instant thermal or A4 printing.
2. **Omnichannel Order Capture:**
   * Order Takers visit shops on their beat, check in via GPS, book orders, log collections, and record customer stock claims.
   * Retailers and End Users place direct orders on the **Mobile/Web App (`Screen M-02`)**; stock is automatically **Soft-Locked**.
3. **Inbound Supplier Shipments & Company Depot Operations (`Screen D-03`):**
   * Warehouse staff perform **Blind Barcode Counts** on arriving supplier trucks, logging any shortage/damage into the Upstream Claim Pool.
   * If a partnering Principal Company sends **Company Depot Stock ("Store for Company")** or issues a **Mode A C&F Dispatch Instruction**, warehouse staff process it from the `COMPANY_DEPOT_CONSIGNMENT` bucket.

### 1.3 Evening Settlement & Closing (5:30 PM – 8:30 PM)
1. **Return & Quarantine Gate-In:**
   * Delivery Drivers and Van Salesmen unload any **Customer Claim Returns (RMA)**, **Spot Rejected Items**, and **Returned Empty Crates/Bottles** at the warehouse gate.
   * Claims Officer inspects Quarantine items (`Screen M-03`) and approves Customer Credit Notes or routes damaged/expired items to the **Upstream Supplier Claim Dossier**.
2. **Cashier EOD Handover & Roznamcha Closing (`Screen D-04`):**
   * Each Driver, Van Salesman, and Order Taker hands over collected cash and Post-Dated Cheques (PDCs) to the Cashier.
   * Cashier enters currency note denominations, places cheques into the **PDC Vault**, closes the POS Shift (**Z-Report**), and locks the **Daily Roznamcha**.

---

## 2. Standardized Print & Document Layout Specifications

Every tenant can customize their Logo, Company Name, Header, and Footer (`FR-WL-02`), while the system provides the following standardized layouts:

### 2.1 Layout `P-01`: 80mm Thermal Receipt (Dual Mode: End-User vs. Retailer/Wholesale)

```text
================================================
          [TENANT LOGO: ABC MART & DIST.]
       Main Boulevard, Commercial Area, City
         Phone: 0300-1112233 | NTN: 1234567
================================================
Bill No: INV-2026-88412     Date: 05-Nov-26 14:22
Counter: POS-01             Cashier: Ali
Customer: Al-Madina Store   Tier: RETAILER (B2B)
------------------------------------------------
Item / Batch          Qty    Rate   Disc   Total
------------------------------------------------
1. Cooking Oil 1L (B#09 Exp:12/27)
   2 Ctn (24 Pc)       24   85.00   0.00   2,040
   + SCHEME FREE:       2   FREE    0.00       0
2. Tea Pack 450g (B#14 Exp:09/27)
   10 Piece            10  450.00  10.00   4,400
------------------------------------------------
Total Items: 2 (Total Units: 36)
Gross Amount:                         Rs. 6,540
Trade Scheme & Bargain Savings:     - Rs.   270
Spot Damaged Return Adjusted:       - Rs.   200
GST / Tax Included:                   Rs.   268
------------------------------------------------
NET PAYABLE:                          Rs. 6,070
------------------------------------------------
Cash Paid:                            Rs. 4,000
Added to Retailer Credit Khata:       Rs. 2,070
------------------------------------------------
KHATA SUMMARY (Al-Madina Store):
  Previous Balance:                   Rs. 18,000
  Current Bill Credit:              + Rs.  2,070
  New Closing Khata Balance:          Rs. 20,070
================================================
     [QR CODE: SCAN TO REORDER OR VIEW KHATA]
       Powered by [Tenant Custom Branding]
================================================
```
*(Note: When printed for an **End User [B2C]**, the `Tier: RETAILER` badge and `KHATA SUMMARY` block are automatically omitted, and item savings show `"You Saved Rs. X compared to MRP!"`).*

---

### 2.2 Layout `P-02`: Consolidated Route Load Sheet & Warehouse Pick List

Used by warehouse pickers and truck drivers every morning to load a single vehicle covering 20–50 retail shops on a beat:

```text
====================================================================================================
                  CONSOLIDATED ROUTE LOAD SHEET & WAREHOUSE GATE PASS
Load Sheet #: LS-2026-0419        Date: 05-Nov-2026          Route/Beat: Beat-04 (East Market)
Vehicle: Loader #LHR-4455         Driver: Kamran             Total Invoices: 28 Shops
Total Weight: 1,140 kg            Total Cartons: 94 Ctns + 18 Loose Pcs
====================================================================================================
WAREHOUSE PICKING SEQUENCE (Sorted by Zone/Rack & Strict FEFO Batch):
----------------------------------------------------------------------------------------------------
Bin Loc    | Product Name         | Batch & Expiry | Billed Qty     | Scheme Free | TOTAL TO LOAD
-----------|----------------------|----------------|----------------|-------------|-----------------
Z1-R01-B02 | Cooking Oil 1L       | B#09 (12/2027) | 40 Ctns + 6 Pc | + 3 Ctns    | 43 Ctns + 6 Pc
Z1-R04-B01 | Tea Pack 450g        | B#14 (09/2027) | 15 Ctns + 0 Pc |   0         | 15 Ctns + 0 Pc
Z2-R02-B05 | Mango Juice 250ml*   | B#04 (12/2026) | 36 Ctns + 12Pc | + 3 Ctns    | 39 Ctns + 12 Pc
  └─ *Note: Includes 10 Ctns from [Company Depot Bucket - Mode A C&F Dispatch]
----------------------------------------------------------------------------------------------------
RETURNABLE EMPTIES TO COLLECT ON ROUTE TODAY: 42 Empty Plastic Crates (Across 6 Shops)
RMA CLAIM PICKUPS SCHEDULED ON ROUTE TODAY:   3 Shops (RMA-102, RMA-105, RMA-109)
----------------------------------------------------------------------------------------------------
Warehouse Storekeeper Sign: _______________    Driver Sign: _______________    Gate Security: ______
====================================================================================================
```

---

### 2.3 Layout `P-03`: Upstream Supplier Claim Dossier & Destruction Certificate

Generated with 1 click (`FR-CLM-SUP-06`) to recover money from Manufacturers/Suppliers:
* **Section 1 (Cover Summary):** Supplier Name, Claim Period, Claim Category (`Scheme Free Goods Reimbursement`, `Market Expired/Damaged Returns`, `Inbound GRN Shortages`, or `Company Depot Expiry`), Total Claimed Amount, and Associated Debit Note `#DN-2026-088`.
* **Section 2 (Invoice-by-Invoice Audit Table):** Exact Date, Retailer Name, Invoice #, Batch #, Billed Qty, Free Scheme Qty Issued / Damaged Qty Returned, and Claim Value.
* **Section 3 (Evidence Appendix & Destruction Certificate):** Timestamped, geo-tagged photos of damaged/expired batches and dual digital signature blocks for the **Distributor Claims Manager** and **Visiting Company/Supplier Representative**.

---

## 3. Automated Omnichannel Notification Matrix (WhatsApp, SMS & In-App Push)

To eliminate fraud and keep Customers, Retailers, and Suppliers informed in real time, the platform triggers automated notifications branded with the Tenant's name:

| Trigger Event | Recipient | Channel | Message Template (Dynamic Variables) |
| :--- | :--- | :--- | :--- |
| **1. Field Cash / Cheque Collection Logged** (`FR-FIN-04`) | Customer / Retailer | WhatsApp + SMS + App Push | *"[Tenant Name]: Provisional Receipt #{receipt_no}. We have received Rs. {amount} ({mode}) via {staff_name} on {date}. Your updated Khata balance is Rs. {new_balance}."* |
| **2. Order Dispatched + Delivery OTP** (`FR-DSP-03`) | Customer / Retailer | WhatsApp + SMS + App Push | *"[Tenant Name]: Your Order #{order_no} (Rs. {net_amount}) is out for delivery with {driver_name} ({driver_phone}). Share Delivery OTP **{otp_code}** upon receiving goods."* |
| **3. Stock Claim / Return Picked Up** (`FR-CLM-CUS-07`) | Business Retailer | WhatsApp + App Push | *"[Tenant Name]: Return Pickup Receipt #{rma_no}. Driver {driver_name} has collected {item_count} claimed items for warehouse inspection. You will be notified once your Credit Note is issued."* |
| **4. Claim Approved & Credit Note Issued** | Business Retailer | WhatsApp + App Push | *"[Tenant Name]: Good news! Your Stock Claim #{rma_no} has been approved for Rs. {cn_amount}. Credit Note #{cn_no} has been credited to your Khata."* |
| **5. Credit Hold / Override Request** (`FR-FIN-02`) | Distributor Sales Manager | Mobile App Push | *"Credit Approval Needed: Order #{order_no} (Rs. {amount}) for {shop_name} is on Credit Hold (Exceeds limit by Rs. {excess}). Tap to Review & 1-Click Override."* |
| **6. Post-Dated Cheque (PDC) Bounce Alert** (`EC-11`) | Customer + Order Taker + Owner | WhatsApp + SMS + App Push | *"[Tenant Name] URGENT: Cheque #{cheque_no} for Rs. {amount} has been dishonored by the bank. Pending dispatches are paused. Please contact accounts immediately."* |
| **7. Connected Network PO Received** (`FR-SAAS-06`) | Upstream Distributor / Supplier | Web + Mobile Push | *"New Connected Partner Order: {buyer_tenant_name} has sent Purchase Order #{po_no} (Rs. {amount}). Auto-synced to your Order Desk as #{so_no}."* |
