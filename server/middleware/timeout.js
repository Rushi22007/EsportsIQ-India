const config = require("../config");

/**
 * Sets an explicit timeout on every API request.
 * Exposes req.abortSignal so downstream fetches/services cancel cleanly.
 */
function requestTimeout(defaultMs = config.API_TIMEOUT_MS) {
  return (req, res, next) => {
    const headerOverride = req.headers["x-test-timeout-ms"];
    const timeoutMs =
      !config.isProd && headerOverride
        ? Math.min(Math.max(Number(headerOverride) || defaultMs, 50), defaultMs)
        : defaultMs;

    const controller = new AbortController();
    req.abortSignal = controller.signal;
    req.timeoutMs = timeoutMs;

    const timer = setTimeout(() => {
      controller.abort();
      if (!res.headersSent) {
        res.status(504).json({
          error: {
            code: "GATEWAY_TIMEOUT",
            message: `Request exceeded ${timeoutMs}ms timeout budget`,
          },
        });
      }
    }, timeoutMs);

    const cleanup = () => clearTimeout(timer);
    res.on("finish", cleanup);
    res.on("close", cleanup);
    next();
  };
}

module.exports = { requestTimeout };
