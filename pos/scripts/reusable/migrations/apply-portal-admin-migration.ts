import { promises as fs } from "node:fs";
import path from "node:path";
import { closeDatabaseConnection, pgClient } from "@/db";

async function main() {
  const sqlPath = path.resolve(process.cwd(), "db/migrations/0008_portal_and_admin.sql");
  const migrationSql = await fs.readFile(sqlPath, "utf8");
  await pgClient.unsafe(migrationSql);

  const [cartCheck] = await pgClient<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'portal_cart_items'
    ) AS exists
  `;
  const [quotaCheck] = await pgClient<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'plan_quotas'
    ) AS exists
  `;
  const rlsPolicies = await pgClient<Array<{ policyname: string }>>`
    SELECT policyname FROM pg_policies WHERE tablename = 'portal_cart_items'
  `;

  console.log(
    "PORTAL_ADMIN_MIGRATION_APPLIED:",
    JSON.stringify({
      portalCartTable: cartCheck?.exists ?? false,
      tenantPlanQuotasColumn: quotaCheck?.exists ?? false,
      rlsPolicies: rlsPolicies.map((p) => p.policyname),
    })
  );
  await closeDatabaseConnection();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
