interface RateBucket {
  failures: number;
  resetAt: number;
}

const MAX_BUCKETS = 4_000;

const globalRateHost = globalThis as unknown as {
  __nexaAuthRateBuckets?: Map<string, RateBucket>;
};

function getBuckets(): Map<string, RateBucket> {
  if (!globalRateHost.__nexaAuthRateBuckets) {
    globalRateHost.__nexaAuthRateBuckets = new Map();
  }
  return globalRateHost.__nexaAuthRateBuckets;
}

function getActiveBucket(key: string, now: number): RateBucket | null {
  const store = getBuckets();
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.resetAt <= now) {
    store.delete(key);
    return null;
  }
  return entry;
}

export function isRateLimited(key: string, maxFailures: number): {
  limited: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const bucket = getActiveBucket(key, now);
  if (!bucket || bucket.failures < maxFailures) {
    return { limited: false, retryAfterSeconds: 0 };
  }
  return {
    limited: true,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

export function recordAuthFailure(key: string, windowMs: number): number {
  const store = getBuckets();
  const now = Date.now();
  const existing = getActiveBucket(key, now);
  if (existing) {
    existing.failures += 1;
    return existing.failures;
  }

  if (store.size >= MAX_BUCKETS) {
    for (const [k, v] of store.entries()) {
      if (v.resetAt <= now) store.delete(k);
      if (store.size < MAX_BUCKETS) break;
    }
    if (store.size >= MAX_BUCKETS) {
      const oldest = store.keys().next().value;
      if (oldest) store.delete(oldest);
    }
  }

  store.set(key, { failures: 1, resetAt: now + windowMs });
  return 1;
}

export function clearAuthFailures(key: string): void {
  getBuckets().delete(key);
}
