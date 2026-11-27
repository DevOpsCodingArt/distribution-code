export interface CachedSessionEntry<T> {
  value: T;
  expiresAt: number;
}

const SESSION_CACHE_TTL_MS = 5 * 60_000; // 5 minutes
const REVOKED_SID_TTL_MS = 20 * 60_000; // > 15m access token TTL
const MAX_SESSION_CACHE_ENTRIES = 1_000;
const MAX_REVOKED_SIDS = 2_000;

const globalCacheHost = globalThis as unknown as {
  __nexaSessionCache?: Map<string, CachedSessionEntry<unknown>>;
  __nexaRevokedSids?: Map<string, number>;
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

function getRevokedSidStore(): Map<string, number> {
  if (!globalCacheHost.__nexaRevokedSids) {
    globalCacheHost.__nexaRevokedSids = new Map();
  }
  return globalCacheHost.__nexaRevokedSids;
}

export function markSessionIdRevoked(sid: string): void {
  if (!sid) return;
  const store = getRevokedSidStore();
  const now = Date.now();
  if (store.size >= MAX_REVOKED_SIDS) {
    for (const [k, exp] of store.entries()) {
      if (exp <= now) store.delete(k);
    }
    if (store.size >= MAX_REVOKED_SIDS) {
      const oldest = store.keys().next().value;
      if (oldest) store.delete(oldest);
    }
  }
  store.set(sid, now + REVOKED_SID_TTL_MS);
}

export function isSessionIdRevoked(sid: string | null | undefined): boolean {
  if (!sid) return false;
  const store = getRevokedSidStore();
  const exp = store.get(sid);
  if (!exp) return false;
  if (exp <= Date.now()) {
    store.delete(sid);
    return false;
  }
  return true;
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
  // Refresh LRU insertion order
  store.delete(key);
  store.set(key, hit);
  return hit.value;
}

export function primeSessionCache<T>(
  userId: string,
  tenantId: string,
  session: T
): void {
  const store = getCacheStore<T>();
  const key = `${userId}:${tenantId}`;
  store.delete(key);
  if (store.size >= MAX_SESSION_CACHE_ENTRIES) {
    const now = Date.now();
    for (const [k, entry] of store.entries()) {
      if (entry.expiresAt <= now) store.delete(k);
      if (store.size < MAX_SESSION_CACHE_ENTRIES) break;
    }
    if (store.size >= MAX_SESSION_CACHE_ENTRIES) {
      const oldestKey = store.keys().next().value;
      if (oldestKey) store.delete(oldestKey);
    }
  }
  store.set(key, {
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
