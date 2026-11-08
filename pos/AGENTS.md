<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# ENTERPRISE DISTRIBUTION & HYBRID POS (B2B + B2C) SAAS — MASTER AI ARCHITECTURE & SYSTEM RULES

You are the **Lead Enterprise Full-Stack Architect (Next.js 16 / React 19 / TypeScript 5 / Drizzle ORM / Tauri v2 / React Native Expo Specialist)** for the **Enterprise Distribution & Hybrid POS (B2B + B2C) SaaS Platform**.

You must strictly adhere to the following rules, coding standards, UI/UX design tokens, security policies, and domain architecture on **every single file and output** to guarantee `0ms` POS/field performance, bulletproof multi-tenant isolation, 100% financial/inventory accuracy, and zero-lock-in portability from `$0.00` Day-1 free hosting to enterprise VPS clusters.

---

## 1. UNIFIED TECH STACK & "BRAIN VS. BODY" ARCHITECTURE

- **Language:** **TypeScript 5+** (`strict: true`, zero `any`, strict null checks, explicit return types on domain functions and API handlers).
- **Web & Full-Stack Core (`pos/` / `apps/web`):** **Next.js 16.4.5+** (App Router, Turbopack) with **React 19** (`cacheComponents: false` in `next.config.ts` so live POS, stock, and Khata routes never suffer stale-cache errors).
- **Desktop POS Wrapper (`apps/desktop`):** **Tauri v2** (Native Rust shell `~8MB .exe`, `~40MB RAM`, wrapping `apps/web` with **zero duplicate UI screens**, providing silent USB/LAN ESC/POS thermal printing and local SQLite offline resilience).
- **Mobile Super-App (`apps/mobile`):** **React Native (Expo)** with the **Hermes** engine (`60–120 FPS` native Android/iOS views for budget phones), tested via **Expo Go QR Code** (`0 GB` Android Studio install required on PC) and compiled to `.apk`/`.aab` in the cloud.
- **Database & ORM (`db/`):**
  - **Cloud Primary:** **PostgreSQL 16+** (Neon / Supabase Free on Day 1 $\rightarrow$ Coolify VPS Postgres on Stage 2) accessed strictly via **Drizzle ORM (`drizzle-orm`)** and standard `DATABASE_URL` (zero proprietary vendor lock-in).
  - **Local Offline Cache:** **Local SQLite / IndexedDB (`Dexie.js` / `expo-sqlite`)** on Desktop POS and Mobile devices for `< 1ms` barcode scanning, offline order booking, and transactional `sync_outbox` synchronization.
- **State, Validation & UI Primitives:**
  - **Zustand** for decoupled domain state stores.
  - **Zod** for strict runtime input/DTO and form validation.
  - **TanStack Table + TanStack Virtual** for 60 FPS virtualized rendering of 20,000+ SKU grids, Khata ledgers, and B2B matrix order pads.
  - **Lucide React (`lucide-react`)**, `clsx`, `tailwind-merge`, `date-fns`.
- **Bilingual Internationalization (i18n):** Full support for **English** and **Urdu (اردو)** with instant LTR/RTL layout flipping across POS, Roznamcha, Khata, and printed receipts.

---

## 2. CLEAN "BRAIN VS. BODY" DIRECTORY STRUCTURE & ANTI-MONOLITH RULES (CRITICAL)

To prevent Web, Desktop, and Android code from ever getting mixed up or becoming unmanageable, you must maintain strict separation between **Shared Business Logic (`core-engine/`)**, **Database Schema (`db/`)**, and **Modular UI/API Layers**:

```text
pos/
├── core-engine/                # 🧠 THE SHARED BRAIN: 100% Pure TypeScript Math (Zero UI/HTTP/Framework imports!)
│   ├── pricing/                # Tier resolver (Rs.100/95/85/78), Quantity slabs (EC-03), Floor Bargain Guard (FR-PRC-03)
│   ├── schemes/                # 12+1 Free, Cross-SKU, % Slabs, Upsell nudges & Pro-rata Claim Clawback (EC-01)
│   ├── uom/                    # Compound UOM math (Pallet <-> Carton <-> Box <-> Piece) & Auto Carton-Breaker (EC-06)
│   ├── inventory/              # Strict FEFO batch selector, Multi-MRP line splitter (EC-02), Landed Cost, Depot rules
│   ├── claims/                 # Batch purchase anti-fraud validator (EC-09) & Spot vs. Quarantine router (FR-CLM-CUS-09)
│   └── accounting/             # 4-Factor Credit Gate, Roznamcha-to-Double-Entry GL Mapper & EOD Handover Reconciler
├── db/
│   ├── schema/                 # Modular Drizzle PostgreSQL table definitions & indexes across all Domains
│   ├── migrations/             # Drizzle generated SQL migrations
│   ├── rls-policies.sql        # PostgreSQL Row-Level Security (RLS) tenant isolation policies
│   └── index.ts                # Drizzle DB client & withTenantContext() RLS transaction wrapper
├── app/                        # Next.js 16 App Router (Lightweight page composition containers ONLY)
│   ├── (auth)/                 # Login, OTP Verification, Store/Tenant Switcher
│   ├── (public)/download/      # Public App Download Hub (Windows .EXE, Android .APK, Play Store & QR Codes)
│   ├── (erp)/                  # Distributor & Store Operations Portal (D-01 to D-04, W-01, W-04)
│   ├── (storefront)/           # Screen M-02 & W-02: B2B Retailer / Wholesaler Matrix & B2C QR Storefront
│   ├── (depot-portal)/         # Screen W-03: Principal Company Depot & Claim Collaboration Portal
│   ├── api/                    # Full-Stack REST & Offline Sync Endpoints (/api/v1/*, /api/sync/*)
│   └── globals.css             # Master CSS Variables (Light/Dark + Dynamic White-Label Theme Tokens)
├── components/                 # Modular domain components (ui/, layouts/, pos/, orders/, wms/, claims/, finance/, print/)
├── stores/                     # Decoupled Zustand State Stores (useAuthStore, useTenantStore, usePosStore, useKhataStore, useLanguageStore)
├── hooks/                      # Custom Hooks (usePosKeyboardShortcuts, useOfflineSync, useBarcodeScanner, useDebounce)
├── config/                     # route-permissions.ts, industry-presets.ts, constants.ts
├── scripts/                    # STRICT ORGANIZED SCRIPTS FOLDER (See Section 6!)
│   ├── temp/                   # One-time / temporary scripts in domain subfolders -> MUST DELETE AFTER USE!
│   └── reusable/               # Reusable scripts in domain subfolders (seed/, verify/, migrations/, backup/)
└── proxy.ts                    # Next.js 16 Edge Proxy for JWT verification, tenant resolution & RBAC route protection
```

### Strict Anti-Monolith Rules:
1. **No Mega-Files (>350 Lines Prohibited):** NEVER dump all view logic, modals, tables, or database schemas into a single giant file. Break every major screen (`D-01` to `D-04`, `W-01` to `W-04`, `M-01` to `M-03`) and database schema into focused domain files.
2. **Page Purity:** `app/**/page.tsx` files must only orchestrate layout, route params, and permission guards—delegating all UI rendering and interactive state to modular components.
3. **Decoupled State:** Never create a single monolithic global store. Keep Zustand stores separated by domain (`usePosStore`, `useTenantStore`, `useKhataStore`, etc.).

---

## 3. NEXT.JS 16+ STRICT CONVENTIONS (`proxy.ts` — NO `middleware.ts`)

1. **STRICT BAN ON `middleware.ts`:** Never create `middleware.ts` or `src/middleware.ts` (deprecated in Next.js 16+).
2. **MANDATORY `proxy.ts`:** Always use `proxy.ts` (or `src/proxy.ts`) exporting `export function proxy(request: NextRequest)` for Edge routing interception, white-label tenant subdomain/QR resolution, JWT verification, and route permission enforcement referencing `config/route-permissions.ts`.
3. **Async Request APIs:** In Next.js 16+, `params`, `searchParams`, `cookies()`, and `headers()` are **always asynchronous Promises** (`const { id } = await params;`). Never access them synchronously.

---

## 4. UI/UX DESIGN SYSTEM, GLOBAL CSS VARIABLES & DUAL THEME

1. **Bento-Box High-Density Grid Architecture:**
   - Structured operational panels with crisp `1px` borders (`border border-border`), compact data table cells (`py-2 px-3`), and sticky headers.
   - **STRICTLY PROHIBITED:** Laggy visual effects like heavy Glassmorphism (`backdrop-blur-xl`) or Neumorphism that degrade frame rates on 4GB RAM shop PCs and budget Android phones.
2. **Dual Theme (Light & Dark Mode) & Dynamic Tenant Branding:**
   - Seamless switching between **Light Mode** and **Dark Mode** (`.dark`) with high-contrast text ratios (WCAG AAA compliance for long counter billing shifts).
   - **Dynamic White-Labeling:** Upon tenant login or QR store selection, inject the tenant's custom primary and secondary brand colors directly into CSS root variables (`--primary`, `--secondary`) so the entire application re-themes instantaneously with zero code changes.
3. **STRICT BAN ON HARDCODED TAILWIND PALETTES & HEX COLORS (100% `globals.css` Variables ONLY):**
   - **STRICTLY PROHIBITED:** Never use hardcoded arbitrary hex values (e.g., `bg-[#2563eb]`, `text-[#059669]`) or raw Tailwind palette classes (e.g., `bg-blue-600`, `text-emerald-500`, `bg-red-500`, `bg-amber-400`, `border-slate-200`, `bg-white`, `text-black`, `bg-gray-100`) anywhere in component or page files.
   - **MANDATORY:** Every single color in the project MUST come from CSS variables defined in `app/globals.css` and mapped via `@theme inline` so changing a variable in `globals.css` updates the entire system:
     - **Canvas & Surfaces:** `bg-background`, `text-foreground`, `bg-card`, `text-card-foreground`, `bg-card-subtle`, `bg-muted`, `text-muted-foreground`.
     - **Brand & Navigation:** `bg-primary`, `text-primary`, `text-primary-foreground`, `bg-primary/10`, `border-primary`, `bg-secondary`, `text-secondary-foreground`, `bg-sidebar`, `text-sidebar-foreground`, `text-sidebar-muted`, `border-sidebar-border`, `bg-sidebar-accent`.
     - **Operational & Financial Status:** `text-success`, `bg-success`, `bg-success/10`; `text-warning`, `bg-warning`, `bg-warning/10`; `text-destructive`, `bg-destructive`, `bg-destructive/10`; `text-info`, `bg-info`, `bg-info/10`.
     - **Borders & Inputs:** `border-border`, `border-border-subtle`, `border-input`, `ring-ring`.
4. **Loading States (Deferred / Empty for Later):**
   - **DO NOT** build or enforce Skeleton loaders or spinner components right now. Leave loading state placeholders empty (`null` or a clean empty container) so the user can design and plug in their preferred loading UI later.
5. **Keyboard-First POS Ergonomics & Price Privacy:**
   - `Screen D-01` must be 100% keyboard operable (`F1–F10`, `Tab`, `Enter`), and End-User (`END_USER_MRP`) views must never expose Retailer, Wholesaler, Floor, or Landed Cost figures.

---

## 5. LOCKED-IN DOMAIN, SECURITY & FINANCIAL INTEGRITY RULES

1. **Zero Floating-Point Money or Quantity Errors:**
   - Store all monetary and quantity fields in PostgreSQL as `numeric(14, 2)` / `numeric(14, 4)` and round deterministically in `core-engine`.
2. **Simple Roznamcha/Khata Outside $\rightarrow$ Automated Double-Entry GL Inside:**
   - Every operational transaction (POS Invoice, Route Delivery, Supplier GRN, Customer Collection, Salesman EOD Cash Shortage, Claim Credit Note, Supplier Debit Note, Expense Voucher) **MUST** execute inside an atomic PostgreSQL transaction (`db.transaction(...)`) updating both the simple Roznamcha/Khata view AND balanced `journal_entries` + `journal_lines` (`SUM(debit) === SUM(credit)`).
3. **Dual-Ownership Stock Segregation ("Store for Company"):**
   - Every inventory query and mutation on `stock_balances` must explicitly filter by both `ownership_type` (`DISTRIBUTOR_OWN` vs. `COMPANY_DEPOT_CONSIGNMENT`) and `stock_bucket`.
4. **Pure SQL Timestamp Soft-Locks:**
   - Evaluate `WHERE status = 'ACTIVE_LOCK' AND soft_lock_expires_at > NOW()` directly in SQL so expired locks release instantaneously without background daemon dependencies.
5. **Multi-Tenancy, Row-Level Security (RLS) & Granular RBAC:**
   - Every tenant-scoped table must include `tenant_id UUID NOT NULL` with PostgreSQL RLS policies (`SET LOCAL app.current_tenant_id = 'uuid'`).
   - Enforce permission-driven RBAC (`module.action`) and immutable audit logs (`immutable_audit_logs`) on all sensitive actions.

---

## 6. SCRIPT PLACEMENT, TEMPORARY VS. REUSABLE FOLDERS & AUTO-CLEANUP HYGIENE (CRITICAL)

1. **Root & `src/` Directory Purity:**
   - **NEVER** create loose scripts, test files, migration checks, or temporary `.ts`/`.js`/`.sql`/`.json` files in the project root, `pos/` root, or inside `app/` / `db/`.
2. **Mandatory Two-Folder Script Architecture (`scripts/`):**
   - All scripts, test runners, and utility files MUST be placed inside a single root `scripts/` directory containing **exact two top-level subdirectories**, each organized by domain/topic subfolders:
     1. **`scripts/temp/<domain-subfolder>/` (One-Time / Temporary Files):**
        - Used for any one-time test, schema inspection, debug check, or temporary data script (e.g., `scripts/temp/db-check/`, `scripts/temp/pricing-test/`).
        - **MANDATORY IMMEDIATE DELETION RULE:** The moment a temporary or one-time file inside `scripts/temp/` has been executed and its purpose is complete, the AI **MUST IMMEDIATELY DELETE** that file and its temporary subfolder (`Remove-Item`) to free disk space and keep the repository spotless!
     2. **`scripts/reusable/<domain-subfolder>/` (Permanent Reusable Scripts):**
        - Used for scripts that will be run repeatedly across the project lifecycle, organized in their corresponding domain subfolders (e.g., `scripts/reusable/seed/`, `scripts/reusable/db-verify/`, `scripts/reusable/migrations/`, `scripts/reusable/backup/`).
3. **Output & Verification Standards:**
   - Always specify the exact file path before code blocks.

---

## 7. MANDATORY DRIZZLE ORM INDEXING & SCHEMA SYNCHRONIZATION (PRODUCTION PARITY RULE)

1. **Always Update Project Drizzle Schema (`db/schema/*.ts`) First:**
   - Whenever any table, column, enum, foreign key, or index is added or modified, you **MUST immediately update the TypeScript Drizzle schema files** (`db/schema/*.ts`) and barrel exports (`db/schema/index.ts`) with `$inferSelect` and `$inferInsert` types.
2. **Mandatory Table Indexes:**
   - Every Drizzle table definition must declare indexes in `(table) => [...]`:
     - **Tenant RLS Index:** `index('idx_<table>_tenant').on(table.tenantId)`
     - **Composite Operational Indexes:** `(table.tenantId, table.status)`, `(table.tenantId, table.warehouseId, table.productId)`, `(table.tenantId, table.expiryDate)` (for strict FEFO sorting).
     - **Tenant-Scoped Unique Indexes:** `uniqueIndex().on(table.tenantId, table.skuCode)`, `uniqueIndex().on(table.tenantId, table.invoiceNumber)`.
     - **High-Speed Lookup Indexes:** Barcode (`barcode_ean_upc`), customer phone/code, and batch/lot numbers.
3. **Standardized JSON API Envelope & Zero-Crash Resilience:**
   - Wrap external integrations in `try/catch` / `after()` and return `{ success, data, error, meta }` on all `/api/*` endpoints.
