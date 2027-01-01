const cache = require("../cache/redis");
const { getDb } = require("../db/database");

/**
 * Idempotency-Key middleware for mutating endpoints (POST/PUT).
 * Prevents duplicate writes on network retries or double-clicks.
 */
function idempotencyGuard(options = {}) {
  const ttlSec = options.ttlSec ?? 86400;

  return async (req, res, next) => {
    const rawKey = req.headers["idempotency-key"];
    if (!rawKey || typeof rawKey !== "string") return next();

    const key = rawKey.trim().slice(0, 128);
    if (key.length < 8) {
      return res.status(400).json({
        error: { code: "INVALID_IDEMPOTENCY_KEY", message: "Idempotency-Key must be at least 8 characters" },
      });
    }

    const cacheKey = `idem:${req.method}:${req.baseUrl}${req.path}:${key}`;

    // Check fast Redis/memory cache first
    const cached = await cache.get(cacheKey);
    if (cached) {
      res.setHeader("X-Idempotency-Replayed", "true");
      return res.status(cached.statusCode).json(cached.body);
    }

    // Check persistent DB table second
    const db = getDb();
    const row = db
      .prepare("SELECT status_code, response_json FROM idempotency_keys WHERE key = ? AND method = ? AND path = ?")
      .get(key, req.method, `${req.baseUrl}${req.path}`);

    if (row) {
      const body = JSON.parse(row.response_json);
      await cache.set(cacheKey, { statusCode: row.status_code, body }, ttlSec);
      res.setHeader("X-Idempotency-Replayed", "true");
      return res.status(row.status_code).json(body);
    }

    // Capture response once sent and persist
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      const statusCode = res.statusCode || 200;
      if (statusCode >= 200 && statusCode < 500) {
        const record = { statusCode, body };
        cache.set(cacheKey, record, ttlSec).catch(() => {});
        try {
          db.prepare(
            "INSERT OR REPLACE INTO idempotency_keys (key, method, path, status_code, response_json) VALUES (?, ?, ?, ?, ?)"
          ).run(key, req.method, `${req.baseUrl}${req.path}`, statusCode, JSON.stringify(body));
        } catch {
          // Ignore non-fatal idempotency write conflict
        }
      }
      return originalJson(body);
    };

    return next();
  };
}

module.exports = { idempotencyGuard };
