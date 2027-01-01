const crypto = require("node:crypto");
const cache = require("../cache/redis");

/**
 * Lightweight async background job queue for heavy work
 * (match screenshot OCR ingestion, telemetry parsing, AI coach batch analysis).
 * Uses Redis keys when connected; falls back cleanly to in-process async worker.
 */
class JobQueue {
  constructor() {
    this.jobs = new Map();
    this.handlers = new Map();
    this.queue = [];
    this.processing = false;
    this.stats = { enqueued: 0, completed: 0, failed: 0 };
  }

  register(type, handler) {
    this.handlers.set(type, handler);
  }

  async enqueue(type, payload) {
    const id = crypto.randomUUID();
    const job = {
      id,
      type,
      payload,
      status: "queued", // queued | processing | completed | failed
      attempts: 0,
      maxAttempts: 3,
      result: null,
      error: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.jobs.set(id, job);
    await cache.set(`job:${id}`, job, 3600);
    this.queue.push(id);
    this.stats.enqueued += 1;

    setImmediate(() => this._drain());
    return job;
  }

  async getJob(id) {
    const local = this.jobs.get(id);
    if (local) return local;
    return cache.get(`job:${id}`);
  }

  async _drain() {
    if (this.processing) return;
    this.processing = true;

    while (this.queue.length > 0) {
      const id = this.queue.shift();
      const job = this.jobs.get(id);
      if (!job) continue;

      const handler = this.handlers.get(job.type);
      if (!handler) {
        job.status = "failed";
        job.error = `No worker registered for job type: ${job.type}`;
        job.updatedAt = new Date().toISOString();
        this.stats.failed += 1;
        await cache.set(`job:${id}`, job, 3600);
        continue;
      }

      job.status = "processing";
      job.attempts += 1;
      job.updatedAt = new Date().toISOString();
      await cache.set(`job:${id}`, job, 3600);

      try {
        const result = await handler(job.payload, job);
        job.status = "completed";
        job.result = result;
        job.updatedAt = new Date().toISOString();
        this.stats.completed += 1;
      } catch (err) {
        if (job.attempts < job.maxAttempts) {
          job.status = "queued";
          job.error = err.message;
          this.queue.push(id);
        } else {
          job.status = "failed";
          job.error = err.message;
          this.stats.failed += 1;
        }
        job.updatedAt = new Date().toISOString();
      }
      await cache.set(`job:${id}`, job, 3600);
    }

    this.processing = false;
  }

  getStatus() {
    return {
      backend: cache.mode === "redis" ? "redis+worker" : "in-process-worker",
      depth: this.queue.length,
      processing: this.processing,
      stats: { ...this.stats },
    };
  }
}

module.exports = new JobQueue();
