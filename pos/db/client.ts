import postgres from "postgres";

const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@localhost:5432/distribution_pos_saas";

const globalForDb = globalThis as unknown as {
  postgresClient?: ReturnType<typeof postgres>;
};

export const pgClient =
  globalForDb.postgresClient ??
  postgres(connectionString, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false, // Required for Supabase transaction pooler (port 6543)
  });

if (!globalForDb.postgresClient) {
  globalForDb.postgresClient = pgClient;
}

/**
 * Fires a non-blocking TCP/TLS pool warmup query while a user views `/`
 * so the first Sign In request reuses a warm database socket.
 */
export function warmDatabasePool(): void {
  void pgClient`SELECT 1`.catch(() => {});
}
