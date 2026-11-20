export interface CachedSessionEntry<T> {
  value: T;
  expiresAt: number;
}

const SESSION_CACHE_TTL_MS = 60_000;

const globalCacheHost = globalThis as unknown as {
  __nexaSessionCache?: Map<string, CachedSessionEntry<unknown>>;
};

function getCacheStore<T>(): Map<string, CachedSessionEntry<T>> {
  if (!globalCacheHost.__nexaSessionCache) {
    globalCacheHost.__nexaSessionCache = new Map();
  }
  return globalCacheHost.__nexaSessionCache as Map<
    string,
    CachedSessionEntry<T>
  >;
}

export function getCachedSession<T>(userId: string, tenantId: string): T | null {
  const key = `${userId}:${tenantId}`;
  const store = getCacheStore<T>();
  const hit = store.get(key);
  if (!hit) {
    return null;
  }
  if (hit.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  return hit.value;
}

export function primeSessionCache<T>(
  userId: string,
  tenantId: string,
  session: T
): void {
  const store = getCacheStore<T>();
  store.set(`${userId}:${tenantId}`, {
    value: session,
    expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
  });
}

export function evictSessionCache(userId: string): void {
  const store = getCacheStore<unknown>();
  const prefix = `${userId}:`;
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}

export function evictTenantSessionCache(tenantId: string): void {
  const store = getCacheStore<unknown>();
  const suffix = `:${tenantId}`;
  for (const key of store.keys()) {
    if (key.endsWith(suffix)) {
      store.delete(key);
    }
  }
}
