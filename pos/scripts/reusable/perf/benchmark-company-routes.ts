import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { eq } from "drizzle-orm";
import { closeDatabaseConnection, db, pgClient } from "@/db";
import { globalUsers, tenantBranches, tenantMemberships, tenants } from "@/db/schema/01-tenant-and-network";
import { ROLE_DEFAULT_PERMISSIONS } from "@/lib/auth/permissions-catalog";
import { hydrateSessionForUserAndTenant, type HydratedSessionPayload } from "@/lib/auth/session";
import { getAuditLogsWorkspaceData } from "@/lib/company/admin/audit-service";
import { getExecutiveDashboardData } from "@/lib/company/dashboard/dashboard-queries";
import { getRbacWorkspaceData } from "@/lib/company/admin/rbac-queries";
import { getSettingsWorkspaceData } from "@/lib/company/admin/settings-queries";
import { getStaffWorkspaceData } from "@/lib/company/admin/staff-queries";
import { listConsumersDirectoryData, listTradeDirectoryData } from "@/lib/company/directory/directory-queries";
import { getFinanceWorkspaceData } from "@/lib/company/finance/finance-queries";
import { getKhataWorkspaceData } from "@/lib/company/finance/khata-queries";
import { getStorefrontInventoryData } from "@/lib/company/inventory/storefront-queries";
import { getShopWorkspaceData } from "@/lib/company/sales/shop-360-query";
import { getSalesWorkspaceData } from "@/lib/company/sales/shop-workspace-queries";
import { runWithPerfProfile, type PerfMetricsSnapshot } from "@/lib/perf/request-profiler";

export interface RouteBenchmarkRow {
  route: string;
  coldMs: number;
  warmAvgMs: number;
  dbColdMs: number;
  dbWarmAvgMs: number;
  sqlQueryCount: number;
  wireRttCount: number;
  payloadKb: number;
}

async function resolveOwnerSession(): Promise<HydratedSessionPayload> {
  const [owner] = await db.select().from(globalUsers).where(eq(globalUsers.email, "owner@almeezan.test")).limit(1);
  if (!owner) throw new Error("Demo user owner@almeezan.test not found. Run npm run db:seed:demo first.");
  const hydrated = await hydrateSessionForUserAndTenant(owner.id, "al-meezan");
  if (hydrated) return hydrated;

  const [tenant] = await db.select().from(tenants).where(eq(tenants.slug, "al-meezan")).limit(1);
  const [branch] = await db.select().from(tenantBranches).where(eq(tenantBranches.tenantId, tenant.id)).limit(1);
  const [mem] = await db.select().from(tenantMemberships).where(eq(tenantMemberships.globalUserId, owner.id)).limit(1);
  return {
    userId: owner.id,
    fullName: owner.fullName,
    email: owner.email,
    phone: owner.phone,
    isPlatformSuperAdmin: false,
    membershipId: mem.id,
    activeTenantId: tenant.id,
    activeTenantSlug: tenant.slug,
    activeTenantTradeName: tenant.tradeName,
    activeBranchId: branch?.id ?? null,
    activeBranchName: branch?.branchName ?? null,
    roleType: "OWNER_CEO",
    employeeCode: mem.employeeCode,
    linkedCustomerId: null,
    linkedSupplierId: null,
    orderScope: "ANY_CUSTOMER",
    permissions: [...ROLE_DEFAULT_PERMISSIONS.OWNER_CEO],
    homeRoute: "/company/sales",
    brandConfig: {
      displayBrandName: tenant.tradeName,
      themePrimaryHex: "#1E3A8A",
      themeSecondaryHex: "#1E293B",
      enablePosCounter: true,
      enableOrderTakerSfa: true,
      enableB2bRetailerPortal: true,
      enableB2cEndUserPortal: true,
    },
    availableTenants: [],
  };
}

async function measureLoader(route: string, fn: () => Promise<unknown>): Promise<RouteBenchmarkRow> {
  const cold = await runWithPerfProfile(route, fn);
  const warm1 = await runWithPerfProfile(route, fn);
  const warm2 = await runWithPerfProfile(route, fn);

  const avg = (a: PerfMetricsSnapshot, b: PerfMetricsSnapshot, pick: (x: PerfMetricsSnapshot) => number): number =>
    Math.round(((pick(a) + pick(b)) / 2) * 10) / 10;

  return {
    route,
    coldMs: cold.metrics.totalMs,
    warmAvgMs: avg(warm1.metrics, warm2.metrics, (x) => x.totalMs),
    dbColdMs: cold.metrics.dbMs,
    dbWarmAvgMs: avg(warm1.metrics, warm2.metrics, (x) => x.dbMs),
    sqlQueryCount: warm1.metrics.sqlQueryCount,
    wireRttCount: warm1.metrics.wireRttCount,
    payloadKb: warm1.metrics.payloadKb,
  };
}

function parseServerTiming(header: string | null): { dbMs: number; qCount: number; rttCount: number; kb: number } {
  if (!header) return { dbMs: 0, qCount: 0, rttCount: 0, kb: 0 };
  const dbMatch = header.match(/db;dur=([0-9.]+)/);
  const qMatch = header.match(/qcount;dur=0;desc="(\d+)"/);
  const rttMatch = header.match(/rtt;dur=0;desc="(\d+)"/);
  const kbMatch = header.match(/payload;dur=0;desc="([0-9.]+)kb"/);
  return {
    dbMs: dbMatch ? Number(dbMatch[1]) : 0,
    qCount: qMatch ? Number(qMatch[1]) : 0,
    rttCount: rttMatch ? Number(rttMatch[1]) : 0,
    kb: kbMatch ? Number(kbMatch[1]) : 0,
  };
}

async function runHttpBenchmark(baseUrl: string): Promise<RouteBenchmarkRow[]> {
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "owner@almeezan.test", password: process.env.SEED_DEMO_PASSWORD || "DemoPass#2026" }),
  });
  if (!loginRes.ok) throw new Error(`HTTP login failed: ${loginRes.status}`);
  const cookies = loginRes.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

  const apiTargets: Array<[string, string]> = [
    ["/company", "/api/company/dashboard?range=7D"],
    ["/company/sales", "/api/company/sales"],
    ["/company/inventory", "/api/company/inventory/storefront"],
    ["/company/finance", "/api/company/finance"],
    ["/company/khata", "/api/company/khata"],
    ["/company/retailers", "/api/company/directory/trade-accounts"],
    ["/company/end-users", "/api/company/directory/consumers"],
    ["/company/staff", "/api/company/staff"],
    ["/company/rbac", "/api/company/rbac"],
    ["/company/logs", "/api/company/logs"],
    ["/company/settings", "/api/company/settings"],
  ];

  const out: RouteBenchmarkRow[] = [];
  for (const [route, apiPath] of apiTargets) {
    const hit = async () => {
      const t0 = performance.now();
      const res = await fetch(`${baseUrl}${apiPath}`, { headers: { Cookie: cookies } });
      const text = await res.text();
      const totalMs = Math.round((performance.now() - t0) * 10) / 10;
      const st = parseServerTiming(res.headers.get("Server-Timing"));
      return { totalMs, ...st, kb: st.kb || Math.round((Buffer.byteLength(text, "utf8") / 1024) * 10) / 10 };
    };
    const cold = await hit();
    const w1 = await hit();
    const w2 = await hit();
    out.push({
      route,
      coldMs: cold.totalMs,
      warmAvgMs: Math.round(((w1.totalMs + w2.totalMs) / 2) * 10) / 10,
      dbColdMs: cold.dbMs,
      dbWarmAvgMs: Math.round(((w1.dbMs + w2.dbMs) / 2) * 10) / 10,
      sqlQueryCount: w1.qCount,
      wireRttCount: w1.rttCount,
      payloadKb: w1.kb,
    });
  }
  return out;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const httpIdx = args.indexOf("--http");
  const outIdx = args.indexOf("--out");
  const outPath = outIdx >= 0 && args[outIdx + 1] ? resolve(process.cwd(), args[outIdx + 1]) : null;

  let rows: RouteBenchmarkRow[];
  if (httpIdx >= 0 && args[httpIdx + 1]) {
    rows = await runHttpBenchmark(args[httpIdx + 1]);
  } else {
    await pgClient`SELECT 1`;
    const session = await resolveOwnerSession();
    const targets: Array<[string, () => Promise<unknown>]> = [
      ["layout:alerts", async () => ({ skippedInSsrLayout: true })],
      ["/company", () => getExecutiveDashboardData(session, { range: "7D" })],
      ["/company/sales", () => getSalesWorkspaceData(session, { tab: "DESK" })],
      ["/company/sales?walkIn=1", () => getShopWorkspaceData(session, { customerId: null, isWalkIn: true, warehouseId: null })],
      ["/company/inventory", () => getStorefrontInventoryData(session, { tab: "CATALOG" })],
      ["/company/finance", () => getFinanceWorkspaceData(session, { tab: "ROZNAMCHA" })],
      ["/company/khata", () => getKhataWorkspaceData(session, { tab: "CUSTOMERS" })],
      ["/company/retailers", () => listTradeDirectoryData(session)],
      ["/company/end-users", () => listConsumersDirectoryData(session)],
      ["/company/staff", () => getStaffWorkspaceData(session, { tab: "DIRECTORY" })],
      ["/company/rbac", () => getRbacWorkspaceData(session, { tab: "GROUPS" })],
      ["/company/logs", () => getAuditLogsWorkspaceData(session, {}, { tab: "AUDIT" })],
      ["/company/settings", () => getSettingsWorkspaceData(session, { tab: "PROFILE" })],
    ];
    rows = [];
    for (const [route, fn] of targets) {
      rows.push(await measureLoader(route, fn));
    }
  }

  console.log("\n| Route | Cold (ms) | Warm Avg (ms) | DB Cold (ms) | DB Warm (ms) | SQL Queries | Wire RTTs | Payload (KB) |");
  console.log("| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  for (const r of rows) {
    console.log(
      `| \`${r.route}\` | ${r.coldMs} | ${r.warmAvgMs} | ${r.dbColdMs} | ${r.dbWarmAvgMs} | ${r.sqlQueryCount} | ${r.wireRttCount} | ${r.payloadKb} |`
    );
  }

  if (outPath) {
    writeFileSync(outPath, JSON.stringify({ capturedAt: new Date().toISOString(), rows }, null, 2));
  }
  await closeDatabaseConnection().catch(() => {});
  process.exit(0);
}

void main().catch(async (err) => {
  console.error("[benchmark-company-routes] Failed:", err);
  await closeDatabaseConnection().catch(() => {});
  process.exit(1);
});
