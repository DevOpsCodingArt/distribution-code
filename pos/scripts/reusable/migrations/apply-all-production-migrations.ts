import { promises as fs } from "node:fs";
import path from "node:path";
import { closeDatabaseConnection, pgClient } from "@/db";

/**
 * Ordered, idempotent production SQL migration runner.
 * `db/rls-policies.sql` runs BEFORE `0006_notifications_rls_dispatcher.sql` so
 * `current_tenant_uuid()` / `current_user_uuid()` exist and `0006`'s dispatcher
 * policy is never overwritten by the base RLS script.
 */
const PRODUCTION_SQL_STEPS: readonly string[] = [
  "db/migrations/0004_production_perf_indexes.sql",
  "db/migrations/0005_partial_covering_indexes.sql",
  "db/rls-policies.sql",
  "db/migrations/0006_notifications_rls_dispatcher.sql",
  "db/migrations/0007_batch_b_hardening.sql",
  "db/migrations/0008_portal_and_admin.sql",
  "db/migrations/0009_targeted_announcements.sql",
];

async function main(): Promise<void> {
  const applied: string[] = [];

  for (const relPath of PRODUCTION_SQL_STEPS) {
    const absPath = path.resolve(process.cwd(), relPath);
    const sqlText = await fs.readFile(absPath, "utf8");
    await pgClient.unsafe(sqlText);
    applied.push(relPath);
  }

  const [auditTrigger] = await pgClient<Array<{ tgname: string }>>`
    SELECT t.tgname
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    WHERE NOT t.tgisinternal
      AND c.relname = 'immutable_audit_logs'
      AND t.tgname = 'trg_immutable_audit_logs_lock'
  `;

  const [notifPolicy] = await pgClient<Array<{ qual: string | null }>>`
    SELECT qual
    FROM pg_policies
    WHERE tablename = 'in_app_notifications'
      AND policyname = 'notifications_recipient_select_policy'
  `;

  const [portalCart] = await pgClient<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'portal_cart_items'
    ) AS exists
  `;

  const [planQuotasCol] = await pgClient<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'tenants'
        AND column_name = 'plan_quotas'
    ) AS exists
  `;

  const [targetUsersCol] = await pgClient<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'system_announcements'
        AND column_name = 'target_user_ids'
    ) AS exists
  `;

  const summary = {
    appliedSteps: applied,
    auditImmutabilityTrigger: auditTrigger?.tgname ?? null,
    notificationsDispatcherPolicyActive: Boolean(
      notifPolicy?.qual?.includes("is_notification_dispatcher")
    ),
    portalCartTableExists: portalCart?.exists ?? false,
    tenantPlanQuotasExists: planQuotasCol?.exists ?? false,
    targetedAnnouncementsExists: targetUsersCol?.exists ?? false,
  };

  console.log("ALL_PRODUCTION_MIGRATIONS_OK:", JSON.stringify(summary));

  if (
    !summary.auditImmutabilityTrigger ||
    !summary.notificationsDispatcherPolicyActive ||
    !summary.portalCartTableExists ||
    !summary.tenantPlanQuotasExists ||
    !summary.targetedAnnouncementsExists
  ) {
    throw new Error(`Post-migration verification failed: ${JSON.stringify(summary)}`);
  }

  await closeDatabaseConnection();
}

main().catch(async (err) => {
  console.error("[apply-all-production-migrations] Failed:", err);
  await closeDatabaseConnection();
  process.exit(1);
});
