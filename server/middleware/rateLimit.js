const cache = require("../cache/redis");
const config = require("../config");

function createRateLimiter(options = {}) {
  const windowMs = options.windowMs ?? config.RATE_LIMIT_WINDOW_MS;
  const max = options.max ?? config.RATE_LIMIT_MAX_REQUESTS;
  const prefix = options.prefix ?? "rl:global";

  return async (req, res, next) => {
    const ip =
      req.headers["x-forwarded-for"]?.toString().split(",")[0].trim() ||
      req.socket.remoteAddress ||
      "unknown";
    const key = `${prefix}:${ip}`;

    try {
      const { count, resetAt } = await cache.incrementWindow(key, windowMs);
      const remaining = Math.max(0, max - count);
      const retryAfterSec = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));

      res.setHeader("X-RateLimit-Limit", String(max));
      res.setHeader("X-RateLimit-Remaining", String(remaining));
      res.setHeader("X-RateLimit-Reset", String(Math.ceil(resetAt / 1000)));

      if (count > max) {
        res.setHeader("Retry-After", String(retryAfterSec));
        return res.status(429).json({
          error: {
            code: "RATE_LIMITED",
            message: `Too many requests. Please retry in ${retryAfterSec}s.`,
          },
        });
      }
      return next();
    } catch {
      return next();
    }
  };
}

module.exports = { createRateLimiter };
