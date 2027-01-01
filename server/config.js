require("dotenv").config();
const crypto = require("node:crypto");
const path = require("node:path");
const { z } = require("zod");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(0).max(65535).default(4173),
  INSTANCE_ID: z.string().min(1).default("api-1"),
  CORS_ORIGINS: z
    .string()
    .default("http://127.0.0.1:4173,http://localhost:4173,http://localhost:8080"),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default(crypto.randomBytes(48).toString("hex")),
  JWT_ACCESS_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),

  ARGON2_MEMORY_COST: z.coerce.number().int().min(8192).default(65536),
  ARGON2_TIME_COST: z.coerce.number().int().min(2).default(3),
  ARGON2_PARALLELISM: z.coerce.number().int().min(1).default(4),

  // Server-only secrets — NEVER serialized to any client response
  AI_COACH_API_KEY: z.string().default(""),
  AI_COACH_API_URL: z.string().default(""),
  TWENTYFIRST_API_KEY: z.string().default(""),
  TELEMETRY_WEBHOOK_SECRET: z.string().default(""),

  SQLITE_PATH: z.string().default(path.join(process.cwd(), "data", "esportsiq.db")),
  DATABASE_URL: z.string().default(""),
  REDIS_URL: z.string().default(""),

  API_TIMEOUT_MS: z.coerce.number().int().min(100).max(30000).default(8000),
  CACHE_DEFAULT_TTL_SEC: z.coerce.number().int().min(1).max(3600).default(60),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(5).default(120),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(3).default(10),
  CIRCUIT_BREAKER_THRESHOLD: z.coerce.number().int().min(1).default(3),
  CIRCUIT_BREAKER_RESET_MS: z.coerce.number().int().min(1000).default(15000),
  BACKUP_RETENTION_DAYS: z.coerce.number().int().min(1).default(7),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

const config = Object.freeze({
  ...raw,
  isProd: raw.NODE_ENV === "production",
  isTest: raw.NODE_ENV === "test",
  corsOrigins: raw.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
  // Explicit allowlist helper so secrets never leak in diagnostics
  getPublicStatus: () => ({
    env: raw.NODE_ENV,
    instanceId: raw.INSTANCE_ID,
    serverKeysConfigured: {
      aiCoach: Boolean(raw.AI_COACH_API_KEY),
      twentyFirst: Boolean(raw.TWENTYFIRST_API_KEY),
      telemetryWebhook: Boolean(raw.TELEMETRY_WEBHOOK_SECRET),
    },
  }),
});

module.exports = config;
