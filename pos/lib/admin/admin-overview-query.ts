import { pgClient } from "@/db/client";
import type {
  AdminOverviewPayload,
  SubscriptionPlanTier,
  TenantLifecycleStatus,
} from "./admin-types";

export async function getAdminOverview(): Promise<AdminOverviewPayload> {
  const t0 = performance.now();
  const [summaryRow] = await pgClient<
    Array<{
      totalTenants: number;
      activeTenants: number;
      trialTenants: number;
      suspendedTenants: number;
      activeGlobalUsers: number;
      activeRefreshSessions: number;
      invoices30dCount: number;
      invoices30dGmvRs: string;
      syncPendingCount: number;
      syncFailedCount: number;
    }>
  >`
    SELECT
      (SELECT COUNT(*)::int FROM tenants) AS "totalTenants",
      (SELECT COUNT(*)::int FROM tenants WHERE status = 'ACTIVE') AS "activeTenants",
      (SELECT COUNT(*)::int FROM tenants WHERE status = 'TRIAL') AS "trialTenants",
      (SELECT COUNT(*)::int FROM tenants WHERE status = 'SUSPENDED') AS "suspendedTenants",
      (SELECT COUNT(*)::int FROM global_users WHERE is_active = true) AS "activeGlobalUsers",
      (SELECT COUNT(*)::int FROM auth_refresh_tokens WHERE is_revoked = false AND expires_at > NOW()) AS "activeRefreshSessions",
      (SELECT COUNT(*)::int FROM sales_invoices WHERE created_at >= NOW() - INTERVAL '30 days') AS "invoices30dCount",
      (SELECT COALESCE(SUM(net_payable_amount), 0)::numeric(14,2)::text FROM sales_invoices WHERE created_at >= NOW() - INTERVAL '30 days') AS "invoices30dGmvRs",
      (SELECT COUNT(*)::int FROM sync_outbox_logs WHERE processed_at >= NOW() - INTERVAL '24 hours') AS "syncPendingCount",
      (SELECT COUNT(*)::int FROM sync_outbox_logs WHERE conflict_resolution_note IS NOT NULL) AS "syncFailedCount"
  `;
  const dbLatencyMs = Math.max(1, Math.round(performance.now() - t0));

  const [planRows, recentRows] = await Promise.all([
    pgClient<Array<{ plan: SubscriptionPlanTier; count: number }>>`
      SELECT subscription_plan AS plan, COUNT(*)::int AS count
      FROM tenants
      GROUP BY subscription_plan
      ORDER BY count DESC
    `,
    pgClient<
      Array<{
        id: string;
        slug: string;
        tradeName: string;
        subscriptionPlan: SubscriptionPlanTier;
        status: TenantLifecycleStatus;
        usersCount: number;
        createdAt: Date;
      }>
    >`
      SELECT
        t.id,
        t.slug,
        t.trade_name AS "tradeName",
        t.subscription_plan AS "subscriptionPlan",
        t.status,
        (SELECT COUNT(*)::int FROM tenant_memberships tm WHERE tm.tenant_id = t.id AND tm.is_active = true) AS "usersCount",
        t.created_at AS "createdAt"
      FROM tenants t
      ORDER BY t.created_at DESC
      LIMIT 8
    `,
  ]);

  return {
    kpis: {
      totalTenants: summaryRow?.totalTenants ?? 0,
      activeTenants: summaryRow?.activeTenants ?? 0,
      trialTenants: summaryRow?.trialTenants ?? 0,
      suspendedTenants: summaryRow?.suspendedTenants ?? 0,
      activeGlobalUsers: summaryRow?.activeGlobalUsers ?? 0,
      activeRefreshSessions: summaryRow?.activeRefreshSessions ?? 0,
      invoices30dCount: summaryRow?.invoices30dCount ?? 0,
      invoices30dGmvRs: summaryRow?.invoices30dGmvRs ?? "0.00",
      syncPendingCount: summaryRow?.syncPendingCount ?? 0,
      syncFailedCount: summaryRow?.syncFailedCount ?? 0,
      dbLatencyMs,
    },
    planBreakdown: planRows,
    recentTenants: recentRows.map((r) => ({
      ...r,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    })),
  };
}
