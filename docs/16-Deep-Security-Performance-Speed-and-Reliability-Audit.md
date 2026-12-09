# 16 — Deep Security, Performance, Speed & Reliability Audit

> **Audit Scope:** Full-stack monorepo (`pos/` Next.js 16.4.5 + Drizzle ORM 0.45.4 + PostgreSQL 16, `apps/desktop/` Tauri v2 Rust terminal, `apps/mobile/` Expo React Native WebView shell)
> **Codebase Snapshot:** Indexed via `codebase-memory-mcp` (`7,880` graph nodes, `19,288` edges, `458` files, `59` HTTP/UI routes, `59` PostgreSQL tables)
> **Audit Date:** 2026-12-09
> **Methodology:** Static AST/graph inspection, line-by-line review of authentication, RBAC, RLS, core financial/inventory engines, DB pooling/caching, native bridges, and live runtime error observation (`db:push`, `db:seed:demo`, `tsc --noEmit`).

---

## 1. Executive Scorecard

| Dimension | Grade | Readiness Verdict | Primary Strengths | Most Urgent Gaps |
| :--- | :---: | :--- | :--- | :--- |
| **Security** | **B+** | Strong web core; **native wrappers need hardening before rollout** | `scrypt` + `timingSafeEqual`, HS256 Web Crypto JWT, `FORCE ROW LEVEL SECURITY` on tenant tables, immutable audit DB trigger, strict media UUID/magic-byte validation, anti-privilege-escalation RBAC | Tauri `"https://*/*"` capability + `csp: null`; Mobile WebView missing origin validation on `onMessage`/`onShouldStartLoadWithRequest`; unrotated `GET /api/auth/refresh`; public `/api/health` leaking `jwtSecretStatus`; no CSP header in `proxy.ts` |
| **Performance & Speed** | **A-** | Excellent read architecture; **write transactions have N+1 and pooler friction** | Single-RTT CTE queries (`queryTenantSingleRtt`) with explicit PG OIDs, partial covering indexes (`0005`), React Compiler + Turbopack, TanStack Query tenant-scoped cache + `AbortController`, built-in `diagnostics_channel` SQL/RTT profiler | Sequential per-SKU loops in `createSaleOrOrder` (60+ RTTs on 20-SKU carts); `withTenantRead` loses 1-RTT pipelining under `:6543` (`prepare: false`); broad 6-tag cache invalidation on every sales write; L1 cache stale-inflight race |
| **Reliability & Data Integrity** | **B-** | Solid BigInt & GL foundation; **3 critical transactional bugs must be fixed before production** | `BigInt` fixed-point math (`money.ts`), enforced balanced double-entry GL (`gl-engine.ts`), advisory locks on stock buckets & plan quotas, atomic `withTenantContext` transactions | **P0** double-preemption loop in `pos-invoice-helpers.ts`; **P0** `postgres@4.1.0` `Promise.all` transaction crash (`serializers[i] is not a function`) across 44 functions on `:6543`; **P0** concurrent `sweepExpiredSoftLocksInTx` double-release race; **P1** COGS 2-decimal truncation on 4-decimal `landedUnitCost`; **P1** un-locked credit-gate race; `/api/health` does not ping DB; offline `sync_outbox_logs` not yet wired |

---

## 2. Priority Matrix (P0 → P3)

| ID | Priority | Category | Issue Summary | Location |
| :---: | :---: | :--- | :--- | :--- |
| **REL-01** | **P0** | Reliability / Data Integrity | Duplicate `Promise.all` + `for` loop in `preemptLocksForProductInTx` double-deducts `SOFT_LOCKED_RESERVED` and double-credits `SALEABLE` | `pos/lib/company/sales/pos-invoice-helpers.ts:77-98` |
| **REL-02** | **P0** | Reliability / Runtime Crash | `Promise.all` concurrent queries inside `withTenantContext` (`db.transaction`) crash under `postgres@4.1.0` + `:6543` (`prepare: false`) with `TypeError: serializers[i] is not a function` | `pos/db/client.ts:20-32`, `pos/lib/company/inventory/batch-stock-service.ts:48` (+ 43 other functions) |
| **REL-03** | **P0** | Reliability / Concurrency | `sweepExpiredSoftLocksInTx` selects and updates expired reservations without `FOR UPDATE SKIP LOCKED` or `AND status = 'ACTIVE_LOCK' RETURNING id`, enabling double-release stock corruption under concurrent checkouts | `pos/lib/company/sales/stock-bucket-ops.ts:148-196` |
| **SEC-01** | **P0** | Security (Desktop) | Tauri capability grants native hardware IPC (`open_cash_drawer`, `print_escpos_receipt`, `configure_thermal_printer`) to `"https://*/*"` with `"csp": null` | `apps/desktop/src-tauri/capabilities/default.json:6-13`, `apps/desktop/src-tauri/tauri.conf.json:23-25` |
| **SEC-02** | **P0** | Security (Mobile) | Expo WebView allows navigation to arbitrary origins and processes `onMessage` (`OPEN_EXTERNAL_URL`, `SAVE_SESSION_META`, `REQUEST_GPS_COORDS`) without checking `isSameAppOrigin` | `apps/mobile/src/components/AppWebViewShell.tsx:115-198` |
| **REL-04** | **P1** | Reliability / Accounting | COGS calculation truncates 4-decimal `landedUnitCost` via `toCents()` instead of `multiplyScale4ByPriceCents()`, causing GL/COGS drift on high-volume FMCG SKUs | `pos/lib/company/sales/pos-order-mutations.ts:305`, `order-stock-helper.ts:69,127`, `pos-return-service.ts:135,143`, `epod-partial-helper.ts:99` |
| **REL-05** | **P1** | Reliability / Concurrency | Duplicate `productId` cart lines in `createSaleOrOrder` allocate from stale `candidatesByProd` snapshot | `pos/lib/company/sales/pos-order-mutations.ts:115-119,285-319` |
| **REL-06** | **P1** | Reliability / Concurrency | Credit gate (`currentOutstandingBalance`, `maxOpenUnpaidBills`) evaluated without per-customer lock, allowing concurrent orders to breach credit limits | `pos/lib/company/sales/pos-order-mutations.ts:227-243`, `pos/lib/portal/portal-checkout-service.ts:64-107` |
| **SEC-03** | **P1** | Security (Auth) | `GET /api/auth/refresh` does not rotate refresh tokens; `POST /api/auth/refresh` lacks atomic compare-and-swap on `token_hash` | `pos/app/api/auth/refresh/route.ts:53-108,131-136` |
| **SEC-04** | **P1** | Security / Ops | `/api/health` publicly exposes `jwtSecretStatus` (`Access-Control-Allow-Origin: *`) and returns `200 OK` without checking PostgreSQL liveness | `pos/app/api/health/route.ts:27-49` |
| **SEC-05** | **P1** | Security / Scaling | Process-local `globalThis` Maps for rate limiting (`__nexaAuthRateBuckets`), session cache (`__nexaSessionCache`), and revoked sessions (`__nexaRevokedSids`), plus unvalidated `X-Forwarded-For` | `pos/lib/auth/rate-limit.ts`, `pos/lib/auth/session-cache.ts`, `pos/app/api/auth/login/route.ts:56-63` |
| **PERF-01** | **P1** | Performance / Speed | Sequential per-SKU `sweepExpiredSoftLocksInTx` + `loadWarehouseFefoCandidatesInTx` loop inside `createSaleOrOrder` (3+ RTTs × N SKUs inside write tx) | `pos/lib/company/sales/pos-order-mutations.ts:115-119` |
| **PERF-02** | **P2** | Performance / Speed | `withTenantRead` pipelined proxy falls back to 1 Describe RTT per parameterized query on `:6543` (`prepare: false`) | `pos/db/index.ts:38-49` |
| **PERF-03** | **P2** | Performance / Consistency | `getOrLoadTenantCache` inflight loader can write stale data after an intervening `invalidateTenantTags` call; sales writes bust 6 tags on every checkout | `pos/lib/cache/tenant-cache.ts:152-184`, `pos/lib/company/sales/sales-route-helpers.ts:204-213` |
| **SEC-06** | **P2** | Security (Headers) | No `Content-Security-Policy` header in `proxy.ts`; `isValidSameOriginMutation` allows missing `Origin` without checking `Sec-Fetch-Site` | `pos/proxy.ts:48-79` |
| **REL-07** | **P2** | Reliability / Architecture | Offline-first sync (`sync_outbox_logs`, Dexie.js / `expo-sqlite`) is schema-ready only; no offline write queue or sync endpoint exists yet | `pos/db/schema/08-finance-roznamcha-gl.ts`, `apps/mobile/src/components/AppWebViewShell.tsx:164-180` |
| **SEC-07** | **P2** | Security (JWT / Env) | `verifyAccessToken` does not explicitly assert `header.alg === "HS256"`; `.env.local` contains live DB/R2 credentials and must remain excluded & rotated if ever shared | `pos/lib/auth/jwt.ts:155-221`, `pos/.env.local` |
| **REL-08** | **P3** | Reliability / DX | `drizzle-kit@0.31.11` `db:push` crashes on Supabase check constraints (`TypeError: Cannot read properties of undefined (reading 'replace')`) | `pos/package.json`, `pos/drizzle.config.ts` |

---

## 3. Deep Security Audit

### 3.1 Verified Strong Security Controls
Before listing gaps, the web backend already implements strong enterprise security primitives:
1. **Password & PIN Hashing (`pos/lib/auth/password.ts`)**: Uses Node `crypto.scrypt` (async non-blocking `hashSecretAsync` / `verifySecretAsync` in runtime routes) with 16-byte random salt, 64-byte derived key, and `timingSafeEqual`.
2. **Cookie & Token Hygiene (`pos/lib/auth/auth-cookies.ts`, `pos/lib/auth/jwt.ts`)**: Both `dms_access_token` (15m TTL) and `dms_refresh_token` (24h / 30d) are `httpOnly: true`, `sameSite: "lax"`, `path: "/"`, and `secure` on HTTPS. Refresh tokens are stored SHA-256 hashed in `auth_refresh_tokens`.
3. **Database-Level Multi-Tenant Isolation (`pos/db/rls-policies.sql`)**: `ENABLE` + `FORCE ROW LEVEL SECURITY` across all tenant-scoped tables using `current_tenant_uuid()`. Special cross-tenant policy `principal_depot_stock_visibility_policy` strictly limits principals to `COMPANY_DEPOT_CONSIGNMENT` rows bound by an active `company_depot_agreements` row. `in_app_notifications` enforces per-recipient `SELECT`/`UPDATE` isolation.
4. **Database-Enforced Immutable Audit Logs (`pos/db/migrations/0007_batch_b_hardening.sql`)**: Trigger `trg_immutable_audit_logs_lock` blocks all `UPDATE` and direct `DELETE` operations on `immutable_audit_logs` at PostgreSQL level (permitting only parent tenant cascade deletes).
5. **RBAC Governance (`pos/lib/auth/rbac-engine.ts`, `pos/lib/admin/super-admin-guard.ts`)**:
   - Single server/client permission resolver (`resolveEffectivePermissions`).
   - Hard-strips `pricing.view_cost`, `pricing.view_floor`, and `pricing.view_wholesale` from `B2C_END_USER_BUYER`.
   - `validateRbacChangeSafety` blocks self-lockout (`rbac.manage_users`) and prevents non-owner privilege escalation.
   - Super Admin APIs enforce both `session.isPlatformSuperAdmin` and `admin.manage_tenants`.
6. **Media Storage Security (`pos/lib/storage/media-presets.ts`, `media-service.ts`, `local-upload/route.ts`)**:
   - Strict regex validation on UUID object keys, rejecting `..`, `\`, and leading `/`.
   - Allows only `image/webp`, `image/jpeg`, `image/png` (blocks `image/svg+xml` stored XSS).
   - Server-side magic-byte verification on `confirmMediaUpload`, deleting mismatched or oversized objects immediately.
   - HMAC-SHA256 signed upload/confirm tokens verified with `timingSafeEqual`.
   - Local upload route (`/api/company/media/local-upload`) hard-disabled in production and whenever R2/S3 is configured.
7. **Open Redirect Protection (`pos/app/api/auth/refresh/route.ts:19-27`)**: `getSafeNextPath` rejects protocol-relative (`//`) and non-`/` redirect targets.
8. **SQL Injection Resistance**: Drizzle query builder + parameterized `postgres.js` tagged templates everywhere; `queryTenantSingleRtt` binds `$1::uuid` and `$2::jsonb` via explicit PostgreSQL OIDs with zero string interpolation of user input.

---

### 3.2 Security Vulnerabilities & Remediations

#### [SEC-01] Critical — Tauri Desktop IPC Exposed to Any `https://` Origin + Null CSP
- **Files:** `apps/desktop/src-tauri/capabilities/default.json:6-13`, `apps/desktop/src-tauri/tauri.conf.json:23-25`, `apps/desktop/src-tauri/src/lib.rs:13-97`
- **Finding:**
  ```json
  "remote": {
    "urls": [
      "http://localhost:*/*",
      "http://127.0.0.1:*/*",
      "http://192.168.1.7:*/*",
      "https://*/*"
    ]
  }
  ```
  Combined with `"withGlobalTauri": true` and `"csp": null`, any external `https://` URL rendered inside the Tauri window receives full access to Tauri commands (`open_cash_drawer`, `configure_thermal_printer`, `print_escpos_receipt`, `print_receipt_html`). Furthermore, `configure_thermal_printer` accepts arbitrary `host`/`port` and writes config to disk (`save_config_to_disk`), allowing an untrusted page to SSRF internal LAN ports via `send_raw_tcp(host, port, ...)` in `printer.rs:77-97` or pop the physical cash drawer!
- **Remediation:**
  1. Replace `"https://*/*"` with your exact production origin(s) (e.g., `"https://*.nexapos.pk/*"`) and remove hardcoded LAN IP `192.168.1.7` in release builds.
  2. Set a non-null CSP in `tauri.conf.json` restricting `default-src`, `script-src`, `connect-src`, and `frame-ancestors`.
  3. Restrict `printer.rs` `send_raw_tcp` ports to a safe allowlist (e.g., `9100`, `9101`, `9102`, `515`, `631`) and validate private/LAN IP ranges if appropriate.

#### [SEC-02] Critical — Mobile WebView Missing Origin Checks on Navigation & JS Bridge
- **File:** `apps/mobile/src/components/AppWebViewShell.tsx:115-198`
- **Finding:**
  - `apps/mobile/src/config.ts` exports `isSameAppOrigin`, yet `AppWebViewShell.tsx` never calls it.
  - `onShouldStartLoadWithRequest` (lines 192–198) returns `true` for every non-native-scheme URL, allowing WebView navigation to arbitrary third-party websites.
  - `handleWebMessage` (lines 115–153) trusts `event.nativeEvent.data` without checking `event.nativeEvent.url` against `isSameAppOrigin`. An off-origin page loaded in the WebView can trigger `OPEN_EXTERNAL_URL` (`Linking.openURL(payload.url)` with arbitrary schemes like `intent://` or deep links), read device GPS (`REQUEST_GPS_COORDS`), or overwrite `SecureStore` (`SAVE_SESSION_META`).
- **Remediation:**
  1. In `onShouldStartLoadWithRequest`, allow navigation only if `isSameAppOrigin(req.url)`; open external `https://` links in the OS browser instead of the privileged WebView.
  2. In `handleWebMessage`, reject messages if `!isSameAppOrigin(event.nativeEvent.url)`.
  3. In `OPEN_EXTERNAL_URL`, allowlist only `https:`, `http:`, `tel:`, `mailto:`, `whatsapp:` schemes before calling `Linking.openURL`.

#### [SEC-03] High — Refresh Token Reuse on `GET /api/auth/refresh` & Non-Atomic `POST` Rotation
- **File:** `pos/app/api/auth/refresh/route.ts:53-108, 131-136`
- **Finding:**
  - `proxy.ts` automatically redirects expired access-token browser navigations to `GET /api/auth/refresh?next=...`. That `GET` handler mints a fresh JWT **without rotating the refresh token**, allowing a stolen refresh cookie to be reused silently for 30 days.
  - `POST /api/auth/refresh` rotates `tokenHash`, but uses `WHERE id = tokenRow.id AND is_revoked = false` instead of `WHERE id = tokenRow.id AND token_hash = oldHash AND is_revoked = false`. Concurrent refresh calls can overwrite each other or mask token replay attacks.
- **Remediation:**
  - Rotate refresh tokens atomically with `WHERE id = $1 AND token_hash = $oldHash AND is_revoked = false RETURNING id`. If 0 rows are updated on a previously valid token ID, treat as replay/theft and revoke the session family (while tolerating a short 5–10s grace window for multi-tab races).

#### [SEC-04] High — `/api/health` Leaks Security Config Status & Skips DB Readiness Check
- **File:** `pos/app/api/health/route.ts:27-49`
- **Finding:**
  - Public unauthenticated endpoint with `Access-Control-Allow-Origin: *` returns `jwtSecretStatus: "configured" | "placeholder_warning"`, `databaseConfigured`, and `schemaTablesCount`.
  - Exposing `placeholder_warning` publicly hands attackers an immediate signal that JWT signing secrets are weak/default.
- **Remediation:**
  - Remove `jwtSecretStatus` and `schemaTablesCount` from the public health response (keep them strictly inside authenticated `/api/admin/overview`).
  - Add a lightweight `SELECT 1` probe with a 2-second timeout and return HTTP `503` when PostgreSQL is unreachable.

#### [SEC-05] High — In-Memory Auth State & Unvalidated `X-Forwarded-For` Spoofing
- **Files:** `pos/lib/auth/rate-limit.ts`, `pos/lib/auth/session-cache.ts`, `pos/app/api/auth/login/route.ts:56-63`, `pos/app/api/auth/forgot-password/route.ts:26-32`, `pos/proxy.ts:121-188`
- **Finding:**
  1. `rate-limit.ts` uses `globalThis.__nexaAuthRateBuckets` keyed on `request.headers.get("x-forwarded-for")?.split(",")[0]`. Unless the reverse proxy strictly overwrites/strips client-supplied `X-Forwarded-For`, an attacker can spoof a random IP on every login attempt to bypass `MAX_IP_FAILURES`.
  2. `session-cache.ts` stores `__nexaSessionCache` (5m TTL) and `__nexaRevokedSids` (20m TTL) in process memory. `proxy.ts` does not check `isSessionIdRevoked(claims.sid)` (and Edge/Node workers do not share memory). If a compromised staff member's session is revoked in `/company/logs`, their JWT stays valid at proxy level for up to 15 minutes, and across multi-node deployments peer nodes retain cached sessions for up to 5 minutes.
- **Remediation:**
  - When scaling beyond a single Coolify container, move rate limits, revoked `sid` set, and session cache to Redis (Upstash / self-hosted Redis) via the existing `TenantCacheBackend` interface pattern.
  - Extract client IP from your trusted proxy's rightmost/verified header (e.g., `cf-connecting-ip`, `x-real-ip` set by Nginx/Traefik, or Vercel's `x-forwarded-for` last hop).

#### [SEC-06] Medium — Missing `Content-Security-Policy` Header & Missing `Origin` Fallback in CSRF Check
- **File:** `pos/proxy.ts:48-79`
- **Finding:**
  - `applySecurityHeaders` sets `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `HSTS`, but omits `Content-Security-Policy`.
  - `isValidSameOriginMutation` returns `true` whenever `Origin` is omitted (`if (!origin) return true;`).
- **Remediation:**
  - Add a baseline `Content-Security-Policy` header (allowing `'self'`, R2 media bucket origin, and nonce/hash for `THEME_INIT_SCRIPT` in `app/layout.tsx`).
  - In `isValidSameOriginMutation`, if `Origin` is absent, also check `Sec-Fetch-Site`: block if present and equal to `"cross-site"`.

#### [SEC-07] Medium — JWT Header `alg` Assertion & Local Secret Hygiene
- **Files:** `pos/lib/auth/jwt.ts:155-221`, `pos/.env.local`
- **Finding:**
  - `verifyAccessToken` verifies HMAC-SHA256 unconditionally (so `alg: "none"` cannot forge a signature), but should explicitly decode `headerSegment` and assert `header.alg === "HS256"` and `header.typ === "JWT"` for defense-in-depth.
  - `pos/.env.local` contains live PostgreSQL, JWT, and Cloudflare R2 credentials. Ensure `.env.local` is never bundled into shared repo copies/backups and rotate any exposed keys.

---

## 4. Deep Performance & Speed Audit

### 4.1 Verified High-Performance Patterns
1. **Single-RTT Workspace CTE Engine (`pos/db/single-rtt.ts`)**: `queryTenantSingleRtt` executes multi-CTE tenant dashboards and workspaces in strictly **1.0 WAN round-trip**, passing explicit PostgreSQL OIDs (`PG_OID.UUID`, `PG_OID.JSONB`, etc.) to prevent `postgres.js` from issuing an extra `Parse + Describe + Flush` round-trip when `prepare: false` is active on `:6543`.
2. **Partial & Covering Index Strategy (`pos/db/migrations/0004_production_perf_indexes.sql`, `0005_partial_covering_indexes.sql`)**:
   - Covering partial indexes on `stock_balances` (`WHERE quantity_in_base_uom > 0`), `stock_reservations` (`WHERE status = 'ACTIVE_LOCK'`), `sales_invoices` (`WHERE balance_due_on_khata > 0`), `payment_collections`, `post_dated_cheque_vault`, and `maker_checker_approvals` (`WHERE status = 'PENDING'`).
   - Keyset-ready descending composite indexes on `immutable_audit_logs` and `journal_entries`.
   - Zero hot single-row summary triggers (avoids POS checkout row lock contention).
3. **Runtime Observability (`pos/lib/perf/request-profiler.ts`, `pos/instrumentation.ts`)**:
   - Subscribes to `diagnostics_channel("postgres:query")` via `AsyncLocalStorage` to measure `sqlQueryCount`, `wireRttCount`, merged DB span duration, and `slowestSql` per request.
   - Pre-warms 2 DB TCP/TLS sockets at Node server boot (`warmDatabasePool(2)`).
4. **Frontend Optimization (`pos/next.config.ts`, `pos/lib/client/use-workspace-query.ts`)**:
   - Next.js `16.4.5` with Turbopack + `reactCompiler: true` + `cacheComponents: false` (zero stale POS/Khata SSR caches).
   - TanStack Query with tenant-scoped keys, `AbortController` registry, and intent prefetch map (`ROUTE_API_PREFETCH_MAP`).

---

### 4.2 Performance & Speed Bottlenecks

#### [PERF-01] High — N+1 Sequential Queries Inside `createSaleOrOrder` Write Transaction
- **File:** `pos/lib/company/sales/pos-order-mutations.ts:115-119, 285-319`
- **Finding:**
  ```ts
  for (const pid of productIds) {
    await sweepExpiredSoftLocksInTx(tx, session.activeTenantId, pid);
    candidatesByProd.set(pid, await loadWarehouseFefoCandidatesInTx(tx, session.activeTenantId, wh.id, pid));
  }
  ```
  - Inside `loadWarehouseFefoCandidatesInTx`, it queries `stock_balances` + `inventory_batches` AND re-queries `warehouses` (`warehouseName`) on **every single SKU** even though `wh` was already loaded on line 76!
  - On a 20-SKU B2B wholesale order over a 40ms WAN link to Supabase, this loop alone executes **60 sequential queries (~2.4 seconds)** while holding an open database transaction, followed by another `2–4` sequential queries per line for `adjustStockBucketInTx` and `tx.insert(salesOrderLines)`.
- **Remediation:**
  1. Sweep expired soft locks once for all `productIds` (`inArray(stockReservations.productId, productIds)`).
  2. Load all FEFO candidates for `(warehouseId, productIds)` in **1 batch query** using `inArray(stockBalances.productId, productIds)`, passing `wh.warehouseName` directly instead of re-querying `warehouses`.
  3. Batch-insert `salesOrderLines` and `stockReservations` in single multi-row `INSERT` statements.
  - **Expected speedup:** Cuts 20-SKU checkout DB time by **~65–80%** (from ~2.5s+ down to ~350–500ms on WAN).

#### [PERF-02] Medium — `withTenantRead` Pipelined Proxy Loses 1-RTT Benefit on `:6543` (`prepare: false`)
- **File:** `pos/db/index.ts:28-61`
- **Finding:**
  - `createPipelinedReadProxy` calls `reserved.unsafe(queryStr, params, { prepare: false, simple: false })` inside `reserved.batch(...)`.
  - As line 46 acknowledges (`// Under prepare:false with untyped params, each parameterized query triggers a Describe RTT`), when running against Supabase Transaction Pooler (`:6543`), `postgres.js` must execute a `Describe` round-trip for every parameterized query in the batch, negating the single-RTT batching optimization.
- **Remediation:**
  - Prefer `DATABASE_SESSION_URL` (`:5432` session pooler or direct VPS PostgreSQL where `isPreparedPoolEnabled = true`) in production, OR progressively migrate hot `withTenantRead` endpoints to `queryTenantSingleRtt` (typed OIDs).

#### [PERF-03] Medium — L1 Tenant Cache Stale-Inflight Race & Broad 6-Tag Busting
- **Files:** `pos/lib/cache/tenant-cache.ts:152-193`, `pos/lib/company/sales/sales-route-helpers.ts:204-213`
- **Finding:**
  1. **Stale-Inflight Cache Poisoning:** If `getOrLoadTenantCache` starts `loader()` at `T0`, a mutation calls `invalidateTenantTags` at `T1`, and `loader()` resolves at `T2`, `runtime.backend.set(...)` writes the stale `T0` snapshot back into cache for the full TTL.
  2. **Broad Tag Invalidation:** Every `POST`/`PATCH`/`DELETE` through `withSalesApiSession` invalidates 6 tags (`dashboard`, `sales`, `inventory`, `khata`, `finance`, `logs`), causing near-zero cache hit rates on `/company` dashboard and `/company/finance` during peak POS billing hours.
  3. **Single-Process Only:** `MemoryLruTenantCache` does not synchronize across multiple Node instances.
- **Remediation:**
  1. Track a monotonic per-tag invalidation epoch (`tagVersion: Map<string, number>`). Capture versions before `loader()` starts; skip `backend.set()` if any tag version incremented while inflight.
  2. Scope invalidations per action (e.g., POS cash sale invalidates `sales`, `inventory`, `dashboard`; skips `khata` if `creditDeltaCents === 0`).
  3. Plug a Redis `TenantCacheBackend` via `setTenantCacheBackend()` when scaling horizontally.

#### [PERF-04] Low — Unfiltered `sales_invoices` Load During Checkout Credit Gate
- **File:** `pos/lib/company/sales/pos-order-mutations.ts:112`, `pos/lib/portal/portal-checkout-service.ts:104-106`
- **Finding:**
  ```ts
  tx.select({ invoiceDate: salesInvoices.invoiceDate, balanceDueOnKhata: salesInvoices.balanceDueOnKhata })
    .from(salesInvoices)
    .where(and(eq(salesInvoices.tenantId, session.activeTenantId), eq(salesInvoices.customerId, cust.id)))
  ```
  - Fetches **every historical invoice ever created** for that customer (even thousands of fully paid invoices with `balance_due_on_khata = 0.00`), then filters `toCents(i.balanceDueOnKhata) > 0` in JavaScript!
  - Worse, omitting `gt(salesInvoices.balanceDueOnKhata, "0.00")` prevents PostgreSQL from using the partial covering index `idx_invoices_unpaid_partial` (`WHERE balance_due_on_khata > 0`)!
- **Remediation:**
  - Add `gt(salesInvoices.balanceDueOnKhata, "0.00")` to the `WHERE` clause in both `pos-order-mutations.ts:112` and `portal-checkout-service.ts:106` so PostgreSQL serves an instant index-only scan on `idx_invoices_unpaid_partial`.

---

## 5. Deep Reliability & Data Integrity Audit

### 5.1 Critical Bugs Found (Must Fix Before Production)

#### [REL-01] P0 — Duplicate Preemption Loop Causes Stock Corruption in `preemptLocksForProductInTx`
- **File:** `pos/lib/company/sales/pos-invoice-helpers.ts:77-98`
- **Exact Code Defect:**
  - Lines `77–88` execute `await Promise.all(toPreempt.map(async (lock) => { ... adjustStockBucketInTx(-q); adjustStockBucketInTx(+q); }))`.
  - Lines `89–98` immediately execute an **identical second `for (const lock of toPreempt)` loop** repeating the exact same DB updates and bucket transfers!
- **Impact:**
  - Every time a walk-in POS sale preempts a field order's soft-lock, `SOFT_LOCKED_RESERVED` is deducted **twice (`-2q`)** and `SALEABLE` is incremented **twice (`+2q`)**.
  - If `SOFT_LOCKED_RESERVED` only held `q`, the second loop throws `409 INSUFFICIENT_STOCK` and rolls back the POS checkout (making POS preemption 100% broken).
  - If other active orders hold reserved stock on the same batch (`SOFT_LOCKED_RESERVED >= 2q`), **the transaction succeeds while silently stealing `q` from another active order's reservation and inflating `SALEABLE` inventory by `+q`!**
- **Remediation:**
  - Delete the `Promise.all` block (lines `77–88`) and keep ONLY the sequential `for (const lock of toPreempt)` loop (also avoiding concurrent `tx` queries under `postgres@4.1.0`). Also add `AND status = 'ACTIVE_LOCK'` with `.returning({ id: stockReservations.id })` before moving stock buckets.

#### [REL-02] P0 — `postgres@4.1.0` Concurrent `Promise.all` Transaction Crash (`serializers[i] is not a function`)
- **Files:** `pos/db/client.ts:20-32`, `pos/package.json:22` (`"postgres": "^4.1.0"`), and **56 `Promise.all` sites across 44 functions in `pos/lib/`** (including `batch-stock-service.ts:48`, `pos-order-mutations.ts:73,96`, `gl-engine.ts:204`, `dispatch-fleet-service.ts:63,116`, `finance-mutations.ts:73,208,216`, `pos-return-service.ts:57`, `portal-checkout-service.ts:64,88`, `stock-bucket-ops.ts:27`)
- **Verified Live Failure:**
  During `npm.cmd --prefix pos run db:seed:demo` against Supabase Transaction Pooler (`:6543`, `prepare: false`), `receiveSupplyBatch` (`batch-stock-service.ts:48`) crashed immediately with:
  ```
  TypeError: serializers[i] is not a function
      at serialize (pos/node_modules/postgres/src/connection.js:571:57)
      at described (pos/node_modules/postgres/src/connection.js:606:18)
  ```
- **Root Cause:**
  - Inside `db.transaction` (`withTenantContext`), Drizzle binds all `tx` queries to **a single reserved PostgreSQL connection**.
  - When multiple parameterized queries run concurrently via `Promise.all([tx.select(...), tx.select(...)])` on one connection with `prepare: false`, `postgres@4.1.0` pipelines `Describe` frames on the wire and hits an internal serializer-cache mismatch in `connection.js:565-606`.
  - Additionally, PostgreSQL transactions execute statements serially on a single backend connection anyway—so `Promise.all` on `tx` provides limited benefit while risking wire-protocol corruption and random `500` errors on POS billing, GRN receiving, GL posting, and PDC clearance!
- **Remediation (Defense-in-Depth):**
  1. **Immediate Driver Fix:** Pin/test `postgres@3.4.x` (stable v3 line) OR configure `DATABASE_SESSION_URL` (`:5432` session pooler with `prepare: true`) and verify with `npm run db:seed:demo` + full `pos/scripts/reusable/db-verify/*` suite.
  2. **Structural Fix:** Replace `Promise.all` over `tx.*` inside `withTenantContext` with sequential `await` calls (or single SQL CTEs / multi-row updates), especially inside `gl-engine.ts:204`, `batch-stock-service.ts:48`, `pos-order-mutations.ts:73,96`, `dispatch-fleet-service.ts:63,116`, and `finance-mutations.ts:73`.

#### [REL-03] P0 — Race Condition in `sweepExpiredSoftLocksInTx` Allows Double-Release of Reserved Stock
- **File:** `pos/lib/company/sales/stock-bucket-ops.ts:148-196`
- **Finding:**
  - `sweepExpiredSoftLocksInTx` reads `expiredRows` (`status = 'ACTIVE_LOCK' AND soft_lock_expires_at <= NOW()`) without `FOR UPDATE SKIP LOCKED`, then loops `await tx.update(stockReservations).set({ status: "EXPIRED" }).where(eq(stockReservations.id, row.id))` without filtering `AND status = 'ACTIVE_LOCK'` or checking if a row was actually updated.
- **Impact:**
  - Two concurrent transactions sweeping the same expired soft-locks both transition the row to `EXPIRED` and both move `qtyScale4` from `SOFT_LOCKED_RESERVED` to `SALEABLE`—either throwing spurious `409 INSUFFICIENT_STOCK` or silently corrupting stock bucket totals.
- **Remediation:**
  - Atomically claim expired reservations in one statement:
    ```sql
    UPDATE stock_reservations
    SET status = 'EXPIRED'
    WHERE id IN (
      SELECT id FROM stock_reservations
      WHERE tenant_id = $1 AND status = 'ACTIVE_LOCK' AND soft_lock_expires_at <= NOW()
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, stock_balance_id, product_id, batch_id, reserved_base_qty;
    ```
  - Only move stock buckets for the rows returned by that atomic `UPDATE ... RETURNING`.

---

### 5.2 High-Severity Data Integrity & Reliability Issues

#### [REL-04] P1 — COGS Truncation From 4-Decimal `landedUnitCost` to 2-Decimal Cents
- **Files:**
  - `pos/lib/company/sales/pos-order-mutations.ts:305`
  - `pos/lib/company/sales/order-stock-helper.ts:69, 127`
  - `pos/lib/company/sales/pos-return-service.ts:135, 143`
  - `pos/lib/company/sales/epod-partial-helper.ts:99`
- **Finding:**
  - `inventory_batches.landed_unit_cost` is `numeric(14, 4)` (4 decimals). `pos/lib/core-engine/money.ts:64` explicitly defines `multiplyScale4ByPriceCents(qtyScale4, unitCostScale4)` for 4-decimal costs.
  - However, all four sales/return/dispatch files call `roundDivHalfUp(toCents(landedUnitCost) * takeScale4, BI_SCALE4)`, which rounds `landedUnitCost` to 2 decimals *before* multiplying by quantity.
- **Impact:**
  - For 10,000 units at landed cost `Rs. 1.2545`, `toCents` truncates to `1.25` (`Rs. 12,500.00` instead of `Rs. 12,545.00`)—creating permanent `Rs. 45.00` drift between Inventory Asset (`1300`) and COGS (`5000`) on a single invoice.
- **Remediation:**
  - Replace `roundDivHalfUp(toCents(unitCost) * qtyScale4, BI_SCALE4)` with `multiplyScale4ByPriceCents(qtyScale4, toScale4(unitCost))` across all four files.

#### [REL-05] P1 — Stale Batch Snapshot When Cart Contains Duplicate `productId` Lines
- **File:** `pos/lib/company/sales/pos-order-mutations.ts:115-119, 285-319`
- **Finding:**
  - `candidatesByProd` is loaded once before the line loop. If a cart contains two lines for the same `productId` (e.g., `1 MASTER_CARTON` + `4 PIECE` of the same SKU), line 1 deducts from `SALEABLE` in DB without decrementing `availableBaseQty` in `candidatesByProd.get(line.productId)`. Line 2 re-allocates the exact same batch quantity, causing `409 INSUFFICIENT_STOCK` or wrong FEFO batch attribution.
- **Remediation:**
  - Decrement `availableBaseQty` on the in-memory `candidates` array after each allocated slice (or re-fetch/merge duplicate product quantities before FEFO allocation).

#### [REL-06] P1 — Concurrent Credit-Limit Bypass Race on `customers`
- **Files:** `pos/lib/company/sales/pos-order-mutations.ts:227-243`, `pos/lib/portal/portal-checkout-service.ts:64-107`
- **Finding:**
  - Credit checks read `customers.currentOutstandingBalance` and `salesInvoices` without locking the customer row. Two simultaneous credit orders (e.g., portal + field order taker, or double-clicked submit without idempotency key) can both pass `nextBal <= creditLimitAmount` and jointly exceed the customer's credit cap.
- **Remediation:**
  - Acquire `SELECT pg_advisory_xact_lock(hashtext(tenantId || '|CUST_CREDIT|' || customerId))` before evaluating credit gate rules whenever `creditDeltaCents > 0` (or `paymentMode === "KHATA_CREDIT"`).
  - Add an optional `idempotencyKey` header/column on `sales_orders` and `payment_collections` to prevent duplicate submissions on flaky mobile 3G/4G networks.

#### [REL-07] P2 — Offline Resilience Gap (`sync_outbox_logs` Unimplemented)
- **Files:** `pos/db/schema/08-finance-roznamcha-gl.ts`, `apps/mobile/src/components/AppWebViewShell.tsx:164-180`
- **Finding:**
  - While `AGENTS.md` and `docs/12` specify local SQLite/Dexie offline POS billing and `sync_outbox` synchronization, `sync_outbox_logs` is currently only read in Super Admin audit/overview queries. When offline, `AppWebViewShell` displays an offline retry box (`Connection Offline`) rather than queueing offline orders/scans.
- **Remediation:**
  - If true offline POS / field booking is required for launch, implement Dexie.js (Web/Desktop) + `expo-sqlite` (Mobile) outbox persistence paired with an idempotent `/api/sync/outbox` ingestion endpoint.

#### [REL-08] P3 — Drizzle Kit `db:push` Introspection Crash on Supabase
- **Files:** `pos/package.json` (`drizzle-kit: ^0.31.11`), `pos/drizzle.config.ts`
- **Finding:**
  - Running `npm run db:push` against Supabase fails with `TypeError: Cannot read properties of undefined (reading 'replace')` in `drizzle-kit/bin.cjs:17861` due to Supabase check-constraint introspection.
- **Remediation:**
  - Use deterministic SQL migrations (`drizzle-kit migrate` + `pos/scripts/reusable/migrations/apply-all-production-migrations.ts`) for all staging/production deployments instead of `db:push`, and add `"schemaFilter": ["public"]` in `pos/drizzle.config.ts`.

---

## 6. Recommended Execution Roadmap

### Phase 1 — Immediate Production Blockers (Day 1–2)
1. **Fix `REL-01`**: Remove duplicate `Promise.all` loop in `pos/lib/company/sales/pos-invoice-helpers.ts:77-88`.
2. **Fix `REL-02`**: Resolve `postgres@4.1.0` `Promise.all` transaction crash (pin `postgres` or serialize `tx` queries in `withTenantContext` + verify `npm run db:seed:demo` passes end-to-end).
3. **Fix `REL-03`**: Convert `sweepExpiredSoftLocksInTx` to atomic `UPDATE ... FOR UPDATE SKIP LOCKED ... RETURNING`.
4. **Fix `SEC-01` & `SEC-02`**: Lock down Tauri `capabilities/default.json` + `csp` and Mobile `AppWebViewShell.tsx` origin validation.

### Phase 2 — Financial Accuracy & Auth Hardening (Day 3–5)
5. **Fix `REL-04`**: Switch COGS calculations to `multiplyScale4ByPriceCents(qtyScale4, toScale4(landedUnitCost))`.
6. **Fix `REL-05` & `REL-06`**: Update in-memory FEFO candidates across multi-line duplicate SKUs and add per-customer credit advisory lock + order idempotency key.
7. **Fix `SEC-03` & `SEC-04`**: Rotate refresh tokens atomically on `GET` & `POST /api/auth/refresh`; strip `jwtSecretStatus` from `/api/health` and add a real `SELECT 1` readiness probe.
8. **Fix `PERF-01` & `PERF-04`**: Batch FEFO/soft-lock queries in `createSaleOrOrder` and add `gt(salesInvoices.balanceDueOnKhata, "0.00")` to unlock `idx_invoices_unpaid_partial`.

### Phase 3 — Horizontal Scale & Offline Readiness (Week 2+)
9. **Fix `SEC-05` & `PERF-03`**: Add tag-epoch guard to `tenant-cache.ts`; move rate limiter, revoked `sid` store, and L1 cache to Redis before multi-replica deployment.
10. **Fix `SEC-06` & `SEC-07`**: Add strict `Content-Security-Policy` header in `proxy.ts`, check `Sec-Fetch-Site` when `Origin` is absent, and assert `header.alg === "HS256"` in `verifyAccessToken`.
11. **Address `REL-07`**: Implement offline `sync_outbox` queue + `/api/sync/outbox` if offline billing/SFA is in launch scope.


---

## 7. Remediation Status Log (Applied & Verified)

All actionable **P0, P1, P2, and P3** code-level findings from this audit were fixed and verified on **2026-12-09**.

| ID | Status | Summary of Applied Fix | Modified File(s) |
| :---: | :---: | :--- | :--- |
| **REL-01** | **FIXED** | Removed duplicate `Promise.all` preemption loop; added atomic `UPDATE ... WHERE id = $1 AND status = 'ACTIVE_LOCK' RETURNING id` claim before moving stock buckets | `pos/lib/company/sales/pos-invoice-helpers.ts` |
| **REL-02** | **FIXED** | Added `serializeTransactionClient` queue proxy inside `withTenantContext` and `withUserContext` (including nested `savepoint`) to eliminate `postgres@4.1.0` concurrent `Describe`/`serializers[i]` races across all transactional callers; converted `gl-engine.ts` and `stock-bucket-ops.ts` loops to sequential awaits | `pos/db/index.ts`, `pos/lib/core-engine/gl-engine.ts`, `pos/lib/company/sales/stock-bucket-ops.ts` |
| **REL-03** | **FIXED** | Added atomic `UPDATE ... WHERE id = $1 AND status = 'ACTIVE_LOCK' RETURNING id` claim inside `sweepExpiredSoftLocksInTx` so concurrent sweepers never double-release soft-locked stock | `pos/lib/company/sales/stock-bucket-ops.ts` |
| **REL-04** | **FIXED** | Replaced 2-decimal `toCents(landedUnitCost)` COGS math with 4-decimal `multiplyScale4ByPriceCents(qtyScale4, toScale4(unitCost))` across sales, dispatch, partial e-POD, and counter returns | `pos/lib/company/sales/pos-order-mutations.ts`, `pos/lib/company/sales/order-stock-helper.ts`, `pos/lib/company/sales/pos-return-service.ts`, `pos/lib/company/sales/epod-partial-helper.ts` |
| **REL-05** | **FIXED** | Decremented `availableBaseQty` on in-memory FEFO candidates after each allocated slice so multi-line carts containing duplicate SKUs never reuse exhausted batch quantities | `pos/lib/company/sales/pos-order-mutations.ts`, `pos/lib/portal/portal-checkout-service.ts` |
| **REL-06** | **FIXED** | Added per-customer `pg_advisory_xact_lock(hashtext(tenantId\|CUST_CREDIT\|customerId))` before credit gate checks in both POS/SFA and Portal checkout | `pos/lib/company/sales/pos-order-mutations.ts`, `pos/lib/portal/portal-checkout-service.ts` |
| **REL-08** | **FIXED** | Scoped Drizzle Kit introspection to `schemaFilter: ["public"]` to avoid Supabase internal schema check-constraint crashes | `pos/drizzle.config.ts` |
| **SEC-01** | **FIXED** | Removed `"https://*/*"` wildcard from Tauri capability remote URLs, added strict CSP in `tauri.conf.json`, and allowlisted thermal printer TCP ports (`9100`, `9101`, `9102`, `515`, `631`) in `printer.rs` | `apps/desktop/src-tauri/capabilities/default.json`, `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/src/printer.rs` |
| **SEC-02** | **FIXED** | Enforced `isSameAppOrigin` on both `onShouldStartLoadWithRequest` and `handleWebMessage` (`onMessage`) in Expo WebView; allowlisted safe URL schemes on `OPEN_EXTERNAL_URL` | `apps/mobile/src/components/AppWebViewShell.tsx` |
| **SEC-03** | **FIXED** | Unified atomic compare-and-swap refresh token rotation (`WHERE id = $1 AND token_hash = $oldHash AND is_revoked = false RETURNING id`) across both `GET` and `POST /api/auth/refresh` | `pos/app/api/auth/refresh/route.ts` |
| **SEC-04** | **FIXED** | Removed `jwtSecretStatus` & `schemaTablesCount` from public `/api/health`; added real 2s-timeout PostgreSQL `SELECT 1` readiness probe returning HTTP `503` when DB is unreachable | `pos/app/api/health/route.ts` |
| **SEC-06** | **FIXED** | Added `Content-Security-Policy` header in `proxy.ts` and rejected `Sec-Fetch-Site: cross-site` mutations when `Origin` is absent | `pos/proxy.ts` |
| **SEC-07** | **FIXED** | Added explicit JWT header validation (`alg === "HS256"` and `typ === "JWT"`) in `verifyAccessToken` | `pos/lib/auth/jwt.ts` |
| **PERF-01** | **FIXED** | Added `loadWarehouseFefoCandidatesBatchInTx` and multi-product `sweepExpiredSoftLocksInTx`, eliminating per-SKU N+1 queries inside `createSaleOrOrder` and `checkoutPortalCart` | `pos/lib/company/sales/stock-bucket-ops.ts`, `pos/lib/company/sales/pos-order-mutations.ts`, `pos/lib/portal/portal-checkout-service.ts` |
| **PERF-03** | **FIXED** | Added monotonic `tagVersions` epoch guard in `tenant-cache.ts` so inflight loaders cannot write stale data after an intervening `invalidateTenantTags` call | `pos/lib/cache/tenant-cache.ts` |
| **PERF-04** | **FIXED** | Added `gt(salesInvoices.balanceDueOnKhata, "0.00")` to checkout credit-gate invoice queries so PostgreSQL uses partial covering index `idx_invoices_unpaid_partial` | `pos/lib/company/sales/pos-order-mutations.ts`, `pos/lib/portal/portal-checkout-service.ts` |

### Remaining Infrastructure / Roadmap Items (External Services Required)
- **SEC-05 (Distributed Redis Store):** Migrate `rate-limit.ts`, `session-cache.ts` (`revokedSids`), and `tenant-cache.ts` backend to Redis before scaling beyond a single Node container.
- **PERF-02 (Session Pooler):** Prefer `DATABASE_SESSION_URL` (`:5432`, `prepare: true`) in production for prepared-statement performance on `withTenantRead`.
- **REL-07 (Offline Sync Outbox):** Build Dexie.js / `expo-sqlite` local queue + `/api/sync/outbox` endpoint when full offline billing/SFA enters release scope.
