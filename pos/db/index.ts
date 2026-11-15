import { drizzle } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@localhost:5432/distribution_pos_saas";

const globalForDb = globalThis as unknown as {
  postgresClient?: ReturnType<typeof postgres>;
};

const queryClient =
  globalForDb.postgresClient ??
  postgres(connectionString, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false, // Required for Supabase transaction pooler (port 6543)
  });

if (!globalForDb.postgresClient) {
  globalForDb.postgresClient = queryClient;
}

export const pgClient = queryClient;
export const db = drizzle(queryClient, { schema });

export async function closeDatabaseConnection(): Promise<void> {
  await queryClient.end();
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
