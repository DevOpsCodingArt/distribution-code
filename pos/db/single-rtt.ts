import { isPreparedPoolEnabled, pgClient } from "./client";

/**
 * Immutable PostgreSQL built-in catalog OIDs (`pg_type.oid`).
 * Supplying explicit OIDs prevents `postgres.js` (`connection.js:469`) from issuing
 * an extra `Parse + Describe + Flush` round-trip when `prepare: false` (:6543 pooler).
 */
export const PG_OID = {
  BOOL: 16,
  INT4: 23,
  TEXT: 25,
  UUID: 2950,
  JSONB: 3802,
} as const;

export function pgUuid(value: string | null) {
  return pgClient.typed(value, PG_OID.UUID);
}

export function pgText(value: string | null) {
  return pgClient.typed(value, PG_OID.TEXT);
}

export function pgInt(value: number | null) {
  return pgClient.typed(value === null ? null : String(Math.trunc(value)), PG_OID.INT4);
}

export function pgBool(value: boolean | null) {
  return pgClient.typed(value, PG_OID.BOOL);
}

export function pgJson<T>(value: T) {
  return pgClient.typed(JSON.stringify(value), PG_OID.JSONB);
}

/**
 * Executes an RLS-hardened single-CTE workspace query in strictly 1.0 WAN round-trip.
 * `$1` is always bound as `uuid` (`tenantId`) and `$2` (when `params` is passed) as `jsonb`.
 * Every CTE inside `sqlSelectPayload` MUST both `CROSS JOIN _rls` (`_rls.ok IS NOT NULL`)
 * AND filter explicitly by `tenant_id = $1::uuid`.
 */
export async function queryTenantSingleRtt<T>(
  tenantId: string,
  sqlSelectPayload: string,
  params?: Record<string, unknown>
): Promise<T> {
  const args =
    params !== undefined
      ? ([pgUuid(tenantId), pgJson(params)] as never[])
      : ([pgUuid(tenantId)] as never[]);

  const rows = await pgClient.unsafe<Array<{ payload: T }>>(
    `/*typed_1rtt*/ ${sqlSelectPayload}`,
    args,
    {
      prepare: isPreparedPoolEnabled,
      simple: false,
    }
  );

  if (!rows[0] || rows[0].payload === undefined || rows[0].payload === null) {
    throw new Error("Single-RTT workspace query returned empty payload.");
  }
  return rows[0].payload;
}
