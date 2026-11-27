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
    idle_timeout: 120,
    max_lifetime: 60 * 30,
    connect_timeout: 15,
    keep_alive: 30,
    prepare: false, // Required for Supabase / PgBouncer transaction pooler (port 6543)
    connection: {
      application_name: "nexapos-web",
    },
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
