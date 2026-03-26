interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

class MemoryCache {
  private store = new Map<string, CacheEntry<unknown>>();

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.store.delete(key);
      return null;
    }
    return entry.data as T;
  }

  set<T>(key: string, data: T, ttlMs: number): void {
    this.store.set(key, { data, timestamp: Date.now(), ttl: ttlMs });
  }

  invalidate(pattern: string): void {
    for (const key of this.store.keys()) {
      if (key.includes(pattern)) this.store.delete(key);
    }
  }

  stats() {
    return { entries: this.store.size, keys: Array.from(this.store.keys()) };
  }
}

export const cache = new MemoryCache();

export const TTL = {
  MACRO: 24 * 60 * 60 * 1000,   // 24h
  STOCKS: 15 * 60 * 1000,        // 15min
  NEWS: 60 * 60 * 1000,          // 1h
  FINANCIALS: 6 * 60 * 60 * 1000, // 6h
  SENTIMENT: 6 * 60 * 60 * 1000,  // 6h
};
