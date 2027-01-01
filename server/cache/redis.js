const Redis = require("ioredis");
const config = require("../config");

class CacheService {
  constructor() {
    this.memory = new Map();
    this.redis = null;
    this.mode = "memory";
    this.stats = { hits: 0, misses: 0, sets: 0, invalidations: 0 };

    if (config.REDIS_URL) {
      try {
        this.redis = new Redis(config.REDIS_URL, {
          lazyConnect: true,
          maxRetriesPerRequest: 2,
          connectTimeout: 2500,
          enableOfflineQueue: false,
        });

        this.redis.on("ready", () => {
          this.mode = "redis";
          console.log("[Cache] Connected to Redis");
        });

        this.redis.on("error", (err) => {
          if (this.mode === "redis") {
            console.warn("[Cache] Redis unavailable, falling back to memory:", err.message);
          }
          this.mode = "memory";
        });

        this.redis.connect().catch(() => {
          this.mode = "memory";
        });
      } catch {
        this.mode = "memory";
      }
    }
  }

  _pruneMemory(key) {
    const entry = this.memory.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.memory.delete(key);
      return null;
    }
    return entry.value;
  }

  async get(key) {
    if (this.mode === "redis" && this.redis) {
      try {
        const raw = await this.redis.get(key);
        if (raw !== null) {
          this.stats.hits += 1;
          return JSON.parse(raw);
        }
        this.stats.misses += 1;
        return null;
      } catch {
        this.mode = "memory";
      }
    }
    const val = this._pruneMemory(key);
    if (val !== null) {
      this.stats.hits += 1;
      return val;
    }
    this.stats.misses += 1;
    return null;
  }

  async set(key, value, ttlSec = config.CACHE_DEFAULT_TTL_SEC) {
    this.stats.sets += 1;
    if (this.mode === "redis" && this.redis) {
      try {
        await this.redis.set(key, JSON.stringify(value), "EX", ttlSec);
        return;
      } catch {
        this.mode = "memory";
      }
    }
    this.memory.set(key, {
      value,
      expiresAt: Date.now() + ttlSec * 1000,
    });
  }

  async del(key) {
    this.stats.invalidations += 1;
    if (this.mode === "redis" && this.redis) {
      try {
        await this.redis.del(key);
      } catch {
        this.mode = "memory";
      }
    }
    this.memory.delete(key);
  }

  async invalidatePrefix(prefix) {
    this.stats.invalidations += 1;
    if (this.mode === "redis" && this.redis) {
      try {
        let cursor = "0";
        do {
          const [nextCursor, keys] = await this.redis.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 100);
          cursor = nextCursor;
          if (keys.length) await this.redis.del(...keys);
        } while (cursor !== "0");
      } catch {
        this.mode = "memory";
      }
    }
    for (const key of this.memory.keys()) {
      if (key.startsWith(prefix)) this.memory.delete(key);
    }
  }

  async getOrSet(key, ttlSec, loader) {
    const cached = await this.get(key);
    if (cached !== null) {
      return { data: cached, cacheStatus: "HIT" };
    }
    const fresh = await loader();
    await this.set(key, fresh, ttlSec);
    return { data: fresh, cacheStatus: "MISS" };
  }

  async incrementWindow(key, windowMs) {
    const ttlSec = Math.max(1, Math.ceil(windowMs / 1000));
    if (this.mode === "redis" && this.redis) {
      try {
        const count = await this.redis.incr(key);
        if (count === 1) await this.redis.pexpire(key, windowMs);
        const pttl = await this.redis.pttl(key);
        return { count, resetAt: Date.now() + Math.max(pttl, 1000) };
      } catch {
        this.mode = "memory";
      }
    }
    const now = Date.now();
    const existing = this.memory.get(key);
    if (!existing || existing.expiresAt <= now) {
      const entry = { value: 1, expiresAt: now + ttlSec * 1000 };
      this.memory.set(key, entry);
      return { count: 1, resetAt: entry.expiresAt };
    }
    existing.value += 1;
    return { count: existing.value, resetAt: existing.expiresAt };
  }

  getStatus() {
    return {
      backend: this.mode,
      redisConfigured: Boolean(config.REDIS_URL),
      stats: { ...this.stats },
      memoryKeys: this.memory.size,
    };
  }

  async close() {
    if (this.redis) {
      try {
        await this.redis.quit();
      } catch {
        this.redis.disconnect();
      }
    }
  }
}

module.exports = new CacheService();
