export type TenantCacheTag =
  | "dashboard"
  | "sales"
  | "inventory"
  | "khata"
  | "finance"
  | "directory"
  | "staff"
  | "rbac"
  | "logs"
  | "settings"
  | "announcements"
  | "notifications";

export interface TenantCacheOptions {
  tenantId: string;
  keyParts: readonly (string | number | boolean | null | undefined)[];
  tags: readonly TenantCacheTag[];
  ttlMs: number;
}

export interface TenantCacheBackend {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T, tags: readonly string[], ttlMs: number): Promise<void>;
  invalidateTags(tags: readonly string[]): Promise<void>;
  clearAll(): Promise<void>;
  size(): Promise<number>;
}

interface CacheEntry {
  value: unknown;
  expiresAt: number;
  tags: Set<string>;
}

const DEFAULT_MAX_ENTRIES = 1000;
const GLOBAL_CACHE_KEY = "__pos_tenant_l1_cache_v1__";

class MemoryLruTenantCache implements TenantCacheBackend {
  private readonly entries = new Map<string, CacheEntry>();
  private readonly tagIndex = new Map<string, Set<string>>();
  private readonly maxEntries: number;

  constructor(maxEntries = DEFAULT_MAX_ENTRIES) {
    this.maxEntries = maxEntries;
  }

  async get<T>(key: string): Promise<T | undefined> {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.deleteKey(key);
      return undefined;
    }
    // Refresh LRU order on hit.
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value as T;
  }

  async set<T>(key: string, value: T, tags: readonly string[], ttlMs: number): Promise<void> {
    if (ttlMs <= 0) return;
    this.deleteKey(key);
    while (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.deleteKey(oldest);
    }
    const tagSet = new Set(tags);
    this.entries.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
      tags: tagSet,
    });
    for (const tag of tagSet) {
      let bucket = this.tagIndex.get(tag);
      if (!bucket) {
        bucket = new Set<string>();
        this.tagIndex.set(tag, bucket);
      }
      bucket.add(key);
    }
  }

  async invalidateTags(tags: readonly string[]): Promise<void> {
    for (const tag of tags) {
      const keys = this.tagIndex.get(tag);
      if (!keys) continue;
      for (const key of Array.from(keys)) {
        this.deleteKey(key);
      }
      this.tagIndex.delete(tag);
    }
  }

  async clearAll(): Promise<void> {
    this.entries.clear();
    this.tagIndex.clear();
  }

  async size(): Promise<number> {
    return this.entries.size;
  }

  private deleteKey(key: string): void {
    const existing = this.entries.get(key);
    if (!existing) return;
    this.entries.delete(key);
    for (const tag of existing.tags) {
      const bucket = this.tagIndex.get(tag);
      if (!bucket) continue;
      bucket.delete(key);
      if (bucket.size === 0) {
        this.tagIndex.delete(tag);
      }
    }
  }
}

interface CacheRuntimeState {
  backend: TenantCacheBackend;
  inflight: Map<string, Promise<unknown>>;
  tagVersions: Map<string, number>;
}

function getCacheRuntime(): CacheRuntimeState {
  const g = globalThis as unknown as Record<string, CacheRuntimeState | undefined>;
  if (!g[GLOBAL_CACHE_KEY]) {
    g[GLOBAL_CACHE_KEY] = {
      backend: new MemoryLruTenantCache(DEFAULT_MAX_ENTRIES),
      inflight: new Map<string, Promise<unknown>>(),
      tagVersions: new Map<string, number>(),
    };
  }
  return g[GLOBAL_CACHE_KEY];
}

export function setTenantCacheBackend(backend: TenantCacheBackend): void {
  getCacheRuntime().backend = backend;
}

export function buildTenantCacheKey(
  tenantId: string,
  parts: readonly (string | number | boolean | null | undefined)[]
): string {
  const normalized = parts.map((part) => (part === undefined || part === null ? "" : String(part)));
  return JSON.stringify([tenantId, ...normalized]);
}

function scopeTag(tenantId: string, tag: TenantCacheTag): string {
  return `${tenantId}:${tag}`;
}

export async function getOrLoadTenantCache<T>(
  options: TenantCacheOptions,
  loader: () => Promise<T>
): Promise<T> {
  if (process.env.DISABLE_TENANT_L1_CACHE === "1") {
    return loader();
  }
  const runtime = getCacheRuntime();
  const key = buildTenantCacheKey(options.tenantId, options.keyParts);
  const cached = await runtime.backend.get<T>(key);
  if (cached !== undefined) {
    return cached;
  }

  const pending = runtime.inflight.get(key) as Promise<T> | undefined;
  if (pending) {
    return pending;
  }

  const scopedTags = options.tags.map((tag) => scopeTag(options.tenantId, tag));
  const startVersions = scopedTags.map((t) => runtime.tagVersions.get(t) ?? 0);

  const work = (async () => {
    try {
      const fresh = await loader();
      const unchanged = scopedTags.every(
        (t, idx) => (runtime.tagVersions.get(t) ?? 0) === startVersions[idx]
      );
      if (unchanged) {
        await runtime.backend.set(key, fresh, scopedTags, options.ttlMs);
      }
      return fresh;
    } finally {
      runtime.inflight.delete(key);
    }
  })();

  runtime.inflight.set(key, work);
  return work;
}

export async function invalidateTenantTags(
  tenantId: string,
  tags: readonly TenantCacheTag[]
): Promise<void> {
  if (tags.length === 0) return;
  const runtime = getCacheRuntime();
  const scoped = tags.map((tag) => scopeTag(tenantId, tag));
  for (const tag of scoped) {
    runtime.tagVersions.set(tag, (runtime.tagVersions.get(tag) ?? 0) + 1);
  }
  await runtime.backend.invalidateTags(scoped);
}

export async function invalidateAllTenantCaches(): Promise<void> {
  const runtime = getCacheRuntime();
  for (const tag of runtime.tagVersions.keys()) {
    runtime.tagVersions.set(tag, (runtime.tagVersions.get(tag) ?? 0) + 1);
  }
  await runtime.backend.clearAll();
}
