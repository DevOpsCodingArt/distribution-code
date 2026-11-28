import { queryTenantSingleRtt } from "@/db/single-rtt";
import { AuthError, type HydratedSessionPayload } from "@/lib/auth/session";
import { getOrLoadTenantCache } from "@/lib/cache/tenant-cache";
import { assertCompanyStaffSession } from "@/lib/company/admin/admin-route-helpers";
import { toCents, toScale4 } from "@/lib/core-engine/money";
import { DASHBOARD_SINGLE_RTT_SQL } from "./dashboard-sql";
import type {
  DashboardMixSliceDto,
  DashboardPermissionsDto,
  DashboardRange,
  ExecutiveDashboardPayload,
} from "./dashboard-types";

const DAY_MS = 86_400_000;
const BI_ZERO = BigInt(0);

const CHANNEL_LABELS: Record<string, string> = {
  POS_COUNTER: "Counter POS",
  ORDER_TAKER_APP: "Field SFA",
  VAN_SALES: "Van Sales",
  B2B_RETAILER_PORTAL: "B2B Portal",
  B2C_END_USER_APP: "B2C Storefront",
  TELE_SALES_DESK: "Tele-Sales",
  NETWORK_PO_SYNC: "Network Sync",
};

const TIER_LABELS: Record<string, string> = {
  END_USER_MRP: "End-User MRP",
  VIP_MEMBER: "VIP Consumer",
  BUSINESS_RETAILER: "Retailers",
  WHOLESALER: "Wholesalers",
  SUB_DISTRIBUTOR: "Sub-Distributors",
  INSTITUTIONAL: "Institutional",
};

interface RawDashboardPayload {
  curSalesRs: string;
  prevSalesRs: string;
  curInvCount: number;
  curDiscountRs: string;
  curCogsRs: string | null;
  fin: {
    safe_rs: string;
    bank_rs: string;
    cash_in: string;
    cash_out: string;
    field_cnt: number;
    field_rs: string;
  } | null;
  khata: {
    rec_rs: string;
    bounce_cnt: number;
    overdue_rs: string;
    overdue_cnt: number;
    pdc_cnt: number;
    pdc_rs: string;
  } | null;
  stockValueRs: string | null;
  activeSkusCount: number;
  outOfStockCount: number;
  shortExpiryLotsCount: number;
  expiredBlockedCount: number;
  openOrdersCount: number;
  activeLocksCount: number;
  inTransitCount: number;
  pendingApprCount: number;
  heldOrdersCount: number;
  orderedQty: string;
  backorderedQty: string;
  trend: ExecutiveDashboardPayload["trend"];
  channels: Array<{ key: string; ordersCount: number; amountRs: string }>;
  buyerTiers: Array<{ key: string; ordersCount: number; amountRs: string }>;
  overdueParties: ExecutiveDashboardPayload["overdueParties"];
  expiryRadar: ExecutiveDashboardPayload["expiryRadar"];
  outOfStockSkus: ExecutiveDashboardPayload["outOfStockSkus"];
  pendingApprovals: ExecutiveDashboardPayload["pendingApprovals"];
  topSkus: ExecutiveDashboardPayload["topSkus"];
  beatLeaders: ExecutiveDashboardPayload["beatLeaders"];
  transitSheets: ExecutiveDashboardPayload["opsPulse"]["inTransitSheets"];
  openCustClaimsCnt: number;
  openCustClaimsRs: string;
  openSuppClaimsCnt: number;
  openSuppClaimsRs: string | null;
  recentAudits: ExecutiveDashboardPayload["opsPulse"]["recentAudits"];
}

export function normalizeDashboardRange(raw: string | null | undefined): DashboardRange {
  if (raw === "TODAY" || raw === "7D" || raw === "30D" || raw === "MTD") return raw;
  return "7D";
}

function computeWindowDates(range: DashboardRange, todayIso: string): {
  rangeStart: string;
  prevStart: string;
  prevEnd: string;
} {
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (range === "TODAY") {
    const prev = new Date(todayMs - DAY_MS).toISOString().slice(0, 10);
    return { rangeStart: todayIso, prevStart: prev, prevEnd: prev };
  }
  if (range === "MTD") {
    const start = `${todayIso.slice(0, 7)}-01`;
    const curDays = Math.max(1, Math.floor((todayMs - Date.parse(`${start}T00:00:00Z`)) / DAY_MS) + 1);
    const prevEndMs = Date.parse(`${start}T00:00:00Z`) - DAY_MS;
    const prevStartMs = prevEndMs - (curDays - 1) * DAY_MS;
    return {
      rangeStart: start,
      prevStart: new Date(prevStartMs).toISOString().slice(0, 10),
      prevEnd: new Date(prevEndMs).toISOString().slice(0, 10),
    };
  }
  const span = range === "30D" ? 30 : 7;
  const rangeStartMs = todayMs - (span - 1) * DAY_MS;
  const prevEndMs = rangeStartMs - DAY_MS;
  const prevStartMs = prevEndMs - (span - 1) * DAY_MS;
  return {
    rangeStart: new Date(rangeStartMs).toISOString().slice(0, 10),
    prevStart: new Date(prevStartMs).toISOString().slice(0, 10),
    prevEnd: new Date(prevEndMs).toISOString().slice(0, 10),
  };
}

function resolveDashboardPermissions(session: HydratedSessionPayload): DashboardPermissionsDto {
  const isAdmin = session.permissions.includes("rbac.manage_users");
  if (!isAdmin && !session.permissions.includes("dashboard.view_kpi")) {
    throw new AuthError("FORBIDDEN", 403, "Requires dashboard.view_kpi permission.");
  }
  return {
    canViewCost: isAdmin || session.permissions.includes("pricing.view_cost"),
    canViewFinance: isAdmin || session.permissions.includes("finance.roznamcha") || session.permissions.includes("pricing.view_cost"),
    canViewKhata: isAdmin || session.permissions.includes("khata.manage_ledgers") || session.permissions.includes("finance.roznamcha"),
    canApprove: isAdmin || session.permissions.includes("rbac.approve_requests"),
    canManageFleet: isAdmin || session.permissions.includes("dispatch.create_load_sheet") || session.permissions.includes("dispatch.manage_epod"),
    canViewAudit: isAdmin || session.permissions.includes("audit.view_logs"),
  };
}

function buildMixSlices(
  rows: Array<{ key: string; ordersCount: number; amountRs: string }>,
  labels: Record<string, string>
): DashboardMixSliceDto[] {
  let total = BI_ZERO;
  for (const r of rows) total += toCents(r.amountRs);
  return rows.map((r) => {
    const c = toCents(r.amountRs);
    const sharePct = total > BI_ZERO ? Math.round(Number((c * BigInt(1000)) / total) / 10) : 0;
    return {
      key: r.key,
      label: labels[r.key] ?? r.key.replaceAll("_", " "),
      ordersCount: r.ordersCount,
      amountRs: r.amountRs,
      sharePct,
    };
  });
}

export async function getExecutiveDashboardData(
  session: HydratedSessionPayload,
  options: { range?: DashboardRange } = {}
): Promise<ExecutiveDashboardPayload> {
  assertCompanyStaffSession(session);
  const perms = resolveDashboardPermissions(session);
  const range = options.range ?? "7D";
  const todayIso = new Date().toISOString().slice(0, 10);
  const win = computeWindowDates(range, todayIso);
  const permSig = Object.values(perms).map((v) => (v ? "1" : "0")).join("");

  return getOrLoadTenantCache(
    {
      tenantId: session.activeTenantId,
      keyParts: ["dashboard-w04", range, permSig, todayIso],
      tags: ["dashboard"],
      ttlMs: 15_000,
    },
    async () => {
      const raw = await queryTenantSingleRtt<RawDashboardPayload>(
        session.activeTenantId,
        DASHBOARD_SINGLE_RTT_SQL,
        {
          rangeStart: win.rangeStart,
          prevStart: win.prevStart,
          prevEnd: win.prevEnd,
          todayIso,
          incCost: perms.canViewCost,
          incFin: perms.canViewFinance,
          incKhata: perms.canViewKhata,
          incApprovals: perms.canApprove,
          incFleet: perms.canManageFleet,
          incAudit: perms.canViewAudit,
        }
      );

      const curCents = toCents(raw.curSalesRs);
      const prevCents = toCents(raw.prevSalesRs);
      const salesDeltaPct =
        prevCents > BI_ZERO
          ? Math.round(Number(((curCents - prevCents) * BigInt(1000)) / prevCents)) / 10
          : null;

      let estimatedMarginPct: number | null = null;
      if (perms.canViewCost && raw.curCogsRs !== null && curCents > BI_ZERO) {
        const cogsCents = toCents(raw.curCogsRs);
        estimatedMarginPct = Math.round(Number(((curCents - cogsCents) * BigInt(1000)) / curCents)) / 10;
      }

      const ordScale4 = toScale4(raw.orderedQty);
      const backScale4 = toScale4(raw.backorderedQty);
      const fillRatePct =
        ordScale4 > BI_ZERO
          ? Math.max(0, Math.min(100, Math.round(Number(((ordScale4 - backScale4) * BigInt(1000)) / ordScale4)) / 10))
          : 100;

      return {
        range,
        rangeStartIso: win.rangeStart,
        todayIso,
        permissions: perms,
        kpis: {
          periodSalesRs: raw.curSalesRs,
          prevPeriodSalesRs: raw.prevSalesRs,
          salesDeltaPct,
          periodInvoiceCount: raw.curInvCount,
          periodDiscountRs: raw.curDiscountRs,
          estimatedMarginPct,
          estimatedCogsRs: perms.canViewCost ? raw.curCogsRs : null,
          cashInSafeRs: raw.fin?.safe_rs ?? null,
          bankBalanceRs: raw.fin?.bank_rs ?? null,
          todayCashInRs: raw.fin?.cash_in ?? null,
          todayCashOutRs: raw.fin?.cash_out ?? null,
          totalReceivablesRs: raw.khata?.rec_rs ?? null,
          overdueReceivablesRs: raw.khata?.overdue_rs ?? null,
          overdueCustomersCount: raw.khata?.overdue_cnt ?? null,
          bounceLockedCount: raw.khata?.bounce_cnt ?? null,
          saleableStockValueRs: perms.canViewCost ? raw.stockValueRs : null,
          activeSkusCount: raw.activeSkusCount,
          outOfStockSkusCount: raw.outOfStockCount,
          shortExpiryLotsCount: raw.shortExpiryLotsCount,
          expiredBlockedLotsCount: raw.expiredBlockedCount,
          openOrdersCount: raw.openOrdersCount,
          activeSoftLocksCount: raw.activeLocksCount,
          inTransitLoadSheetsCount: raw.inTransitCount,
          pendingApprovalsCount: raw.pendingApprCount,
          heldOrdersCount: raw.heldOrdersCount,
          pendingFieldCashCount: raw.fin?.field_cnt ?? 0,
          pendingFieldCashRs: raw.fin?.field_rs ?? null,
          fillRatePct,
        },
        trend: raw.trend,
        channels: buildMixSlices(raw.channels, CHANNEL_LABELS),
        buyerTiers: buildMixSlices(raw.buyerTiers, TIER_LABELS),
        overdueParties: raw.overdueParties,
        pdcMaturing7dCount: raw.khata?.pdc_cnt ?? 0,
        pdcMaturing7dRs: raw.khata?.pdc_rs ?? null,
        expiryRadar: raw.expiryRadar,
        outOfStockSkus: raw.outOfStockSkus,
        pendingApprovals: raw.pendingApprovals,
        topSkus: raw.topSkus,
        beatLeaders: raw.beatLeaders,
        opsPulse: {
          inTransitSheets: raw.transitSheets,
          openCustomerClaimsCount: raw.openCustClaimsCnt,
          openCustomerClaimsRs: raw.openCustClaimsRs,
          openSupplierClaimsCount: raw.openSuppClaimsCnt,
          openSupplierClaimsRs: perms.canViewCost ? raw.openSuppClaimsRs : null,
          recentAudits: raw.recentAudits,
        },
      };
    }
  );
}
