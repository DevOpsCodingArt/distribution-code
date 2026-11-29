import { promises as fs } from "node:fs";
import path from "node:path";
import { closeDatabaseConnection, pgClient } from "@/db";

async function main() {
  const sqlPath = path.resolve(process.cwd(), "db/migrations/0007_batch_b_hardening.sql");
  const migrationSql = await fs.readFile(sqlPath, "utf8");
  await pgClient.unsafe(migrationSql);
  const trgs = await pgClient<{ tgname: string; relname: string }[]>`
    SELECT t.tgname, c.relname
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    WHERE NOT t.tgisinternal AND c.relname = 'immutable_audit_logs'
  `;
  const enumVals = await pgClient<{ enumlabel: string }[]>`
    SELECT e.enumlabel
    FROM pg_enum e
    JOIN pg_type pt ON pt.oid = e.enumtypid
    WHERE pt.typname = 'journal_source_type'
    ORDER BY e.enumsortorder
  `;
  console.log("BATCH_B_MIGRATION_APPLIED:", JSON.stringify({ trgs, enumValsCount: enumVals.length }));
  await closeDatabaseConnection();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
