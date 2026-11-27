import { AsyncLocalStorage } from "node:async_hooks";
import dc from "node:diagnostics_channel";
import type { NextResponse } from "next/server";

export interface PerfMetricsSnapshot {
  label: string;
  totalMs: number;
  authMs: number;
  authCache: "HIT" | "MISS" | "NONE";
  layoutMs: number;
  dbMs: number;
  sqlQueryCount: number;
  wireRttCount: number;
  slowestQueryMs: number;
  slowestSql: string;
  payloadKb: number;
}

interface QuerySpan {
  startMs: number;
  endMs: number;
}

interface ActivePerfStore {
  label: string;
  startedAt: number;
  authMs: number;
  authCache: "HIT" | "MISS" | "NONE";
  layoutMs: number;
  sqlQueryCount: number;
  wireRttCount: number;
  slowestQueryMs: number;
  slowestSql: string;
  payloadBytes: number;
  spans: QuerySpan[];
  pendingBatchHint: { queries: number; rtts: number } | null;
}

interface PgTraceMessage {
  query?: string | null;
  statement?: string | null;
  queued?: number;
  sent?: number | null;
  complete?: number | null;
  result?: unknown;
  __nexaStore?: ActivePerfStore;
  __nexaStart?: number;
}

const perfStorage = new AsyncLocalStorage<ActivePerfStore>();

const globalProfilerState = globalThis as unknown as {
  __nexaPgDiagnosticsSubscribed?: boolean;
};

function ensurePgDiagnosticsSubscribed(): void {
  if (globalProfilerState.__nexaPgDiagnosticsSubscribed) return;
  globalProfilerState.__nexaPgDiagnosticsSubscribed = true;

  try {
    const ch = dc.tracingChannel("postgres:query");
    ch.subscribe({
      start(msg: object) {
        const store = perfStorage.getStore();
        if (!store) return;
        const trace = msg as PgTraceMessage;
        trace.__nexaStore = store;
        trace.__nexaStart = performance.now();
      },
      end() {},
      asyncStart() {},
      asyncEnd(msg: object) {
        const trace = msg as PgTraceMessage;
        const store = trace.__nexaStore;
        if (!store) return;

        const startMs = trace.sent ?? trace.queued ?? trace.__nexaStart ?? performance.now();
        const endMs = trace.complete ?? performance.now();
        const durMs = Math.max(0, endMs - startMs);
        store.spans.push({ startMs, endMs });

        if (store.pendingBatchHint && trace.query === null) {
          store.sqlQueryCount += store.pendingBatchHint.queries;
          store.wireRttCount += store.pendingBatchHint.rtts;
          store.pendingBatchHint = null;
        } else {
          store.sqlQueryCount += 1;
          const sqlText = (trace.query ?? "").trim();
          const hasParams = /\$\d+/.test(sqlText);
          const isPreparedOrTyped = Boolean(trace.statement) || sqlText.includes("/*typed_1rtt*/");
          store.wireRttCount += hasParams && !isPreparedOrTyped ? 2 : 1;
        }

        if (durMs > store.slowestQueryMs) {
          store.slowestQueryMs = durMs;
          store.slowestSql = (trace.query ?? "BATCH_PIPELINE").replace(/\s+/g, " ").trim().slice(0, 72);
        }
      },
      error(msg: object) {
        const trace = msg as PgTraceMessage;
        const store = trace.__nexaStore;
        if (!store) return;
        const startMs = trace.__nexaStart ?? performance.now();
        store.spans.push({ startMs, endMs: performance.now() });
        store.sqlQueryCount += 1;
        store.wireRttCount += 1;
      },
    });
  } catch {
    // Ignore environments without diagnostics_channel tracingChannel support
  }
}

function mergeSpanDurationMs(spans: QuerySpan[]): number {
  if (spans.length === 0) return 0;
  const sorted = [...spans].sort((a, b) => a.startMs - b.startMs);
  let total = 0;
  let curStart = sorted[0].startMs;
  let curEnd = sorted[0].endMs;
  for (let i = 1; i < sorted.length; i++) {
    const s = sorted[i];
    if (s.startMs <= curEnd) {
      if (s.endMs > curEnd) curEnd = s.endMs;
    } else {
      total += curEnd - curStart;
      curStart = s.startMs;
      curEnd = s.endMs;
    }
  }
  total += curEnd - curStart;
  return total;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function isPerfProfilerEnabled(): boolean {
  return process.env.PERF_PROFILER === "1" || process.env.NODE_ENV !== "production";
}

export function recordAuthMetric(durationMs: number, cacheHit: boolean): void {
  const store = perfStorage.getStore();
  if (!store) return;
  store.authMs += durationMs;
  store.authCache = cacheHit ? "HIT" : "MISS";
}

export function recordLayoutMetric(durationMs: number): void {
  const store = perfStorage.getStore();
  if (!store) return;
  store.layoutMs += durationMs;
}

export function recordSqlBatchHint(userQueryCount: number, wireRtts: number): void {
  const store = perfStorage.getStore();
  if (!store) return;
  store.pendingBatchHint = { queries: userQueryCount, rtts: wireRtts };
}

export function recordPayloadBytes(payload: unknown): number {
  if (payload === undefined || payload === null) return 0;
  const bytes = Buffer.byteLength(typeof payload === "string" ? payload : JSON.stringify(payload), "utf8");
  const store = perfStorage.getStore();
  if (store) store.payloadBytes = bytes;
  return bytes;
}

function finalizeSnapshot(store: ActivePerfStore): PerfMetricsSnapshot {
  return {
    label: store.label,
    totalMs: round1(performance.now() - store.startedAt),
    authMs: round1(store.authMs),
    authCache: store.authCache,
    layoutMs: round1(store.layoutMs),
    dbMs: round1(mergeSpanDurationMs(store.spans)),
    sqlQueryCount: store.sqlQueryCount,
    wireRttCount: store.wireRttCount,
    slowestQueryMs: round1(store.slowestQueryMs),
    slowestSql: store.slowestSql,
    payloadKb: round1(store.payloadBytes / 1024),
  };
}

export function formatServerTimingHeader(snap: PerfMetricsSnapshot): string {
  return [
    `total;dur=${snap.totalMs}`,
    `auth;dur=${snap.authMs};desc="${snap.authCache}"`,
    `db;dur=${snap.dbMs}`,
    `slowest;dur=${snap.slowestQueryMs}`,
    `qcount;dur=0;desc="${snap.sqlQueryCount}"`,
    `rtt;dur=0;desc="${snap.wireRttCount}"`,
    `payload;dur=0;desc="${snap.payloadKb}kb"`,
  ].join(", ");
}

export async function runWithPerfProfile<T>(
  label: string,
  fn: () => Promise<T>
): Promise<{ result: T; metrics: PerfMetricsSnapshot }> {
  ensurePgDiagnosticsSubscribed();
  const store: ActivePerfStore = {
    label,
    startedAt: performance.now(),
    authMs: 0,
    authCache: "NONE",
    layoutMs: 0,
    sqlQueryCount: 0,
    wireRttCount: 0,
    slowestQueryMs: 0,
    slowestSql: "",
    payloadBytes: 0,
    spans: [],
    pendingBatchHint: null,
  };
  const result = await perfStorage.run(store, fn);
  if (store.payloadBytes === 0 && result !== undefined) {
    recordPayloadBytes(result);
    store.payloadBytes = Buffer.byteLength(JSON.stringify(result), "utf8");
  }
  return { result, metrics: finalizeSnapshot(store) };
}

export async function profileSsrPage<T>(
  routePath: string,
  loader: () => Promise<T>
): Promise<T> {
  if (!isPerfProfilerEnabled()) {
    return loader();
  }
  const { result, metrics } = await runWithPerfProfile(routePath, loader);
  console.info(
    `[perf] SSR ${routePath} total=${metrics.totalMs}ms auth=${metrics.authMs}ms(${metrics.authCache}) db=${metrics.dbMs}ms q=${metrics.sqlQueryCount} rtt=${metrics.wireRttCount} slowest=${metrics.slowestQueryMs}ms rsc=${metrics.payloadKb}kb`
  );
  return result;
}

export async function withApiServerTiming<T>(
  label: string,
  runner: () => Promise<{ response: NextResponse<T>; rawData?: unknown }>
): Promise<NextResponse<T>> {
  const { result, metrics } = await runWithPerfProfile(label, async () => {
    const out = await runner();
    if (out.rawData !== undefined) recordPayloadBytes(out.rawData);
    return out;
  });
  result.response.headers.set("Server-Timing", formatServerTimingHeader(metrics));
  if (process.env.PERF_PROFILER === "1") {
    console.info(
      `[perf] API ${label} total=${metrics.totalMs}ms auth=${metrics.authMs}ms(${metrics.authCache}) db=${metrics.dbMs}ms q=${metrics.sqlQueryCount} rtt=${metrics.wireRttCount} kb=${metrics.payloadKb}`
    );
  }
  return result.response;
}
