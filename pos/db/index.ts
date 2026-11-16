import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { pgClient } from "./client";
import * as schema from "./schema";

export { pgClient, warmDatabasePool } from "./client";

export const db = drizzle(pgClient, { schema });

export async function closeDatabaseConnection(): Promise<void> {
  await pgClient.end();
}

export type DatabaseTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];

/**
 * Executes a database operation inside an atomic PostgreSQL transaction with
 * Row-Level Security (`app.current_tenant_id`) enforced at the engine level.
 */
export async function withTenantContext<T>(
  tenantId: string,
  operation: (tx: DatabaseTransaction) => Promise<T>
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`
    );
    return operation(tx);
  });
}

/**
 * Sets `app.current_user_id` inside an atomic transaction so an authenticated
 * global user can list their own `tenant_memberships` for login and Multi-Store Switcher.
 */
export async function withUserContext<T>(
  globalUserId: string,
  operation: (tx: DatabaseTransaction) => Promise<T>
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('app.current_user_id', ${globalUserId}, true)`
    );
    return operation(tx);
  });
}
