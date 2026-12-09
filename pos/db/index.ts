import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { Sql } from "postgres";
import { recordSqlBatchHint } from "@/lib/perf/request-profiler";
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

export type DatabaseReader = PostgresJsDatabase<typeof schema>;

interface QueuedReadItem {
  query: ReturnType<Sql["unsafe"]>;
  resolve: (val: unknown) => void;
  reject: (err: unknown) => void;
}

function createPipelinedReadProxy(reserved: Awaited<ReturnType<typeof pgClient.reserve>>, tenantId: string): Sql {
  let queue: QueuedReadItem[] = [];
  let scheduled = false;

  const flush = (): void => {
    scheduled = false;
    const batchItems = queue;
    queue = [];
    if (batchItems.length === 0) return;

    const beginQ = reserved.unsafe("BEGIN READ ONLY", [], { prepare: false, simple: false });
    const rlsQ = reserved.unsafe(
      "SELECT set_config('app.current_tenant_id', $1, true)",
      [tenantId],
      { prepare: false, simple: false }
    );
    const commitQ = reserved.unsafe("COMMIT", [], { prepare: false, simple: false });

    // Under prepare:false with untyped params, each parameterized query triggers a Describe RTT
    recordSqlBatchHint(batchItems.length, batchItems.length + 2);
    void reserved
      .batch([beginQ, rlsQ, ...batchItems.map((b) => b.query), commitQ])
      .then((results) => {
        for (let i = 0; i < batchItems.length; i++) {
          batchItems[i].resolve(results[i + 2]);
        }
      })
      .catch(async (err) => {
        await reserved.unsafe("ROLLBACK").catch(() => {});
        for (const item of batchItems) {
          item.reject(err);
        }
      });
  };

  const fakeClient = {
    options: pgClient.options,
    unsafe(queryStr: string, params: unknown[] = [], opts: Record<string, unknown> = {}) {
      const rawQuery = reserved.unsafe(queryStr, params as never[], {
        ...opts,
        prepare: false,
        simple: false,
      });

      let promise: Promise<unknown> | null = null;
      const enqueue = (): Promise<unknown> => {
        if (!promise) {
          promise = new Promise((resolve, reject) => {
            queue.push({ query: rawQuery, resolve, reject });
            if (!scheduled) {
              scheduled = true;
              queueMicrotask(flush);
            }
          });
        }
        return promise;
      };

      return {
        values() {
          rawQuery.values();
          return enqueue();
        },
        then(onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) {
          return enqueue().then(onFulfilled, onRejected);
        },
        catch(onRejected?: (e: unknown) => unknown) {
          return enqueue().catch(onRejected);
        },
      };
    },
  };

  return fakeClient as unknown as Sql;
}

/**
 * Executes read-only workspace queries in wire-pipelined PostgreSQL batches (`pgClient.batch`).
 * Collapses N parallel `Promise.all([rx.select()...])` queries + `BEGIN READ ONLY` + RLS `set_config`
 * + `COMMIT` into a SINGLE network round-trip over 1 leased pool socket.
 */
export async function withTenantRead<T>(
  tenantId: string,
  operation: (rx: DatabaseReader) => Promise<T>
): Promise<T> {
  const reserved = await pgClient.reserve();
  try {
    const rx = drizzle(createPipelinedReadProxy(reserved, tenantId), { schema });
    return await operation(rx);
  } finally {
    reserved.release();
  }
}

function serializeTransactionClient(client: Sql): Sql {
  let chain: Promise<unknown> = Promise.resolve();
  const enqueue = <R>(run: () => Promise<R>): Promise<R> => {
    const next = chain.then(run, run);
    chain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  };

  return new Proxy(client, {
    get(target, prop, receiver) {
      if (prop === "unsafe") {
        return (queryStr: string, params: unknown[] = [], opts: Record<string, unknown> = {}) => {
          let useValues = false;
          let started: Promise<unknown> | null = null;
          const exec = (): Promise<unknown> => {
            if (!started) {
              started = enqueue(() => {
                const q = target.unsafe(queryStr, params as never[], opts);
                return useValues ? q.values() : q;
              });
            }
            return started;
          };
          return {
            values() {
              useValues = true;
              return exec();
            },
            then(onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) {
              return exec().then(onFulfilled, onRejected);
            },
            catch(onRejected?: (e: unknown) => unknown) {
              return exec().catch(onRejected);
            },
            finally(onFinally?: () => void) {
              return exec().finally(onFinally);
            },
          };
        };
      }
      if (prop === "savepoint") {
        const spTarget = target as unknown as {
          savepoint?: (cb: (spClient: Sql) => Promise<unknown>) => Promise<unknown>;
        };
        if (typeof spTarget.savepoint === "function") {
          return (cb: (sql: Sql) => Promise<unknown>) =>
            spTarget.savepoint!((spClient: Sql) => cb(serializeTransactionClient(spClient)));
        }
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

function attachSerializedTxClient(tx: DatabaseTransaction): void {
  const internal = tx as unknown as { session?: { client?: Sql } };
  if (internal.session?.client) {
    internal.session.client = serializeTransactionClient(internal.session.client);
  }
}

/**
 * Executes a read-write database operation inside an atomic PostgreSQL transaction with
 * Row-Level Security (`app.current_tenant_id`) enforced at the engine level.
 * Serializes concurrent `Promise.all` queries on the leased transaction socket to prevent
 * `postgres@4.1.0` `Describe`/`serializers[i]` protocol races on `:6543` poolers.
 */
export async function withTenantContext<T>(
  tenantId: string,
  operation: (tx: DatabaseTransaction) => Promise<T>
): Promise<T> {
  return db.transaction(async (tx) => {
    attachSerializedTxClient(tx);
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
    attachSerializedTxClient(tx);
    await tx.execute(
      sql`SELECT set_config('app.current_user_id', ${globalUserId}, true)`
    );
    return operation(tx);
  });
}
