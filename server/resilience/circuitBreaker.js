const config = require("../config");

class CircuitBreaker {
  constructor(name, options = {}) {
    this.name = name;
    this.failureThreshold = options.failureThreshold ?? config.CIRCUIT_BREAKER_THRESHOLD;
    this.resetTimeoutMs = options.resetTimeoutMs ?? config.CIRCUIT_BREAKER_RESET_MS;
    this.state = "CLOSED"; // CLOSED | OPEN | HALF_OPEN
    this.failures = 0;
    this.lastFailureAt = null;
    this.nextAttemptAt = 0;
    this.metrics = {
      calls: 0,
      successes: 0,
      failures: 0,
      shortCircuits: 0,
      fallbacks: 0,
    };
  }

  async execute(fn, fallbackFn) {
    this.metrics.calls += 1;

    if (this.state === "OPEN") {
      if (Date.now() >= this.nextAttemptAt) {
        this.state = "HALF_OPEN";
      } else {
        this.metrics.shortCircuits += 1;
        if (typeof fallbackFn === "function") {
          this.metrics.fallbacks += 1;
          return { result: await fallbackFn(), degraded: true, circuitState: this.state };
        }
        const err = new Error(`Circuit breaker "${this.name}" is OPEN`);
        err.statusCode = 503;
        err.code = "CIRCUIT_OPEN";
        throw err;
      }
    }

    try {
      const result = await fn();
      this._onSuccess();
      return { result, degraded: false, circuitState: this.state };
    } catch (err) {
      this._onFailure();
      if (typeof fallbackFn === "function") {
        this.metrics.fallbacks += 1;
        return { result: await fallbackFn(err), degraded: true, circuitState: this.state };
      }
      throw err;
    }
  }

  _onSuccess() {
    this.metrics.successes += 1;
    this.failures = 0;
    this.state = "CLOSED";
  }

  _onFailure() {
    this.metrics.failures += 1;
    this.failures += 1;
    this.lastFailureAt = new Date().toISOString();
    if (this.state === "HALF_OPEN" || this.failures >= this.failureThreshold) {
      this.state = "OPEN";
      this.nextAttemptAt = Date.now() + this.resetTimeoutMs;
    }
  }

  forceOpenForTest(durationMs = 5000) {
    this.state = "OPEN";
    this.nextAttemptAt = Date.now() + durationMs;
  }

  reset() {
    this.state = "CLOSED";
    this.failures = 0;
    this.nextAttemptAt = 0;
  }

  getStatus() {
    return {
      name: this.name,
      state: this.state,
      failures: this.failures,
      failureThreshold: this.failureThreshold,
      nextAttemptAt: this.state === "OPEN" ? new Date(this.nextAttemptAt).toISOString() : null,
      lastFailureAt: this.lastFailureAt,
      metrics: { ...this.metrics },
    };
  }
}

module.exports = CircuitBreaker;
