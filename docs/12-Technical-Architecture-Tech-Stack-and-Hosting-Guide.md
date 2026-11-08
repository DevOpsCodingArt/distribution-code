# 12 — Technical Architecture, Cross-Platform Tech Stack & Hosting Guide

> **Document Status:** Technical Architecture & Infrastructure Guide  
> **Scope:** Recommended Tech Stack for **Desktop, Mobile, and Web**, Offline-First Sync Engine, Hardware Integration (POS Printers/Scanners), Multi-Tenant Database Security, and Staged Hosting & Cost Plan

---

## 1. The 5 Technical Realities of Your Distribution & POS SaaS

Before choosing tools, we must look at what your software actually does in the real world (based on Documents `01`–`11`):

1. **You Need 3 Platforms Working Together (`Desktop`, `Mobile`, `Web`):**
   * If you write 3 separate codebases in 3 different languages, you will have to program complex rules like **Multi-Tier Pricing (`Rs. 100 / Rs. 85 / Rs. 78` + Floor Guard)**, **Trade Schemes (`12+1 Free`)**, **FEFO Batch Allocation**, and **Double-Entry Accounting** three times—and a bug in one will cause mismatches in the others.
   * **Rule #1:** Use a **Single Shared Language (TypeScript Monorepo)** so **100% of your business math and validation logic is written ONCE** and shared across Desktop, Mobile, Web, and Server.
2. **Offline-First is Non-Negotiable for Desktop POS & Mobile Field Staff:**
   * Shop internet drops during busy counter hours, and Order Takers visit markets with zero mobile signal.
   * **Rule #2:** Both the **Desktop POS App** and the **Mobile App** must have an embedded **Local SQLite Database** on the device that works at 0ms latency offline and syncs automatically with the Cloud Database when internet returns.
3. **Direct Hardware Access (Printers, Scanners, GPS, Camera):**
   * **Desktop POS:** Needs silent 1-click printing (`F10`) to 80mm USB/LAN Thermal Printers, Dot-Matrix Printers (for carbon copies), A4 Laser Printers, Cash Drawers, and Barcode Scanners—even on affordable 4GB RAM Windows PCs.
   * **Mobile App:** Needs Bluetooth Thermal Printing (for Van Sales), Camera/Laser Barcode Scanning, GPS Geofencing (for Beat Visits), and Live Watermarked Camera Photos (for Stock Claims).
4. **Zero Financial or Inventory Corruption:**
   * Double-Entry Ledgers (`Roznamcha` & `Khata`), Company Depot vs. Own Stock buckets, and Soft-Lock Reservations require strict **ACID database transactions** (**PostgreSQL**).
5. **High Photo Volume (Claims, e-POD, Shop Visits):**
   * Order Takers, Drivers, and Retailers will upload thousands of photos of damaged/expired stock and delivery signatures. Your image storage must have **$0 bandwidth/egress fees** so photo views never inflate your cloud bill.

---

## 2. Recommended Unified Tech Stack (The "Write Business Logic Once" Architecture)

```mermaid
flowchart TB
    subgraph SharedCore["Shared TypeScript Monorepo Core (Turborepo)"]
        CORE["@dms/core-engine\n- Multi-Tier Pricing & Floor Guard\n- Trade Scheme Calculator (12+1, Slabs)\n- UOM Converter (Carton <-> Box <-> Pc)\n- FEFO Batch & Soft-Lock Rules\n- Double-Entry Journal Generator"]
    end

    subgraph Clients["3 Client Platforms (Sharing @dms/core-engine)"]
        DESK["1. Desktop App (Windows / macOS)\nTauri v2 + React + Local SQLite\n- High-Speed Keyboard POS (F1-F10)\n- Silent USB/LAN Thermal & A4 Printing\n- Works 100% Offline"]
        MOB["2. Mobile App (Android / iOS)\nReact Native (Expo) + Local SQLite\n- Order Taker & Van Sales (Offline)\n- Retailer/End-User Multi-Store App\n- Driver e-POD & Bluetooth Print"]
        WEB["3. Web App (Browser)\nNext.js + Tailwind + Shadcn UI\n- Owner BI & ERP Dashboard\n- White-Label B2B/B2C Storefront\n- Principal Company Depot Portal"]
    end

    subgraph CloudBackend["Cloud SaaS Backend & Data Layer (100% Free Stage 1 -> 15-Min VPS Upgrade Stage 2)"]
        API["Next.js Full-Stack API & Sync Engine\n(Route Handlers /api/* + Next.js after()\n+ Cloudflare Worker Gateway URL)"]
        DB[("PostgreSQL Primary DB (Neon / Supabase)\nDrizzle ORM + Row-Level Security (RLS)\n+ SQL Timestamp Soft-Lock Expiry")]
        R2[("S3-Compatible Object Storage\nSupabase Storage / UploadThing (Day 1 $0 No-Card)\n-> Cloudflare R2 ($0 Egress at Scale)")]
        QUEUE[("Serverless Queue & Cron ($0)\nNext.js after() + Upstash QStash (Free)\n+ Vercel Cron / cron-job.org")]
    end

    CORE --> DESK & MOB & WEB
    DESK <-->|"Offline-First Delta Sync"| API
    MOB <-->|"Offline-First Delta Sync"| API
    WEB <-->|"HTTPS / Server Actions & REST"| API
    API --> DB & R2 & QUEUE
```

---

## 3. Layer-by-Layer Breakdown: How We Keep Folders 100% Clean & Fast ("Brain vs. Body" Separation)

To prevent the project from ever becoming a messy mix of Web, Desktop, and Android files, the repository is strictly divided into **Two Clean Zones**:

```text
New One/
├── packages/                 <-- 🧠 ZONE 1: THE SHARED BRAIN (Write Once, Zero UI Code!)
│   ├── core-engine/          <-- Pure TypeScript math: Pricing (Rs.100/85/78), Schemes (12+1), UOM, FEFO, Auto-GL
│   └── database/             <-- All PostgreSQL database tables (Drizzle ORM) + Offline SQLite schema
│
└── apps/                     <-- 🖥️📱 ZONE 2: THE DEVICE APPS (Cleanly Separated!)
    ├── web/                  <-- Next.js 16 Full-Stack App (Web UI + Desktop POS UI + /download Hub + /api/* Backend)
    ├── desktop/              <-- Tiny Tauri v2 config (Turns `apps/web` into an ~8MB Windows .EXE with 0 duplicate screens!)
    └── mobile/               <-- React Native (Expo) Android/iOS App (Isolated folder for M-01, M-02, M-03 mobile screens)
```

### 3.1 Why This Structure Never Gets Messy
1. **You Never Write Desktop POS Screens Twice (`apps/web` = Web + Desktop):**
   * All ERP and Counter POS screens (`Screen D-01` to `D-04`, `W-01` to `W-04`) are built **once** inside `apps/web` (Next.js).
   * `apps/desktop` (`Tauri v2`) contains **no duplicate React screens**—it simply wraps `apps/web` inside a native Rust `.exe` window and attaches the USB Thermal Printer & Local SQLite bridge. Updating a POS screen in `apps/web` updates both Web and Desktop `.exe` automatically!
2. **Android Mobile Screens Stay Isolated in `apps/mobile` (Zero Android Studio Needed on PC):**
   * Field mobile screens (`Order Taker M-01`, `Customer Store M-02`, `Driver e-POD M-03`) live inside `apps/mobile` and never clutter `apps/web`.
   * **Zero Android Studio Required (`0 GB` on PC):** You code inside **Antigravity IDE**, scan a QR code using the free **Expo Go** app on your real phone to test live, and compile the final `.apk` in the cloud using **Expo EAS Free Cloud Build / GitHub Actions**.
3. **1-Line Code Sharing Across Web, Desktop & Android:**
   * Both `apps/web` and `apps/mobile` import all business calculations from `@dms/core-engine` in a single line (`import { calculateLineItemPrice } from "@dms/core-engine"`).

### 3.2 How Both Desktop (`.EXE`) and Mobile (`.APK`) Run at `0ms` Native Speed
1. **Local-First Barcode & Order Speed (`< 1ms`):**
   * Most apps lag because they wait `500ms–2s` for an internet request on every barcode scan. Our Desktop POS and Mobile Order Taker apps look up products, tier prices (`Rs. 100/85/78`), and `12+1` schemes from **Local Device Memory (`SQLite / IndexedDB`)** in `< 1 millisecond`.
2. **Desktop (`apps/desktop` — Tauri v2 + TanStack Virtual):**
   * Uses compiled **Native Rust** (`~8 MB` `.exe`, `~40 MB RAM` instead of Electron's `1 GB RAM`) + **`TanStack Virtual`** (which renders only the 20 visible rows out of 20,000+ SKUs for 60 FPS scrolling even on cheap 4GB RAM shop PCs).
3. **Mobile (`apps/mobile` — React Native Expo with Hermes Engine):**
   * Renders **100% Real Native Android Views** (`60–120 FPS`) so budget Android phones (`Rs. 25,000–35,000`) used by Order Takers and Drivers never lag.

### 3.3 Web Application (`apps/web`): **Next.js 16 (App Router) + Tailwind CSS v4**
* **Why Next.js?**
  * **Multi-Tenant White-Label Domains:** Next.js Proxy/Middleware serves each tenant's logo, brand colors, and rules dynamically.
  * **Full-Stack Simplicity:** Handles both the UI and all `/api/*` backend & offline-sync routes in one project.

### 3.4 Mobile Application (`apps/mobile`): **React Native (Expo) + Expo SQLite**
* **Battle-Tested Field Libraries (Tested via `Expo Go` QR Code — No Android Studio Needed):**
  * `expo-sqlite` — Stores 20,000+ SKUs, batches, and beat shops offline on the phone.
  * `expo-location` — GPS Shop Check-in & Geofence validation (`FR-OT-02`).
  * `expo-camera` — Instant barcode scanning + live watermarked photo capture for **Stock Claims (`FR-CLM-CUS-04`)**.
  * Bluetooth ESC/POS printing for **Van Salesmen** + **Over-The-Air (OTA) Updates (`EAS Update`)**.

### 3.5 Database & Multi-Tenancy: **PostgreSQL + Row-Level Security (RLS)**
* **Why PostgreSQL?**
  * **Financial Accuracy:** Native `NUMERIC / DECIMAL` types ensure there are never floating-point rounding errors in your `Roznamcha`, `Khata`, or `Double-Entry GL`.
  * **Bulletproof Tenant Isolation (RLS):** Every table has a `tenant_id` column enforced by PostgreSQL **Row-Level Security policies** at the database engine level—guaranteeing that Tenant A can never accidentally read or modify Tenant B's data, while intentionally permitting cross-tenant sync only where an active `TenantNetworkLink` exists.

### 3.6 Offline-First Sync & Serverless Background Jobs (No BullMQ Needed on Vercel!)
1. **Delta Pull (Cloud $\rightarrow$ Device):** Whenever a product price, batch stock, or customer Khata changes in the cloud, only the changed rows (`updated_at > last_sync_timestamp`) are streamed down to the Desktop POS and Mobile apps via `/api/sync/pull`.
2. **Transactional Outbox Push (Device $\rightarrow$ Cloud):** When an offline Order Taker books an order or a POS Cashier prints a bill offline, the device saves the complete transaction locally with a unique `UUID` and queues it in a local `sync_outbox` table. The moment internet returns, queued transactions are pushed in order to `/api/sync/push` and reconciled by the server (applying the conflict rules defined in Document `10`).
3. **Why We Don't Need Redis + BullMQ on Vercel (And What We Use Instead for `$0`):**
   * Standard `BullMQ` requires a 24/7 stateful server with persistent TCP connections, which does not work on Vercel Serverless Functions. Instead, we use three **100% free, zero-maintenance mechanisms**:
     * **Smart Soft-Lock Expiry via Pure PostgreSQL SQL:** Every stock reservation row stores a `soft_lock_expires_at` timestamp. Stock availability queries simply check `WHERE status = 'ACTIVE_LOCK' AND soft_lock_expires_at > NOW()`. The exact second a lock expires, PostgreSQL automatically treats that stock as free—requiring **zero background workers or Redis timers**!
     * **Instant Background Notifications via Next.js `after()` + Upstash QStash (Free):** When an Order Taker logs a cash collection or an order is dispatched, Next.js returns the HTTP response to the user in `0ms` and sends the WhatsApp/SMS receipt asynchronously via `after()` or **Upstash QStash** (serverless HTTP queue with automatic retries).
     * **Scheduled Jobs via Vercel Cron / `cron-job.org` (Free):** Triggers `/api/cron/daily-maintenance` once a day to generate 90/60/30-day Near-Expiry Radar alerts and clean up old expired soft-lock records.

---

### 3.7 App Distribution & Download Hub (Web `/download` Page + GitHub Releases + Play Store)
Anyone (a subscribing Distributor, POS Cashier, Order Taker, Driver, or Retailer) can download and update the Desktop and Mobile apps effortlessly:
1. **Built-In Web Download Center (`your-app.vercel.app/download`):**
   * Your Next.js Web App includes a public, white-labeled **"Download Apps"** page with 1-click download buttons and scannable **QR Codes** for:
     * **Windows / macOS Desktop POS Installer (`.exe` / `.msi` / `.dmg` — ~8 MB)**
     * **Android Mobile Super-App (`.apk` direct download + Google Play Store button)**
     * **Progressive Web App (PWA) for iOS / Browser 1-Tap Install**
2. **100% Free Hosting on GitHub Releases:**
   * Whenever you build a new version of the Desktop POS or Android `.apk`, it is uploaded to **GitHub Releases** (which provides unlimited free download bandwidth). Your `/download` page on the website links directly to the latest GitHub Release asset.
3. **Google Play Store & Auto-Updates:**
   * On Day 1 (`$0` budget), users can download the `.exe` and `.apk` directly from your website or GitHub Releases. Whenever you are ready, you can also publish the exact same Android build (`AAB`) to the **Google Play Store**.
   * **Automatic Self-Updating:** `Tauri v2` checks a static JSON manifest on GitHub Releases to auto-update Desktop POS terminals, and `Expo EAS Update` pushes Over-The-Air (OTA) JavaScript/UI updates to Mobile users instantly without requiring them to re-download the `.apk`.

---

## 4. Alternative Stack Comparison (Why Unified TypeScript / Next.js Wins Over Golang)

| Criteria | **Option A: Unified TypeScript (Selected)**<br>*(Next.js Full-Stack + Tauri + React Native + Postgres)* | **Option B: Golang Backend + Separate React Frontend**<br>*(Go API + Next.js Web + Tauri + React Native)* | **Option C: Split Native Stacks**<br>*(C# Desktop + Kotlin Mobile + React Web)* |
| :--- | :--- | :--- | :--- |
| **Write Pricing/Scheme Logic Once?** | **YES (100% shared TypeScript in `@dms/core-engine`)** | **NO (Must write twice: Go for server + TS for offline POS/Mobile)** | **NO (Must write 3 times in 3 languages)** |
| **Runs 100% Free on Vercel Serverless?** | **YES (Zero cold-start sleep)** | Harder (Free Go hosts like Render sleep after 15m inactivity) | No |
| **Desktop POS Speed & RAM** | **Excellent (~40MB RAM via Tauri)** | Excellent (~40MB RAM via Tauri) | Excellent |
| **Web B2B/B2C Storefront & SEO** | **Best-in-Class (Next.js App Router)** | Requires maintaining 2 separate repos/servers | Best-in-Class |
| **Development Speed for Your Project** | **Fastest (1 language you already know well)** | **2x Slower (2 languages + duplicate offline math)** | **3x Slower & 3x Harder to Maintain** |

---

## 5. Complete Hosting, Deployment & Zero-Lock-In Migration Plan (`$0.00` Day 1 $\rightarrow$ Paid VPS Later)

You can launch on **Day 1 with literally `$0.00` (no credit card and no paid domain required)**, and migrate to a paid VPS in **15 minutes with zero code changes** once you have revenue:

```mermaid
flowchart LR
    S1["Stage 1: Launch & First Customers\nCost: $0.00 / month\n(No Credit Card or Paid Domain Needed)"]
    S2["Stage 2: After Revenue Comes In\nCost: $15 - $25 / month\n(15-Min Migration to VPS + Coolify)"]
    S3["Stage 3: Enterprise Scale\n(100 to 5,000+ Tenants)\nHigh-Availability Cluster"]

    S1 --> S2 --> S3
```

### 5.1 Stage 1: `$0.00` Day-1 Launch Stack (Zero Credit Card, Zero Vendor Lock-In)
| Component | Recommended Free Provider | How It Works & Stays 100% Portable | Monthly Cost |
| :--- | :--- | :--- | :--- |
| **Web Portal + Backend `/api/*` + `/download` Page** | **Vercel (Free Hobby)** | Deploys automatically from GitHub on a free `*.vercel.app` domain with free SSL | **$0.00 / mo** |
| **Permanent API Gateway URL (No Paid Domain Needed!)** | **Cloudflare Worker (`*.workers.dev`)** | Desktop `.exe` and Mobile `.apk` connect via your free `*.workers.dev` URL (or fetch the active server URL from it), so moving servers later never breaks installed apps! | **$0.00 / mo** |
| **PostgreSQL Database** | **Neon.tech (Free)** or **Supabase (Free)** | Connected strictly via standard **Drizzle ORM** (`DATABASE_URL`) and **Better-Auth** (no proprietary vendor lock-in) | **$0.00 / mo** |
| **Background Queues & Cron** | **Next.js `after()` + Upstash QStash (Free) + `cron-job.org`** | Handles async WhatsApp receipts and daily expiry checks serverlessly without BullMQ | **$0.00 / mo** |
| **Photos & Logos (Claims, e-PODs)** | **Supabase Storage (1GB Free)** or **UploadThing (2GB Free)** | No credit card required on Day 1; abstracted behind a 10-line storage helper so you can switch to **Cloudflare R2** anytime | **$0.00 / mo** |
| **Desktop `.exe` & Mobile `.apk` Hosting** | **GitHub Releases + Web `/download` Page** | Anyone can download the Desktop POS `.exe` or Android `.apk` from your website or GitHub for free (plus Google Play Store when ready) | **$0.00 / mo** |
| **Total Day-1 Launch Cost** | | | **$0.00 / mo** |

---

### 5.2 Stage 2: How You Migrate to Paid Hosting in 15 Minutes (Once You Have Revenue)

Because we use **Next.js + Drizzle ORM (`DATABASE_URL`) + Standard S3/Storage Adapter + Cloudflare Worker Gateway**, you have **zero vendor lock-in**:

1. **Rent a `$15–$22/month` VPS (Hetzner / DigitalOcean) & Install `Coolify` (Free Open-Source):**
   * Coolify gives you your own self-hosted Vercel + PostgreSQL + Redis dashboard on your VPS with 1-click GitHub deployments.
2. **Copy Your Database in 2 Commands:**
   * Run `pg_dump` from your free Neon/Supabase database and `pg_restore` into your VPS PostgreSQL.
3. **Switch Environment Variables & Gateway URL:**
   * Update `DATABASE_URL` in Coolify and point your Cloudflare Worker (or new custom domain) to the VPS IP.
   * **Zero code rewrites, and zero Desktop POS or Mobile App reinstalls required!**

---

### 5.3 Stage 3: Large Enterprise & "Hybrid Local Warehouse Server" Option
* **Cloud Scale (100–5,000+ Tenants):** Separate the Database Server from the Application Server, enable PostgreSQL Read Replicas, and use Point-in-Time Recovery (PITR).
* **Bonus Enterprise Selling Point — "Local Warehouse Mini-Server" (Docker Box):**
  * Because our stack uses standard PostgreSQL + Node.js/Next.js, if a huge wholesale market distributor says *"I have 15 POS counters in one building and want a local server inside my office that also backs up to the cloud"*, you can run the exact same backend in a **Docker container** on a local mini-PC in their office!

---

## 6. Third-Party Services Matrix (Notifications, Maps & Barcodes)

| Feature Need | Free / Cost-Effective Solution |
| :--- | :--- |
| **WhatsApp Notifications** *(Provisional Cash Receipts, Delivery OTPs, Claim Alerts, Invoice PDFs)* | **WhatsApp Cloud API (Official Meta API)** OR local WhatsApp Gateway webhook — allows each Tenant to connect their own WhatsApp Business number. |
| **Route Maps & Shop Geofencing** *(Order Taker Beat Map & Driver Navigation)* | **OpenStreetMap + Leaflet / MapLibre GL** (100% Free, no credit card required) for displaying beat pins on Web/Mobile, paired with free deep-links to Google Maps for turn-by-turn truck navigation. |
| **PDF Generation** *(A4 Tax Invoices, Khata Statements, Supplier Claim Dossiers)* | Generated directly on device/browser using `@react-pdf/renderer` or HTML-to-Print (costs $0 in server CPU). |
| **Barcode Scanning & Label Printing** | Standard USB/Bluetooth HID Scanners on Desktop (work out-of-the-box like a keyboard) + `VisionCamera` on Mobile + ZPL/TSPL/HTML barcode label printing. |
