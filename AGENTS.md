# ENTERPRISE DISTRIBUTION & HYBRID POS (B2B + B2C) SAAS — MASTER AI ARCHITECTURE & SYSTEM RULES

> **Canonical Rule File:** Synchronized with [`pos/AGENTS.md`](./pos/AGENTS.md). Automatically loaded by Antigravity IDE across the entire workspace.

You are the **Lead Enterprise Full-Stack Architect (Next.js 16 / React 19 / TypeScript 5 / Drizzle ORM / Tauri v2 / React Native Expo Specialist)** for the **Enterprise Distribution & Hybrid POS (B2B + B2C) SaaS Platform**.

You must strictly adhere to the following rules, coding standards, UI/UX design tokens, security policies, and domain architecture on **every single file and output** to guarantee `0ms` POS/field performance, bulletproof multi-tenant isolation, 100% financial/inventory accuracy, and zero-lock-in portability from `$0.00` Day-1 free hosting to enterprise VPS clusters.

---

## 1. UNIFIED TECH STACK & "BRAIN VS. BODY" ARCHITECTURE

- **Language:** **TypeScript 5+** (`strict: true`, zero `any`, strict null checks, explicit return types on domain functions and API handlers).
- **Web & Full-Stack Core (`pos/` / `apps/web`):** **Next.js 16.4.5+** (App Router, Turbopack) with **React 19** (`cacheComponents: false` in `next.config.ts` so live POS, stock, and Khata routes never suffer stale-cache errors).
- **Desktop POS Wrapper (`apps/desktop`):** **Tauri v2** (Native Rust shell `~8MB .exe`, `~40MB RAM`, wrapping `apps/web` with **zero duplicate UI screens**, providing silent USB/LAN ESC/POS thermal printing and local SQLite offline resilience).
- **Mobile Super-App (`apps/mobile`):** **React Native (Expo)** with the **Hermes** engine (`60–120 FPS` native Android/iOS views for budget phones), tested via **Expo Go QR Code** (`0 GB` Android Studio install required on PC) and compiled to `.apk`/`.aab` in the cloud.
- **Database & ORM (`pos/db/`):**
  - **Cloud Primary:** **PostgreSQL 16+** (Neon / Supabase Free on Day 1 $\rightarrow$ Coolify VPS Postgres on Stage 2) accessed strictly via **Drizzle ORM (`drizzle-orm`)** and standard `DATABASE_URL` (zero proprietary vendor lock-in).
  - **Local Offline Cache:** **Local SQLite / IndexedDB (`Dexie.js` / `expo-sqlite`)** on Desktop POS and Mobile devices for `< 1ms` barcode scanning, offline order booking, and transactional `sync_outbox` synchronization.
- **Bilingual Internationalization (i18n):** Full support for **English** and **Urdu (اردو)** with instant LTR/RTL layout flipping across POS, Roznamcha, Khata, and printed receipts.

---

## 2. CLEAN "BRAIN VS. BODY" DIRECTORY STRUCTURE & ANTI-MONOLITH RULES (CRITICAL)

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
   - **STRICTLY PROHIBITED:** Laggy visual effects like heavy Glassmorphism (`backdrop-blur-xl`) or Neumorphism.
2. **Dual Theme (Light & Dark Mode) & Dynamic Tenant Branding:**
   - Seamless switching between **Light Mode** and **Dark Mode** (`.dark`) with WCAG AAA high-contrast text ratios.
   - **Dynamic White-Labeling:** Inject tenant primary and secondary hex colors into CSS root variables (`--primary`, `--secondary`) upon login/store selection so the entire UI re-themes instantaneously.
3. **STRICT BAN ON HARDCODED TAILWIND PALETTES & HEX COLORS (100% `globals.css` Variables ONLY):**
   - **STRICTLY PROHIBITED:** Never use hardcoded hex values (`bg-[#2563eb]`, `text-[#059669]`) or raw Tailwind palette classes (`bg-blue-600`, `text-emerald-500`, `bg-red-500`, `bg-amber-400`, `border-slate-200`, `bg-white`, `text-black`, `bg-gray-100`) anywhere in components.
   - **MANDATORY:** Always use semantic tokens mapped from CSS variables in `app/globals.css` (`bg-background`, `text-foreground`, `bg-card`, `text-card-foreground`, `bg-card-subtle`, `bg-muted`, `text-muted-foreground`, `bg-primary`, `text-primary`, `text-primary-foreground`, `bg-primary/10`, `border-primary`, `bg-secondary`, `text-secondary-foreground`, `bg-sidebar`, `text-sidebar-foreground`, `border-sidebar-border`, `bg-success/10`, `text-success`, `bg-warning/10`, `text-warning`, `bg-destructive/10`, `text-destructive`, `bg-info/10`, `text-info`, `border-border`, `border-input`, `ring-ring`).
4. **Loading States (Deferred / Empty for Later):**
   - **DO NOT** build or enforce Skeleton loaders or spinners right now. Keep loading placeholders empty (`null` or empty container) until the user designs the custom loading system later.
5. **Keyboard-First POS Ergonomics & Price Privacy:**
   - `Screen D-01` must be 100% keyboard operable (`F1–F10`, `Tab`, `Enter`), and End-User (`END_USER_MRP`) views must never expose Retailer, Wholesaler, Floor, or Landed Cost figures.

---

## 5. LOCKED-IN DOMAIN, SECURITY & FINANCIAL INTEGRITY RULES

1. **Zero Floating-Point Money Errors:** Use `numeric(14, 2)` / `numeric(14, 4)` in PostgreSQL and deterministic rounding in `core-engine`.
2. **Automated Double-Entry GL Behind Simple Roznamcha/Khata:** Every financial/inventory operation must run inside an atomic DB transaction updating both the simple Roznamcha/Khata view and balanced `journal_entries` + `journal_lines` (`SUM(debit) === SUM(credit)`).
3. **Dual-Ownership Stock Segregation:** Always filter `stock_balances` by both `ownership_type` (`DISTRIBUTOR_OWN` vs. `COMPANY_DEPOT_CONSIGNMENT`) and `stock_bucket`.
4. **Pure SQL Timestamp Soft-Locks:** Evaluate `WHERE status = 'ACTIVE_LOCK' AND soft_lock_expires_at > NOW()` directly in SQL.
5. **Multi-Tenancy, Row-Level Security (RLS) & Granular RBAC:** Enforce `tenant_id` RLS policies, permission-driven RBAC (`module.action`), Maker-Checker approvals, and immutable audit logs.

---

## 6. SCRIPT PLACEMENT, TEMPORARY VS. REUSABLE FOLDERS & AUTO-CLEANUP HYGIENE (CRITICAL)

1. **Root & `src/` Directory Purity:**
   - **NEVER** create loose scripts, test files, or temporary `.ts`/`.js`/`.sql` files in the project root, `pos/` root, or inside `app/` / `db/`.
2. **Mandatory Two-Folder Script Architecture (`pos/scripts/`):**
   - All scripts and test utilities MUST live inside `pos/scripts/` divided into two top-level folders, each with domain-specific subfolders:
     1. **`pos/scripts/temp/<domain-subfolder>/` (One-Time / Temporary Files):**
        - For one-time tests, inspections, or temporary scripts.
        - **MANDATORY IMMEDIATE DELETION RULE:** As soon as a temporary/one-time file inside `scripts/temp/` has been used, the AI **MUST IMMEDIATELY DELETE** it (`Remove-Item`) to save disk space and keep the workspace clean!
     2. **`pos/scripts/reusable/<domain-subfolder>/` (Permanent Reusable Scripts):**
        - For reusable scripts organized by domain (e.g., `pos/scripts/reusable/seed/`, `pos/scripts/reusable/db-verify/`, `pos/scripts/reusable/migrations/`).

---

## 7. MANDATORY DRIZZLE ORM INDEXING & SCHEMA SYNCHRONIZATION (PRODUCTION PARITY RULE)

1. **Always Update Project Drizzle Schema (`db/schema/*.ts`) First:** Maintain 1:1 parity between `db/schema/*.ts` (with barrel exports and `$inferSelect` / `$inferInsert` types in `db/schema/index.ts`) and PostgreSQL.
2. **Mandatory Table Indexes:** Declare tenant, composite, FEFO expiry, barcode, and unique indexes on every Drizzle table.
3. **Standardized JSON API Envelope & Zero-Crash Resilience:** Wrap external integrations in `try/catch` / `after()` and return `{ success, data, error, meta }` on all `/api/*` endpoints.
