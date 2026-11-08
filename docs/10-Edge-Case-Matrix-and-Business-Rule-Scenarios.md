# 10 — Real-World Edge-Case Matrix & Business Rule Scenarios

> **Document Status:** Initial Research & Functional Specification  
> **Scope:** 50+ Real-World Distribution, POS, Pricing, Scheme, Company Depot, Claim, and Financial Edge Cases with Worked Numerical Rules (in Rs.)

---

## 1. Pricing, Bargaining & Trade Scheme Edge Cases

### `EC-01` — Pro-Rata Scheme & Free-Good Clawback on Partial Stock Return/Claim
* **Scenario:** A Business Retailer buys **12 Pieces** of Cooking Oil at **Rs. 85/pc** (`Total = Rs. 1,020`) and receives **1 Piece Free** under a `12 + 1 Free` trade scheme (so the Retailer physically receives **13 Pieces** for **Rs. 1,020**, making the effective net price `Rs. 1,020 ÷ 13 = Rs. 78.46/pc`). Two days later, the Retailer claims/returns **3 Pieces** as damaged/unsold.
* **Risk if Unhandled:** If the system refunds `3 × Rs. 85 = Rs. 255`, the Retailer keeps the free piece while no longer qualifying for the `12 + 1` slab!
* **System Resolution Rule:**
  * Every invoice line stores both `standard_tier_unit_price (Rs. 85)` and `effective_net_unit_price_after_scheme (Rs. 78.46)`.
  * Depending on tenant configuration, when 3 Pieces are returned:
    * **Option A (Pro-Rata Net Refund — Default):** Refund is calculated at the effective net rate (`3 × Rs. 78.46 = Rs. 235.38`), OR
    * **Option B (Scheme Slab Re-Evaluation):** Since kept quantity drops from 12 to 9 (below the 12-piece threshold), either the Retailer must also return the 1 Free Piece, or the value of the 1 Free Piece (`Rs. 85`) is deducted from the Credit Note (`Rs. 255 - Rs. 85 = Rs. 170`).

### `EC-02` — Multi-Batch / Multi-MRP Split on a Single Order Line (FEFO)
* **Scenario:** A Retailer orders **10 Cartons** of Tea. In the warehouse:
  * **Batch #10** (Expiring June 2027 — Older) has **4 Cartons** left, bought at an older cost with Retailer Price = **Rs. 80/pc** (MRP Rs. 95).
  * **Batch #11** (Expiring Oct 2027 — Newer) has **50 Cartons**, bought after a price hike with Retailer Price = **Rs. 85/pc** (MRP Rs. 100).
* **System Resolution Rule:**
  * During FEFO allocation, the system automatically splits the single 10-Carton order line into **two distinct invoice lines**:
    * `Line 1A: 4 Cartons from Batch #10 @ Rs. 80/pc (MRP Rs. 95)`
    * `Line 1B: 6 Cartons from Batch #11 @ Rs. 85/pc (MRP Rs. 100)`
  * This keeps batch inventory 100% accurate and ensures the Retailer sees the exact MRP and rate for each physical batch delivered.

### `EC-03` — Walk-In Buyer Crosses Quantity Slab Mid-Scan at POS Counter
* **Scenario:** A customer walks up to the POS Counter without a Retailer account (starts at **End-User Tier = Rs. 100/pc**). They initially ask for 4 pieces (`4 × Rs. 100 = Rs. 400`), then decide to buy **8 more pieces (Total = 12 pieces = 1 Full Carton)**.
* **System Resolution Rule:**
  * If the tenant has enabled **Quantity/Packaging Slab Auto-Pricing (`FR-PRC-02`)**, the moment total quantity of that SKU reaches `12 Pieces (1 Carton)`, the POS automatically reprices all 12 units to the **Carton Slab Rate (e.g., Rs. 85/pc -> Total Rs. 1,020 instead of Rs. 1,200)** and displays `"Carton Wholesale Savings of Rs. 180 Applied!"` on the receipt.

### `EC-04` — Offline Order Taker Bargains Below Updated Floor Price
* **Scenario:** At 8:00 AM, the Order Taker syncs their Mobile App when the Floor Price of SKU X is **Rs. 82**. At 11:00 AM (while the Order Taker is offline in a basement market), the Admin raises the Floor Price to **Rs. 86** due to a sudden company price hike. At 11:30 AM, the offline Order Taker books an order at **Rs. 84**.
* **System Resolution Rule:**
  * When the Order Taker's phone reconnects at 1:00 PM and syncs the order, the server flags the order in the **`Price Variance Hold Queue`** on `Screen D-02` showing: `"Booked Offline at Rs. 84 (Valid under 8:00 AM cache, but below 11:00 AM Floor of Rs. 86)"`. The Manager can 1-click **Honor Offline Rate (Rs. 84)** or **Notify Customer of Revised Rate (Rs. 86)**.

---

## 2. Inventory, Offline Sync & Company Depot Edge Cases

### `EC-05` — Offline Order Syncs After Stock Was Sold at POS Counter
* **Scenario:** Warehouse has **5 Cartons** left. Order Taker books 5 Cartons offline at 10:30 AM (no internet). At 11:00 AM, a walk-in buyer at the POS Counter buys all 5 Cartons and takes them away. At 12:00 PM, the Order Taker comes online and syncs.
* **System Resolution Rule:**
  * Physical POS counter sales that have already been handed over cannot be undone.
  * The newly synced field order is accepted as **`Confirmed — Backordered / Short Stock`** and triggers an instant alert to both the Order Taker and the Warehouse Manager to either:
    1. Convert 5 Cartons from the **Company Depot Consignment Bucket** (if available in the warehouse),
    2. Offer a substitute pack size, or
    3. Schedule the 5 Cartons for the next delivery after today's incoming supplier GRN.

### `EC-06` — Automatic Carton-Breaking & Unbreaking on Order Cancellation
* **Scenario:** Warehouse has `10 Full Master Cartons (120 Pieces)` and `0 Loose Pieces`. A walk-in End User buys `2 Loose Pieces` at the POS counter.
* **System Resolution Rule:**
  * System automatically breaks `1 Master Carton (12 Pieces)` into `10 Loose Pieces remaining + 2 Pieces sold`, so live stock displays cleanly as **`9 Cartons + 10 Pieces`**.
  * If an invoice with `2 Pieces` is voided/returned, stock becomes `9 Cartons + 12 Pieces`, which automatically rolls back up into **`10 Full Cartons + 0 Pieces`**.

### `EC-07` — Stock Expires While Sitting in "Company Depot / Store for Company" Bucket
* **Scenario:** A Principal Company sent 200 Cartons of Juice to be stored in the Distributor's warehouse (`COMPANY_DEPOT_CONSIGNMENT` bucket). Due to slow regional demand from the Company's buyers, 30 Cartons expire while still sitting in the Company's bucket.
* **System Resolution Rule:**
  * Because `ownership_type = COMPANY_DEPOT_CONSIGNMENT`, the 30 expired cartons move to `DAMAGED_SUPPLIER_CLAIM (Company-Owned)` with **zero expense impact on the Distributor's Profit & Loss**.
  * Furthermore, accrued monthly storage and handling fees for those 30 Cartons remain billable to the Principal Company.

### `EC-08` — Nearby Buyer Rejects Damaged Cartons on a Company C&F Dispatch (Mode A)
* **Scenario:** The Principal Company instructs the Distributor (`Mode A`) to deliver 50 Cartons from the Company Depot Bucket to a nearby wholesaler. At the wholesaler's shop, 2 Cartons are found leaking and rejected on the Driver's e-POD app.
* **System Resolution Rule:**
  * Driver logs `48 Delivered + 2 Rejected (Transit Leakage)` on the Mobile App (`Screen M-03`).
  * `48 Cartons` are deducted from the `Company Depot Saleable Bucket`; `2 Cartons` are returned into the `Company Depot Quarantine Bucket` upon the truck's return to the warehouse, and the Principal Company Portal (`Screen W-03`) is updated in real time.

---

## 3. Stock Claims, Fraud Prevention & Inspection Edge Cases

### `EC-09` — Retailer Attempts to Return Expired Batch Bought from a Competitor
* **Scenario:** Retailer "Star Shop" tries to claim 10 expired packs of Batch `#B05` via the Order Taker or B2B App. However, Star Shop never bought Batch `#B05` from this Distributor (they bought it from another wholesaler at a clearance price and want full credit from you).
* **System Resolution Rule:**
  * When Batch `#B05` is scanned/entered on the Claim screen, `FR-CLM-CUS-05` queries all historical invoices for `Star Shop + Product + Batch #B05`.
  * Finding `0 Qty Purchased`, the system **blocks the claim immediately** with a red alert: `"Batch #B05 was never billed to Star Shop by this Distributor. Claim Blocked (Requires Director Override if Pre-System Stock)."`

### `EC-10` — Supplier Partially Disallows an Upstream Claim
* **Scenario:** The Distributor submits a monthly Upstream Supplier Claim for **Rs. 50,000** (Rs. 35,000 in Scheme Free Goods + Rs. 15,000 in Market Expired Returns). After auditing, the Supplier approves **Rs. 47,000** and rejects **Rs. 3,000** (claiming 20 packs had damaged labels due to warehouse moisture).
* **System Resolution Rule:**
  * On the Upstream Claim Settlement screen, entering `Approved = Rs. 47,000` and `Disallowed = Rs. 3,000` automatically:
    1. Adjusts `Rs. 47,000` against the Supplier's Accounts Payable (AP) Khata, and
    2. Posts the `Rs. 3,000` disallowed variance to the Distributor's **`Claim Disallowance / Warehouse Loss Expense Account`** in the Double-Entry GL so the Supplier Khata reconciles to the exact rupee.

---

## 4. Finance, Credit Gate, PDC Cheque & Cashier Edge Cases

### `EC-11` — Post-Dated Cheque (PDC) Bounces While Customer Has a New Order in Dispatch
* **Scenario:** A Retailer has a Credit Limit of **Rs. 50,000**. Last week they gave a cheque for **Rs. 40,000**, which freed up their credit limit, allowing them to book a new **Rs. 30,000** order today. While today's Rs. 30,000 order is sitting in the Warehouse Dispatch Queue, the bank reports that last week's **Rs. 40,000 cheque bounced**!
* **System Resolution Rule:**
  * The moment the accountant marks the cheque as **`BOUNCED_DISHONORED`** in the PDC Vault:
    1. The customer's unpaid balance jumps back up by `+Rs. 40,000` (plus any configured bounce penalty fee),
    2. The customer's account is flagged with **`CHEQUE_BOUNCE_LOCK`**, and
    3. Any un-dispatched order in the warehouse queue (`#SO-Today` for Rs. 30,000) is **automatically frozen with a red Gate-Stop Alert** so the truck does not leave with more goods for that customer until management intervenes!

### `EC-12` — Customer Pays Partially via Cash and Partially via Pending Claim Credit Note
* **Scenario:** Delivery Driver delivers an invoice of **Rs. 10,000** to a Retailer. The Retailer has an approved Stock Claim Credit Note of **Rs. 1,500** in their Khata, pays **Rs. 6,000** in Cash to the Driver, and leaves **Rs. 2,500** on remaining credit.
* **System Resolution Rule:**
  * Driver's Mobile App (`Screen M-03`) shows:
    * `Invoice Total: Rs. 10,000`
    * `Apply Available Claim Credit Note: -Rs. 1,500`
    * `Cash Collected by Driver: -Rs. 6,000`
    * `Remaining Balance on Customer Khata: Rs. 2,500`
  * The Driver's EOD Cash Handover expectation increases by **only Rs. 6,000** (the physical cash collected), while the `Rs. 1,500` Credit Note is marked as `Consumed` in the ledger.

---

## 5. Quick Summary Table of Core Edge-Case Guards

| Edge Case ID | Category | Trigger Condition | Automated System Guard |
| :--- | :--- | :--- | :--- |
| **`EC-01`** | Scheme Return | Partial return of scheme-eligible invoice | Pro-rata net refund or free-good clawback |
| **`EC-02`** | Batch FEFO | Order spans 2 batches with different MRPs/rates | Auto-splits into 2 invoice lines by batch |
| **`EC-03`** | POS Pricing | Walk-in buyer reaches carton/dozen quantity slab | Auto-drops unit price to wholesale slab rate |
| **`EC-04`** | Offline Bargaining | Floor price rises while Order Taker is offline | Queues synced order in Price Variance Hold |
| **`EC-05`** | Stock Conflict | Offline order syncs after POS sold the last stock | Converts order to Backorder / Company Depot draw |
| **`EC-06`** | UOM Breaking | Loose piece sold when only full cartons exist | Auto-breaks 1 carton into base units (`9 Ctn + 10 Pc`) |
| **`EC-07`** | Company Depot | Stock expires inside `Company-Owned Bucket` | 100% charged to Company Claim; Rs. 0 loss to Distributor |
| **`EC-08`** | C&F Delivery | Buyer rejects damaged cartons on Company dispatch | Returns rejected cartons to Company Depot Quarantine |
| **`EC-09`** | Claim Fraud | Customer claims batch never bought from us | Instant block via Invoice-Batch ownership lookup |
| **`EC-10`** | Claim Variance | Supplier approves Rs. 47k out of Rs. 50k claim | Settles Rs. 47k in AP; posts Rs. 3k to Disallowed Expense |
| **`EC-11`** | Cheque Bounce | PDC bounces while new order is awaiting dispatch | Re-opens debt, locks credit, and freezes pending dispatch |
| **`EC-12`** | Split Settlement | Customer combines Cash + Claim Credit Note + Udhaar | Settles CN in ledger; adds only physical cash to Driver EOD |
