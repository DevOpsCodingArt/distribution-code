import postgres from "postgres";

const sessionUrl = process.env.DATABASE_SESSION_URL?.trim() ?? "";
const primaryUrl =
  sessionUrl ||
  process.env.DATABASE_URL?.trim() ||
  "postgresql://postgres:postgres@localhost:5432/distribution_pos_saas";

/**
 * Enable prepared statements automatically on persistent Session Pooler (:5432) / direct PG;
 * keep `prepare: false` on Transaction Pooler (:6543) where `db/single-rtt.ts` supplies explicit OIDs.
 */
export const isPreparedPoolEnabled: boolean =
  Boolean(sessionUrl) || !primaryUrl.includes(":6543");

const globalForDb = globalThis as unknown as {
  postgresClient?: ReturnType<typeof postgres>;
};

export const pgClient =
  globalForDb.postgresClient ??
  postgres(primaryUrl, {
    max: 15,
    idle_timeout: 300,
    max_lifetime: 60 * 30,
    connect_timeout: 10,
    keep_alive: 20,
    prepare: isPreparedPoolEnabled,
    connection: {
      application_name: "nexapos-web",
    },
  });

if (!globalForDb.postgresClient) {
  globalForDb.postgresClient = pgClient;
}

/**
 * Fires non-blocking TCP/TLS pool warmup queries so warm database sockets are ready before traffic hits.
 */
export function warmDatabasePool(socketCount = 2): void {
  const count = Math.min(Math.max(socketCount, 1), 4);
  for (let i = 0; i < count; i++) {
    void pgClient.unsafe("/*typed_1rtt*/ SELECT 1", [], { prepare: false, simple: false }).catch(() => {});
  }
}
