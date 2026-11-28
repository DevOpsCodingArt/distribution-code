import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { closeDatabaseConnection, pgClient } from "../../../db";

/**
 * Idempotently applies `0002_domain8_notifications.sql` and Domain 8 PostgreSQL RLS
 * policies (`in_app_notifications` & `system_announcements`).
 */
export async function applyDomain8Notifications(): Promise<void> {
  const [exists] = await pgClient<Array<{ present: boolean }>>`
    SELECT to_regclass('public.in_app_notifications') IS NOT NULL AS present
  `;

  if (!exists?.present) {
    const sqlPath = resolve(
      process.cwd(),
      "db/migrations/0002_domain8_notifications.sql"
    );
    const migrationSql = readFileSync(sqlPath, "utf8");
    const statements = migrationSql
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);

    for (const stmt of statements) {
      await pgClient.unsafe(stmt);
    }
    console.log("Created in_app_notifications and system_announcements tables.");
  } else {
    console.log("Domain 8 tables already exist. Ensuring RLS policies...");
  }

  await pgClient.unsafe(`
    ALTER TABLE in_app_notifications ENABLE ROW LEVEL SECURITY;
    ALTER TABLE in_app_notifications FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS notifications_recipient_select_policy ON in_app_notifications;
    CREATE POLICY notifications_recipient_select_policy ON in_app_notifications
      FOR SELECT
      USING (
        tenant_id = current_tenant_uuid()
        AND (
          recipient_user_id = current_user_uuid()
          OR current_setting('app.is_notification_dispatcher', true) = 'true'
        )
      );

    DROP POLICY IF EXISTS notifications_recipient_update_policy ON in_app_notifications;
    CREATE POLICY notifications_recipient_update_policy ON in_app_notifications
      FOR UPDATE
      USING (
        tenant_id = current_tenant_uuid()
        AND (
          recipient_user_id = current_user_uuid()
          OR current_setting('app.is_notification_dispatcher', true) = 'true'
        )
      )
      WITH CHECK (
        tenant_id = current_tenant_uuid()
        AND (
          recipient_user_id = current_user_uuid()
          OR current_setting('app.is_notification_dispatcher', true) = 'true'
        )
      );

    DROP POLICY IF EXISTS notifications_tenant_insert_policy ON in_app_notifications;
    CREATE POLICY notifications_tenant_insert_policy ON in_app_notifications
      FOR INSERT
      WITH CHECK (tenant_id = current_tenant_uuid());

    ALTER TABLE system_announcements ENABLE ROW LEVEL SECURITY;
    ALTER TABLE system_announcements FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS announcements_read_policy ON system_announcements;
    CREATE POLICY announcements_read_policy ON system_announcements
      FOR SELECT
      USING (tenant_id IS NULL OR tenant_id = current_tenant_uuid());

    DROP POLICY IF EXISTS announcements_write_policy ON system_announcements;
    CREATE POLICY announcements_write_policy ON system_announcements
      FOR ALL
      USING (
        tenant_id = current_tenant_uuid()
        OR current_setting('app.is_platform_admin', true) = 'true'
      )
      WITH CHECK (
        tenant_id = current_tenant_uuid()
        OR current_setting('app.is_platform_admin', true) = 'true'
      );
  `);

  console.log("Applied Domain 8 RLS policies cleanly.");
}

const isDirect =
  typeof process !== "undefined" &&
  process.argv[1]?.replace(/\\/g, "/").endsWith("apply-domain8-notifications.ts");

if (isDirect) {
  applyDomain8Notifications()
    .then(async () => {
      await closeDatabaseConnection();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Failed to apply Domain 8 migration/RLS:", err);
      await closeDatabaseConnection();
      process.exit(1);
    });
}
